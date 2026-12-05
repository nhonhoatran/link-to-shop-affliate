import { createHash } from 'node:crypto';
import {
  AI_CUSTOM_PROMPT_VERSION,
  buildAiPrompt,
  resolveAiPrompt,
  type AiPromptFeature,
  type AiWorkerRunRequest,
} from '@under30ss/shared';
import type { AppContext } from '../../lib/app-context';
import type { AiJobRecord } from '../../models/ai-job-model';
import { findAiAttachments } from './ai-attachment-service';
import { AI_FEATURE_HANDLERS } from './ai-feature-registry';
import { normalizeImageForAi } from './ai-image-normalize';
import { AiRequestError } from './ai-request-error';
import type { AiRuntimeSettings } from './ai-settings-service';
import type { RunPayload } from './ai-worker-client';

const BYTES_PER_MB = 1024 * 1024;
// JSON envelope, provider block and limits around the prompt and images.
const REQUEST_OVERHEAD_BYTES = 64 * 1024;
const NONCE_ATTEMPTS = 3;
// Raw ceiling on one stored image before it is decoded; the upload limit already bounds attachments.
const MAX_SOURCE_IMAGE_BYTES = 64 * BYTES_PER_MB;
const CORRUPT_IMAGE_MESSAGE = 'Ảnh đính kèm bị hỏng, hãy tải lại';
const HUGE_IMAGE_MESSAGE = 'Ảnh đính kèm quá lớn, hãy tải ảnh nhỏ hơn';

export { AiRequestError };

export const snapshotOf = (job: Pick<AiJobRecord, 'feature'>, { settings }: AiRuntimeSettings) => {
  const custom = settings.features[job.feature as AiPromptFeature]?.prompt;
  const template = resolveAiPrompt(job.feature, custom);
  const promptVersion = template.version === AI_CUSTOM_PROMPT_VERSION
    ? `${AI_CUSTOM_PROMPT_VERSION}-${createHash('sha256').update(template.text).digest('hex').slice(0, 8)}`
    : template.version;
  return { template, promptVersion, model: settings.provider.model, providerHost: new URL(settings.provider.baseUrl).host };
};

const assemblePrompt = (template: string, data: unknown): string => {
  // A new nonce each time: the data (shop text) can only collide with the fence by bad luck.
  for (let attempt = 1; ; attempt += 1) {
    try {
      return buildAiPrompt(template, data);
    } catch (error) {
      if (attempt >= NONCE_ATTEMPTS) throw error;
    }
  }
};

const normalizeOrExplain = async (source: Buffer, maxEdge: number, maxMegapixels: number) => {
  try {
    return await normalizeImageForAi(source, maxEdge, maxMegapixels);
  } catch (error) {
    throw new AiRequestError(/pixel limit/i.test(error instanceof Error ? error.message : '') ? HUGE_IMAGE_MESSAGE : CORRUPT_IMAGE_MESSAGE);
  }
};

const loadImages = async (job: AiJobRecord, ctx: AppContext, limits: { maxEdge: number; maxMegapixels: number }, budgetBase64Chars: number) => {
  const handler = AI_FEATURE_HANDLERS[job.feature];
  const keys = handler?.imageKeys
    ? await handler.imageKeys(job, ctx)
    : (await findAiAttachments(job.attachmentIds.map(String))).map((doc) => doc.key);
  if (keys.length < job.attachmentIds.length && !handler?.imageKeys) throw new AiRequestError('Ảnh đính kèm đã bị dọn, hãy tải lại ảnh');
  const images: AiWorkerRunRequest['images'] = [];
  let used = 0;
  // One image at a time keeps peak memory at a single decoded picture.
  for (const key of keys) {
    const normalized = await normalizeOrExplain(await ctx.storage.getObject(key, MAX_SOURCE_IMAGE_BYTES), limits.maxEdge, limits.maxMegapixels);
    const dataBase64 = normalized.data.toString('base64');
    used += dataBase64.length;
    if (used > budgetBase64Chars) throw new AiRequestError('Tổng dung lượng ảnh quá lớn, hãy giảm số ảnh hoặc kích thước ảnh');
    images.push({ mediaType: normalized.mediaType, dataBase64 });
  }
  return images;
};

/** Builds the serialized worker request. Callers must run it one job at a time so only one set of images is in memory;
 * only the final body buffer outlives this call, the images and base64 strings are released. */
export const buildWorkerPayload = async (
  job: AiJobRecord,
  runtime: AiRuntimeSettings,
  apiKey: string,
  ctx: AppContext,
): Promise<RunPayload> => {
  const { settings } = runtime;
  const { template } = snapshotOf(job, runtime);
  const prompt = assemblePrompt(template.text, job.input);
  const maxBytes = ctx.env.AI_WORKER_MAX_REQUEST_MB * BYTES_PER_MB;
  const budget = maxBytes - REQUEST_OVERHEAD_BYTES - Buffer.byteLength(JSON.stringify(prompt));
  const images = await loadImages(job, ctx, { maxEdge: settings.limits.imageMaxEdge, maxMegapixels: settings.limits.maxImageMegapixels }, budget);
  const body = Buffer.from(JSON.stringify({
    jobId: String(job._id),
    feature: job.feature,
    prompt,
    images,
    provider: { baseUrl: settings.provider.baseUrl, model: settings.provider.model, apiKey },
    limits: {
      timeoutSeconds: settings.limits.timeoutSeconds,
      maxOutputKb: settings.limits.maxOutputKb,
      minFreeMemoryMb: settings.limits.minFreeMemoryMb,
    },
  } satisfies AiWorkerRunRequest), 'utf8');
  if (body.length > maxBytes) throw new AiRequestError('Yêu cầu gửi tới AI quá lớn, hãy giảm số ảnh hoặc kích thước ảnh');
  return { body };
};
