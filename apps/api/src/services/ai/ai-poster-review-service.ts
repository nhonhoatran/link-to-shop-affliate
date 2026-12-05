import { randomUUID } from 'node:crypto';
import type { Types } from 'mongoose';
import {
  draftFromAnalysis,
  type DesktopDraft,
  type ImportOperationReceipt,
  type PosterAnalysis,
  type PosterReviewDto,
} from '@under30ss/shared';
import { conflict, notFound } from '../../lib/app-error';
import { isObjectId } from '../../lib/object-id';
import { AiJobModel, type AiJobRecord } from '../../models/ai-job-model';
import { AiPosterReviewModel, type AiPosterReviewRecord } from '../../models/ai-poster-review-model';
import { AiRequestError } from './ai-request-error';

export const POSTER_STALE_MESSAGE = 'Bản nháp đã thay đổi ở nơi khác; tải lại trang trước khi tiếp tục';
export const POSTER_LOCKED_MESSAGE = 'Nháp trên website đã được tạo hoặc đang được tạo nên không sửa được nữa; mở nháp trên website để chỉnh tiếp';
export const POSTER_NOT_DONE_MESSAGE = 'Poster chưa phân tích xong hoặc lượt phân tích đã bị hủy; chạy lại rồi mở bản nháp mới';
const NO_REVIEW_MESSAGE = 'Không tìm thấy bản nháp poster';
const DRAFT_FAILED_MESSAGE = 'Không dựng được bản nháp từ kết quả AI, bấm Chạy lại';

/** Same rule as the desktop app: only a plain failure that wrote nothing may be edited again. */
export const isReceiptFrozen = (receipt?: ImportOperationReceipt | null): boolean =>
  Boolean(receipt && (receipt.status !== 'failed' || receipt.retryOnly || receipt.collectionId || receipt.outfitId));

export const toPosterReviewDto = (review: AiPosterReviewRecord): PosterReviewDto => {
  const receipt = review.receipt;
  return {
    jobId: String(review.jobId),
    attachmentId: String(review.attachmentId),
    filename: review.filename,
    draft: review.draft,
    revision: review.revision,
    locked: isReceiptFrozen(receipt),
    receipt: receipt
      ? {
        status: receipt.status,
        retryOnly: receipt.retryOnly ?? false,
        error: receipt.error ?? null,
        outfitId: receipt.outfitId ?? null,
        collectionId: receipt.collectionId ?? null,
        adminOutfitPath: receipt.adminOutfitPath ?? null,
        adminCollectionPath: receipt.adminCollectionPath ?? null,
      }
      : null,
    updatedAt: review.updatedAt.toISOString(),
  };
};

/** Idempotent: a job that is post-processed twice keeps the first review (and any edits already made to it). */
export const ensurePosterReview = async (job: AiJobRecord, analysis: PosterAnalysis, filename: string): Promise<void> => {
  let draft: DesktopDraft;
  try {
    draft = draftFromAnalysis(analysis, filename);
  } catch {
    throw new AiRequestError(DRAFT_FAILED_MESSAGE);
  }
  await AiPosterReviewModel.updateOne(
    { jobId: job._id },
    { $setOnInsert: { jobId: job._id, attachmentId: job.attachmentIds[0], filename, draft, revision: 1, receipt: null, createdBy: job.createdBy.id } },
    { upsert: true },
  );
};

export const findPosterReview = async (jobId: string): Promise<AiPosterReviewRecord> => {
  const review = isObjectId(jobId) ? await AiPosterReviewModel.findOne({ jobId }).lean<AiPosterReviewRecord>() : null;
  if (!review) throw notFound(NO_REVIEW_MESSAGE);
  return review;
};

export const savePosterDraft = async (jobId: string, revision: number, draft: DesktopDraft): Promise<PosterReviewDto> => {
  const current = await findPosterReview(jobId);
  await assertPosterJobDone(jobId);
  if (current.revision !== revision) throw conflict(POSTER_STALE_MESSAGE);
  if (isReceiptFrozen(current.receipt)) throw conflict(POSTER_LOCKED_MESSAGE);
  // The revision in the filter makes a concurrent save or apply lose instead of overwrite.
  const saved = await AiPosterReviewModel.findOneAndUpdate(
    { _id: current._id, revision, $or: [{ receipt: null }, { 'receipt.status': 'failed', 'receipt.retryOnly': { $ne: true }, 'receipt.outfitId': { $exists: false }, 'receipt.collectionId': { $exists: false } }] },
    { $set: { draft, receipt: null }, $inc: { revision: 1 } },
    { returnDocument: 'after' },
  ).lean<AiPosterReviewRecord>();
  if (!saved) {
    // Lost the race: say why, a lock that appeared meanwhile is not a stale editor.
    const latest = await AiPosterReviewModel.findById(current._id).lean<AiPosterReviewRecord>();
    throw conflict(latest && latest.revision === revision && isReceiptFrozen(latest.receipt) ? POSTER_LOCKED_MESSAGE : POSTER_STALE_MESSAGE);
  }
  return toPosterReviewDto(saved);
};

/** Analysis and the editable draft only make sense for a finished job: a cancelled or failed one may still have a review row. */
export const assertPosterJobDone = async (jobId: string): Promise<void> => {
  const job = isObjectId(jobId) ? await AiJobModel.findOne({ _id: jobId, feature: 'posterImport' }, { status: 1 }).lean<{ status: string }>() : null;
  if (!job) throw notFound(NO_REVIEW_MESSAGE);
  if (job.status !== 'done') throw conflict(POSTER_NOT_DONE_MESSAGE);
};

interface LockedReceipt extends ImportOperationReceipt { lockId: string; lockedAt: Date }

/** Takes the revision for one apply: nobody can edit it meanwhile, and only one apply holds it until its lease runs out. */
export const lockPosterReview = async (
  id: Types.ObjectId, revision: number, operationId: string, payloadHash: string, leaseMs: number,
): Promise<string | null> => {
  const lockId = randomUUID();
  const receipt: LockedReceipt = { operationId, payloadHash, status: 'processing', lockId, lockedAt: new Date() };
  const taken = await AiPosterReviewModel.updateOne(
    {
      _id: id, revision,
      $or: [
        { receipt: null }, { 'receipt.status': 'failed' },
        { 'receipt.status': 'processing', 'receipt.lockedAt': { $not: { $gte: new Date(Date.now() - leaseMs) } } },
      ],
    },
    { $set: { receipt } },
  );
  return taken.matchedCount === 1 ? lockId : null;
};

/** Only the holder of the lock may write, so a slower request can never replace a finished receipt or unlock a running one. */
export const storePosterReceipt = async (id: Types.ObjectId, revision: number, lockId: string, receipt: ImportOperationReceipt | null): Promise<void> => {
  // An importer receipt still "processing" keeps a fresh lease, so a later apply can take it over once that lease ends.
  const stored = receipt?.status === 'processing' ? { ...receipt, lockId, lockedAt: new Date() } : receipt;
  await AiPosterReviewModel.updateOne({ _id: id, revision, 'receipt.lockId': lockId }, { $set: { receipt: stored } });
};
