import type { AiJobDto } from '@under30ss/shared';
import type { Types } from 'mongoose';
import { AiJobModel, type AiJobRecord } from '../../models/ai-job-model';
import { OutfitModel } from '../../models/outfit-model';

const iso = (date?: Date): string | null => (date ? date.toISOString() : null);

/** Place among pending jobs in dispatch order (createdAt, then _id). */
const queuePositionOf = async (job: AiJobRecord): Promise<number> =>
  1 +
  (await AiJobModel.countDocuments({
    status: 'pending',
    $or: [{ createdAt: { $lt: job.createdAt } }, { createdAt: job.createdAt, _id: { $lt: job._id } }],
  }));

const toDto = async (job: AiJobRecord, now: number, titles: Map<string, string>): Promise<AiJobDto> => ({
  id: String(job._id),
  feature: job.feature,
  status: job.status,
  outfitId: job.outfitId ? String(job.outfitId) : null,
  outfitTitle: job.outfitId ? (titles.get(String(job.outfitId)) ?? null) : null,
  model: job.model,
  promptVersion: job.promptVersion,
  attachmentCount: job.attachmentIds.length,
  createdBy: job.createdBy?.email ?? null,
  createdAt: job.createdAt.toISOString(),
  startedAt: iso(job.startedAt),
  finishedAt: iso(job.finishedAt),
  durationMs: job.durationMs ?? null,
  result: job.result ?? null,
  error: job.error ?? null,
  warnings: job.warnings ?? [],
  retryOf: job.retryOf ? String(job.retryOf) : null,
  queuePosition: job.status === 'pending' ? await queuePositionOf(job) : null,
  elapsedMs: job.status === 'running' && job.startedAt ? Math.max(0, now - job.startedAt.getTime()) : null,
  waitReason: job.status === 'pending' ? (job.waitReason ?? null) : null,
});

/** Maps a page of jobs with one outfit-title query for all of them. */
export const toAiJobDtos = async (jobs: readonly AiJobRecord[], now: number = Date.now()): Promise<AiJobDto[]> => {
  const ids = [...new Set(jobs.flatMap((job) => (job.outfitId ? [String(job.outfitId)] : [])))];
  const outfits = ids.length
    ? await OutfitModel.find({ _id: { $in: ids } }).select({ title: 1 }).lean<{ _id: Types.ObjectId; title: string }[]>()
    : [];
  const titles = new Map(outfits.map((outfit) => [String(outfit._id), outfit.title]));
  return Promise.all(jobs.map((job) => toDto(job, now, titles)));
};

export const toAiJobDto = async (job: AiJobRecord, now: number = Date.now()): Promise<AiJobDto> => (await toAiJobDtos([job], now))[0]!;
