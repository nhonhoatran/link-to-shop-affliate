import type { AiJobDto } from '@under30ss/shared';
import { AiJobModel, type AiJobRecord } from '../../models/ai-job-model';

const iso = (date?: Date): string | null => (date ? date.toISOString() : null);

/** Place among pending jobs in dispatch order (createdAt, then _id). */
const queuePositionOf = async (job: AiJobRecord): Promise<number> =>
  1 +
  (await AiJobModel.countDocuments({
    status: 'pending',
    $or: [{ createdAt: { $lt: job.createdAt } }, { createdAt: job.createdAt, _id: { $lt: job._id } }],
  }));

export const toAiJobDto = async (job: AiJobRecord, now: number = Date.now()): Promise<AiJobDto> => ({
  id: String(job._id),
  feature: job.feature,
  status: job.status,
  outfitId: job.outfitId ? String(job.outfitId) : null,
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
  retryOf: job.retryOf ? String(job.retryOf) : null,
  queuePosition: job.status === 'pending' ? await queuePositionOf(job) : null,
  elapsedMs: job.status === 'running' && job.startedAt ? Math.max(0, now - job.startedAt.getTime()) : null,
  waitReason: job.status === 'pending' ? (job.waitReason ?? null) : null,
});
