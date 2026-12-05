import {
  DESKTOP_IMPORT_VERSION,
  approvedDesktopDraftSchema,
  buildImportCommitContent,
  serializeImportPayload,
  type ApplyPosterImportResponse,
  type DesktopDraft,
  type ImportOperationReceipt,
  type PercentRect,
} from '@under30ss/shared';
import type { AppContext } from '../../lib/app-context';
import { AppError, badRequest, conflict } from '../../lib/app-error';
import { zodIssuesToFields } from '../../lib/zod-fields';
import { AiAttachmentModel, type AiAttachmentRecord } from '../../models/ai-attachment-model';
import { ImportOperationModel, type ImportOperationRecord } from '../../models/import-operation-model';
import type { AiPosterReviewRecord } from '../../models/ai-poster-review-model';
import type { ImportSessionRecord } from '../../models/import-session-model';
import { isMissingObject } from '../../storage/s3-client';
import { hashImportSecret } from '../import-auth-service';
import { uploadImportMedia } from '../import-media-service';
import { commitImportOperation } from '../import-operation-service';
import { reconcileImportOperations } from '../import-operation-reconcile';
import { toImportOperationReceipt } from '../import-receipt-mapper';
import { getImportSession, startImportSession } from '../import-session-service';
import {
  POSTER_STALE_MESSAGE,
  assertPosterJobDone,
  findPosterReview,
  isReceiptFrozen,
  lockPosterReview,
  storePosterReceipt,
  toPosterReviewDto,
} from './ai-poster-review-service';
import { loadAiRuntimeSettings } from './ai-settings-service';
import { cropPoster, normalizePosterSource, type PosterSource } from './poster-crop-service';
import { runPosterWork } from './poster-work-queue';

export const POSTER_SOURCE_GONE_MESSAGE = 'Ảnh gốc đã hết hạn lưu, tải lại poster';
export const POSTER_INVALID_DRAFT_MESSAGE = 'Bản nháp chưa hợp lệ; sửa các ô báo lỗi rồi thử lại';
export const POSTER_BROKEN_SOURCE_MESSAGE = 'Không đọc được ảnh gốc, tải lại poster';
export const POSTER_BUSY_MESSAGE = 'Nháp đang được tạo ở một yêu cầu khác; đợi vài giây rồi mở lại trang';
// A client id is limited to 96 characters, so a long item id is replaced by its hash.
const MAX_CLIENT_ID_LENGTH = 96;
const HASHED_ID_LENGTH = 32;

export const posterOperationId = (jobId: string, revision: number): string => `${jobId}-r${revision}`;
export const posterModelMediaId = (revision: number): string => `model-r${revision}`;
export const posterItemMediaId = (itemId: string, revision: number): string => {
  const id = `item-${itemId}-r${revision}`;
  return id.length <= MAX_CLIENT_ID_LENGTH ? id : `item-${hashImportSecret(itemId).slice(0, HASHED_ID_LENGTH)}-r${revision}`;
};

const gone = (message: string): AppError => new AppError(410, 'GONE', message);

const readSource = async (ctx: AppContext, attachmentId: unknown): Promise<{ attachment: AiAttachmentRecord; bytes: Buffer }> => {
  const attachment = await AiAttachmentModel.findById(attachmentId).lean<AiAttachmentRecord>();
  if (!attachment) throw gone(POSTER_SOURCE_GONE_MESSAGE);
  try {
    return { attachment, bytes: await ctx.storage.getObject(attachment.key, attachment.bytes) };
  } catch (error) {
    if (isMissingObject(error)) throw gone(POSTER_SOURCE_GONE_MESSAGE);
    throw error;
  }
};

/** The importer reports slugs as outfit.slug / collection.slug; the editor knows them as slug / collection.slug. */
const toDraftFields = (error: unknown): unknown => {
  if (!(error instanceof AppError) || !error.fields || error.status !== 409) return error;
  const fields = Object.fromEntries(Object.entries(error.fields).map(([key, message]) => [key === 'outfit.slug' ? 'slug' : key, message]));
  return conflict(error.message, fields);
};

const operationReceipt = async (session: ImportSessionRecord, operationId: string): Promise<ImportOperationReceipt | null> => {
  const record = await ImportOperationModel.findOne({ sessionId: session._id, operationId }).lean<ImportOperationRecord>();
  return record ? toImportOperationReceipt((await reconcileImportOperations([record]))[0]!) : null;
};

const uploadCrops = async (
  ctx: AppContext, session: ImportSessionRecord, source: Buffer, revision: number, draft: DesktopDraft,
) => {
  const { settings } = await loadAiRuntimeSettings();
  let poster: PosterSource;
  try {
    poster = await normalizePosterSource(source, settings.limits.maxImageMegapixels * 1_000_000);
  } catch {
    throw badRequest(POSTER_BROKEN_SOURCE_MESSAGE);
  }
  // One crop at a time keeps a single cropped picture in memory next to the decoded poster.
  const upload = async (clientMediaId: string, kind: 'model' | 'item', rect: PercentRect) => {
    const buffer = await cropPoster(poster, rect);
    await uploadImportMedia(ctx, session, { clientMediaId, sha256: hashImportSecret(buffer), kind, buffer, mimeType: 'image/png' });
    return clientMediaId;
  };
  const modelMediaId = await upload(posterModelMediaId(revision), 'model', draft.modelCrop!);
  const itemMediaIds: Record<string, string> = {};
  for (const item of draft.items) itemMediaIds[item.id] = await upload(posterItemMediaId(item.id, revision), 'item', item.crop!);
  return { modelMediaId, itemMediaIds };
};

const responseOf = (review: AiPosterReviewRecord, receipt: ImportOperationReceipt): ApplyPosterImportResponse => ({
  outfitId: receipt.outfitId!, collectionId: receipt.collectionId!,
  adminOutfitPath: receipt.adminOutfitPath!, adminCollectionPath: receipt.adminCollectionPath!,
  review: toPosterReviewDto({ ...review, receipt }),
});

/** Media ids are deterministic per revision, so a locked review can be re-committed without the source image. */
const knownMedia = (draft: DesktopDraft, revision: number) => ({
  modelMediaId: posterModelMediaId(revision),
  itemMediaIds: Object.fromEntries(draft.items.map((item) => [item.id, posterItemMediaId(item.id, revision)])),
});

const prepareImport = async (ctx: AppContext, review: AiPosterReviewRecord, draft: DesktopDraft, revision: number) => {
  const auth = { tokenId: null, ownerAdminId: review.createdBy };
  const sessionId = `web-${review.jobId}`;
  // A review that already holds a receipt reached the importer before: its media are stored, the poster is not needed again.
  if (isReceiptFrozen(review.receipt)) return { session: await getImportSession(auth, sessionId), media: knownMedia(draft, revision) };
  const { attachment, bytes } = await readSource(ctx, review.attachmentId);
  const session = await startImportSession(auth, sessionId, {
    contractVersion: DESKTOP_IMPORT_VERSION, sourceLabel: review.filename, sourceFingerprint: attachment.sha256,
  }, ctx.env);
  return { session, media: await uploadCrops(ctx, session, bytes, revision, draft) };
};

const applyNow = async (ctx: AppContext, jobId: string, revision: number): Promise<ApplyPosterImportResponse> => {
  const review = await findPosterReview(jobId);
  await assertPosterJobDone(jobId);
  if (review.revision !== revision) throw conflict(POSTER_STALE_MESSAGE);
  if (review.receipt?.status === 'complete') return responseOf(review, review.receipt);

  const parsed = approvedDesktopDraftSchema.safeParse(review.draft);
  if (!parsed.success) throw badRequest(POSTER_INVALID_DRAFT_MESSAGE, zodIssuesToFields(parsed.error.issues));
  const { session, media } = await prepareImport(ctx, review, parsed.data, revision);
  const content = buildImportCommitContent({ draft: parsed.data, ...media });
  const payloadHash = hashImportSecret(serializeImportPayload(content));
  const operationId = posterOperationId(jobId, revision);

  const lockId = await lockPosterReview(review._id, revision, operationId, payloadHash, ctx.env.IMPORT_LEASE_MS);
  if (!lockId) {
    const latest = await findPosterReview(jobId);
    if (latest.revision !== revision) throw conflict(POSTER_STALE_MESSAGE);
    if (latest.receipt?.status === 'complete') return responseOf(latest, latest.receipt);
    throw conflict(POSTER_BUSY_MESSAGE);
  }
  let receipt: ImportOperationReceipt;
  try {
    receipt = await commitImportOperation(ctx, session, operationId, { ...content, payloadHash });
  } catch (error) {
    // Frees the editor only after confirming the importer wrote nothing; if that cannot be read, the lock stays and a retry reconciles.
    const found = await operationReceipt(session, operationId).then((value) => ({ value }), () => undefined);
    if (found) await storePosterReceipt(review._id, revision, lockId, found.value).catch(() => undefined);
    throw toDraftFields(error);
  }
  await storePosterReceipt(review._id, revision, lockId, receipt);
  if (receipt.status !== 'complete') throw conflict(POSTER_BUSY_MESSAGE);
  return responseOf(review, receipt);
};

/** Crops the approved draft from the stored poster and creates the draft collection and outfit through the importer. */
export const applyPosterImport = (ctx: AppContext, jobId: string, revision: number): Promise<ApplyPosterImportResponse> =>
  runPosterWork(() => applyNow(ctx, jobId, revision));
