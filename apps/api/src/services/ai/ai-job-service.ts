import { Types } from 'mongoose';
import type { AiJobDto, AiJobListDto, AiJobListQuery, CreateAiJobInput } from '@under30ss/shared';
import { AppError, badRequest, conflict, notFound } from '../../lib/app-error';
import { isObjectId } from '../../lib/object-id';
import { AiJobModel, type AiJobRecord } from '../../models/ai-job-model';
import { findAiAttachments } from './ai-attachment-service';
import { AI_FEATURE_HANDLERS } from './ai-feature-registry';
import { snapshotOf } from './ai-job-request-builder';
import { toAiJobDto, toAiJobDtos } from './ai-job-mapper';
import type { AiRuntime } from './ai-job-runtime';
import { loadAiRuntimeSettings, type AiRuntimeSettings } from './ai-settings-service';

export interface AiActor { id: string; email: string }

type QueueRefusal = 'worker_not_configured' | 'no_api_key' | 'feature_disabled';

const refuse = (reason: QueueRefusal, message: string): AppError => conflict(message, { reason });

/** Everything that must hold before a job may enter the queue, whether it is new or a retry. */
const assertCanQueue = async (rt: AiRuntime, feature: CreateAiJobInput['feature'], attachmentCount: number): Promise<AiRuntimeSettings> => {
  if (!AI_FEATURE_HANDLERS[feature]) throw badRequest('Tính năng AI này chưa sẵn sàng', { feature: 'Not available yet' });
  const runtime = await loadAiRuntimeSettings();
  const { settings, apiKey } = runtime;
  if (!rt.client) throw refuse('worker_not_configured', 'Chưa cấu hình worker AI trên máy chủ');
  if (!apiKey) throw refuse('no_api_key', 'Chưa có API key AI, vào Settings › AI để nhập');
  if (feature !== 'connectionTest' && !settings.features[feature].enabled) {
    throw refuse('feature_disabled', 'Tính năng AI này đang tắt trong Settings › AI');
  }
  if (attachmentCount > settings.limits.maxImagesPerJob) {
    throw badRequest(`Chỉ được đính kèm tối đa ${settings.limits.maxImagesPerJob} ảnh`, { attachmentIds: 'Too many images' });
  }
  if ((await AiJobModel.countDocuments({ status: 'pending' })) >= settings.limits.maxQueued) {
    throw new AppError(429, 'RATE_LIMITED', 'Hàng chờ AI đang đầy, vui lòng thử lại sau');
  }
  return runtime;
};

const enqueue = async (rt: AiRuntime, actor: AiActor, runtime: AiRuntimeSettings, fields: {
  feature: CreateAiJobInput['feature']; outfitId?: string; attachmentIds: string[]; input: unknown; retryOf?: string;
}): Promise<AiJobDto> => {
  const { promptVersion, model, providerHost } = snapshotOf(fields, runtime);
  const created = await AiJobModel.create({
    feature: fields.feature,
    status: 'pending',
    outfitId: fields.outfitId,
    attachmentIds: fields.attachmentIds,
    input: fields.input,
    createdBy: { id: actor.id, email: actor.email },
    retryOf: fields.retryOf,
    promptVersion,
    model,
    providerHost,
  });
  rt.dispatcher.kick();
  void rt.maybeCleanup();
  return toAiJobDto(created.toObject() as AiJobRecord);
};

export const createAiJob = async (rt: AiRuntime, actor: AiActor, request: CreateAiJobInput): Promise<AiJobDto> => {
  const attachmentIds = request.attachmentIds ?? [];
  const runtime = await assertCanQueue(rt, request.feature, attachmentIds.length);
  if ((await findAiAttachments(attachmentIds)).length !== new Set(attachmentIds).size) {
    throw badRequest('Có ảnh đính kèm không còn tồn tại', { attachmentIds: 'Unknown attachment' });
  }
  const input = await AI_FEATURE_HANDLERS[request.feature]!.buildInput(request, rt.ctx);
  return enqueue(rt, actor, runtime, { feature: request.feature, outfitId: request.outfitId, attachmentIds: [...new Set(attachmentIds)], input });
};

const findJob = async (id: string): Promise<AiJobRecord> => {
  const job = isObjectId(id) ? await AiJobModel.findById(id).lean<AiJobRecord>() : null;
  if (!job) throw notFound('Không tìm thấy job AI');
  return job;
};

export const getAiJob = async (id: string): Promise<AiJobDto> => toAiJobDto(await findJob(id));

export const listAiJobs = async (query: AiJobListQuery): Promise<AiJobListDto> => {
  const { settings } = await loadAiRuntimeSettings();
  const pageSize = query.pageSize ?? settings.limits.jobsPageSize;
  const filter = {
    ...(query.feature ? { feature: query.feature } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.outfitId ? { outfitId: new Types.ObjectId(query.outfitId) } : {}),
  };
  const [rows, total] = await Promise.all([
    AiJobModel.find(filter).sort({ createdAt: -1, _id: -1 }).skip((query.page - 1) * pageSize).limit(pageSize).lean<AiJobRecord[]>(),
    AiJobModel.countDocuments(filter),
  ]);
  const now = Date.now();
  return { items: await toAiJobDtos(rows, now), total, page: query.page, pageSize };
};

const CANCEL_ATTEMPTS = 3;

export const cancelAiJob = async (rt: AiRuntime, id: string): Promise<AiJobDto> => {
  // Re-reads after losing a race: a pending job may have just been claimed (abort it) or just finished (409).
  for (let attempt = 0; attempt < CANCEL_ATTEMPTS; attempt += 1) {
    const job = await findJob(id);
    if (job.status !== 'pending' && job.status !== 'running') throw conflict('Job đã kết thúc, không thể hủy');
    const cancelled = await AiJobModel.findOneAndUpdate(
      { _id: job._id, status: job.status },
      { $set: { status: 'cancelled', finishedAt: new Date() }, $unset: { leaseUntil: 1, waitReason: 1, waitingSince: 1 } },
      { returnDocument: 'after' },
    ).lean<AiJobRecord>();
    if (!cancelled) continue;
    if (job.status === 'running') rt.dispatcher.abort(id);
    return toAiJobDto(cancelled);
  }
  throw conflict('Job đang đổi trạng thái, vui lòng thử lại');
};

export const retryAiJob = async (rt: AiRuntime, actor: AiActor, id: string): Promise<AiJobDto> => {
  const source = await findJob(id);
  if (source.status !== 'failed' && source.status !== 'cancelled') throw conflict('Chỉ chạy lại được job đã lỗi hoặc đã hủy');
  // A double click must not queue the same work twice.
  const existing = await AiJobModel.findOne({ retryOf: source._id, status: { $in: ['pending', 'running'] } }).lean<AiJobRecord>();
  if (existing) return toAiJobDto(existing);
  const runtime = await assertCanQueue(rt, source.feature, source.attachmentIds.length);
  if ((await findAiAttachments(source.attachmentIds.map(String))).length !== source.attachmentIds.length) {
    throw conflict('Ảnh đính kèm đã bị dọn, hãy tạo job mới và tải lại ảnh', { attachmentIds: 'Attachments expired' });
  }
  const request = {
    feature: source.feature,
    outfitId: source.outfitId ? String(source.outfitId) : undefined,
    attachmentIds: source.attachmentIds.map(String),
  };
  // Rebuilt from current data and settings: a job that failed because the outfit changed must be fixable by "Chạy lại".
  const input = await AI_FEATURE_HANDLERS[source.feature]!.buildInput(request, rt.ctx);
  return enqueue(rt, actor, runtime, { ...request, input, retryOf: String(source._id) });
};
