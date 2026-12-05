import type { Types } from 'mongoose';
import type { AiJobStatus } from '@under30ss/shared';
import type { AppContext } from '../../lib/app-context';
import { AiAttachmentModel, type AiAttachmentRecord } from '../../models/ai-attachment-model';
import { AiJobModel } from '../../models/ai-job-model';
import { AiPosterReviewModel } from '../../models/ai-poster-review-model';
import { loadAiRuntimeSettings } from './ai-settings-service';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const CLEANUP_MIN_INTERVAL_MS = 60 * 60 * 1000;
const ATTACHMENT_BATCH = 200;

export interface AiCleanupResult { attachments: number; jobs: number }

export const cleanupAiData = async (ctx: AppContext, now: number = Date.now()): Promise<AiCleanupResult> => {
  const { settings } = await loadAiRuntimeSettings();
  const { attachmentRetentionDays, jobRetentionDays } = settings.limits;

  const inUse = new Set(
    (await AiJobModel.find({ status: { $in: ['pending', 'running'] } }, { attachmentIds: 1 }).lean<{ attachmentIds: unknown[] }[]>())
      .flatMap((job) => job.attachmentIds.map(String)),
  );
  const stale = await AiAttachmentModel
    .find({ createdAt: { $lt: new Date(now - attachmentRetentionDays * MS_PER_DAY) } })
    .limit(ATTACHMENT_BATCH)
    .lean<AiAttachmentRecord[]>();
  let attachments = 0;
  for (const doc of stale) {
    if (inUse.has(String(doc._id))) continue;
    try {
      await ctx.storage.deleteObject(doc.key);
      await AiAttachmentModel.deleteOne({ _id: doc._id });
      attachments += 1;
    } catch {
      // Kept for the next run: the document is the only pointer to the stored file.
    }
  }

  const expiredJobs = {
    status: { $in: ['done', 'failed', 'cancelled'] as AiJobStatus[] },
    createdAt: { $lt: new Date(now - jobRetentionDays * MS_PER_DAY) },
  };
  const expiredPosterJobs = await AiJobModel.find({ ...expiredJobs, feature: 'posterImport' }, { _id: 1 }).lean<{ _id: Types.ObjectId }[]>();
  if (expiredPosterJobs.length > 0) await AiPosterReviewModel.deleteMany({ jobId: { $in: expiredPosterJobs.map((job) => job._id) } });
  const removed = await AiJobModel.deleteMany(expiredJobs);
  return { attachments, jobs: removed.deletedCount };
};

/** Runs at most once per hour per process; failures never reach the caller. */
export const createThrottledCleanup = (ctx: AppContext) => {
  let last = 0;
  return async (now: number = Date.now()): Promise<void> => {
    if (now - last < CLEANUP_MIN_INTERVAL_MS) return;
    last = now;
    try {
      await cleanupAiData(ctx, now);
    } catch (error) {
      console.error('[ai] cleanup failed:', error instanceof Error ? error.name : 'unknown error');
    }
  };
};
