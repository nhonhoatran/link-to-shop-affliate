import type { PipelineStage } from 'mongoose';
import sharp from 'sharp';
import {
  AI_API_PATHS,
  POSTER_IMPORT_API_PATHS,
  type AiJobStatus,
  type PosterImportDetailDto,
  type PosterImportListDto,
  type PosterImportListQuery,
  type PosterImportStatus,
} from '@under30ss/shared';
import type { AppContext } from '../../lib/app-context';
import { notFound } from '../../lib/app-error';
import { isObjectId } from '../../lib/object-id';
import { AiAttachmentModel, type AiAttachmentRecord } from '../../models/ai-attachment-model';
import { AiJobModel, type AiJobRecord } from '../../models/ai-job-model';
import { AiPosterReviewModel, type AiPosterReviewRecord } from '../../models/ai-poster-review-model';
import { readAiAttachmentContent } from './ai-attachment-service';
import { toAiJobDto } from './ai-job-mapper';
import { toPosterReviewDto } from './ai-poster-review-service';
import { loadAiRuntimeSettings } from './ai-settings-service';
import { runPosterWork } from './poster-work-queue';

// Presentation size of the list preview, not a business limit.
const THUMBNAIL_EDGE = 240;
const NOT_FOUND_MESSAGE = 'Không tìm thấy poster';

export const posterStatusOf = (job: AiJobStatus, review: Pick<AiPosterReviewRecord, 'receipt'> | null): PosterImportStatus =>
  job === 'done' ? (review?.receipt?.status === 'complete' ? 'created' : 'review') : job;

interface ListRow {
  _id: AiJobRecord['_id'];
  status: AiJobStatus;
  attachmentIds: AiJobRecord['attachmentIds'];
  error?: string;
  warnings?: string[];
  createdAt: Date;
  finishedAt?: Date;
  itemCount: number;
  reviewReasonCount: number;
  review: Pick<AiPosterReviewRecord, 'receipt' | 'filename'>[];
}

const reviewLookup: PipelineStage = {
  $lookup: {
    from: 'ai_poster_reviews',
    let: { id: '$_id' },
    pipeline: [{ $match: { $expr: { $eq: ['$jobId', '$$id'] } } }, { $project: { receipt: 1, filename: 1 } }],
    as: 'review',
  },
};

const listPipeline = (status: PosterImportStatus | undefined, skip: number, limit: number): PipelineStage[] => {
  const jobStatus = status === 'review' || status === 'created' ? 'done' : status;
  const receiptMatch = status === 'created'
    ? { 'review.receipt.status': 'complete' }
    : status === 'review' ? { 'review.receipt.status': { $ne: 'complete' } } : null;
  return [
    { $match: { feature: 'posterImport', ...(jobStatus ? { status: jobStatus } : {}) } },
    { $sort: { createdAt: -1, _id: -1 } },
    {
      $project: {
        status: 1, attachmentIds: 1, error: 1, warnings: 1, createdAt: 1, finishedAt: 1,
        itemCount: { $size: { $ifNull: ['$result.items', []] } },
        reviewReasonCount: { $size: { $ifNull: ['$result.reviewReasons', []] } },
      },
    },
    ...(receiptMatch ? [reviewLookup, { $match: receiptMatch }] : []),
    {
      $facet: {
        rows: [{ $skip: skip }, { $limit: limit }, ...(receiptMatch ? [] : [reviewLookup])],
        total: [{ $count: 'n' }],
      },
    },
  ];
};

export const listPosterImports = async (query: PosterImportListQuery): Promise<PosterImportListDto> => {
  const { settings } = await loadAiRuntimeSettings();
  const pageSize = query.pageSize ?? settings.limits.jobsPageSize;
  const [facets, activeCount] = await Promise.all([
    AiJobModel.aggregate<{ rows: ListRow[]; total: { n: number }[] }>(listPipeline(query.status, (query.page - 1) * pageSize, pageSize)),
    AiJobModel.countDocuments({ feature: 'posterImport', status: { $in: ['pending', 'running'] } }),
  ]);
  const { rows, total } = facets[0] ?? { rows: [], total: [] };
  const attachments = await AiAttachmentModel
    .find({ _id: { $in: rows.flatMap((row) => row.attachmentIds) } }).select({ filename: 1 }).lean<Pick<AiAttachmentRecord, '_id' | 'filename'>[]>();
  const byId = new Map(attachments.map((doc) => [String(doc._id), doc]));
  const items = rows.map((row) => {
    const review = row.review[0] ?? null;
    const status = posterStatusOf(row.status, review);
    const attachment = byId.get(String(row.attachmentIds[0]));
    const receipt = status === 'created' ? review?.receipt : null;
    const jobId = String(row._id);
    return {
      jobId,
      status,
      filename: review?.filename ?? attachment?.filename ?? null,
      thumbnailPath: attachment ? POSTER_IMPORT_API_PATHS.thumbnail(jobId) : null,
      itemCount: row.status === 'done' ? row.itemCount : null,
      reviewReasonCount: row.reviewReasonCount,
      warnings: row.warnings ?? [],
      error: row.error ?? null,
      createdAt: row.createdAt.toISOString(),
      finishedAt: row.finishedAt?.toISOString() ?? null,
      adminOutfitPath: receipt?.adminOutfitPath ?? null,
      adminCollectionPath: receipt?.adminCollectionPath ?? null,
    };
  });
  return { items, total: total[0]?.n ?? 0, page: query.page, pageSize, activeCount };
};

const findPosterJob = async (jobId: string): Promise<AiJobRecord> => {
  const job = isObjectId(jobId) ? await AiJobModel.findOne({ _id: jobId, feature: 'posterImport' }).lean<AiJobRecord>() : null;
  if (!job) throw notFound(NOT_FOUND_MESSAGE);
  return job;
};

export const getPosterImport = async (jobId: string): Promise<PosterImportDetailDto> => {
  const job = await findPosterJob(jobId);
  const [review, attachment] = await Promise.all([
    AiPosterReviewModel.findOne({ jobId: job._id }).lean<AiPosterReviewRecord>(),
    AiAttachmentModel.findById(job.attachmentIds[0]).lean<AiAttachmentRecord>(),
  ]);
  return {
    job: await toAiJobDto(job),
    status: posterStatusOf(job.status, review),
    review: review ? toPosterReviewDto(review) : null,
    source: attachment
      ? { attachmentId: String(attachment._id), width: attachment.width, height: attachment.height, contentPath: AI_API_PATHS.attachmentContent.replace(':id', String(attachment._id)) }
      : null,
  };
};

export const readPosterThumbnail = async (ctx: AppContext, jobId: string): Promise<Buffer> => {
  const job = await findPosterJob(jobId);
  const { settings } = await loadAiRuntimeSettings();
  return runPosterWork(async () => {
    const { body } = await readAiAttachmentContent(ctx, String(job.attachmentIds[0]));
    return sharp(body, { limitInputPixels: settings.limits.maxImageMegapixels * 1_000_000, failOn: 'none' })
      .rotate().resize({ width: THUMBNAIL_EDGE, height: THUMBNAIL_EDGE, fit: 'inside', withoutEnlargement: true }).webp({ quality: 70 }).toBuffer();
  });
};
