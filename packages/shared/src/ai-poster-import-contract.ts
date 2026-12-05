import { z } from 'zod';
import { aiJobDtoSchema } from './ai-feature-contract';
import { desktopDraftSchema } from './desktop-session-schema';
import { objectIdSchema } from './object-id-schema';

/** pending/running/failed/cancelled mirror the AI job; review = analysed, draft not created yet; created = website draft exists. */
export const POSTER_IMPORT_STATUSES = ['pending', 'running', 'review', 'created', 'failed', 'cancelled'] as const;
export const posterImportStatusSchema = z.enum(POSTER_IMPORT_STATUSES);
export type PosterImportStatus = z.infer<typeof posterImportStatusSchema>;

export const POSTER_IMPORT_API_PATHS = {
  list: '/api/admin/ai/poster-imports',
  byJob: (jobId: string) => `/api/admin/ai/poster-imports/${encodeURIComponent(jobId)}`,
  draft: (jobId: string) => `/api/admin/ai/poster-imports/${encodeURIComponent(jobId)}/draft`,
  apply: (jobId: string) => `/api/admin/ai/poster-imports/${encodeURIComponent(jobId)}/apply`,
  thumbnail: (jobId: string) => `/api/admin/ai/poster-imports/${encodeURIComponent(jobId)}/thumbnail`,
} as const;

export const posterImportListQuerySchema = z.object({
  status: posterImportStatusSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  // Absent = the jobsPageSize setting, applied by the API.
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
});

export const posterImportReceiptSchema = z.object({
  status: z.enum(['processing', 'complete', 'failed']),
  /** True when a write may have started: the draft can no longer be edited, only applied again with the same revision. */
  retryOnly: z.boolean(),
  error: z.string().nullable(),
  outfitId: objectIdSchema.nullable(),
  collectionId: objectIdSchema.nullable(),
  adminOutfitPath: z.string().nullable(),
  adminCollectionPath: z.string().nullable(),
});

export const posterReviewSchema = z.object({
  jobId: objectIdSchema,
  attachmentId: objectIdSchema,
  filename: z.string(),
  draft: desktopDraftSchema,
  /** Starts at 1, +1 on every saved draft; sent back on save and apply to detect a stale editor. */
  revision: z.number().int().min(1),
  /** True once the website draft was created or is being created: saving is refused. */
  locked: z.boolean(),
  receipt: posterImportReceiptSchema.nullable(),
  updatedAt: z.string(),
});

export const posterImportListItemSchema = z.object({
  jobId: objectIdSchema,
  status: posterImportStatusSchema,
  /** Null only for uploads made before filenames were stored. */
  filename: z.string().nullable(),
  /** Small preview of the poster; null once the source image was cleaned up. */
  thumbnailPath: z.string().nullable(),
  /** Items found by the AI (done jobs only). */
  itemCount: z.number().int().min(0).nullable(),
  /** Number of points the AI asked the reviewer to check. */
  reviewReasonCount: z.number().int().min(0),
  warnings: z.array(z.string()),
  error: z.string().nullable(),
  createdAt: z.string(),
  finishedAt: z.string().nullable(),
  /** Only when status = created. */
  adminOutfitPath: z.string().nullable(),
  adminCollectionPath: z.string().nullable(),
});

export const posterImportListSchema = z.object({
  items: z.array(posterImportListItemSchema),
  total: z.number().int().min(0),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  /** Poster jobs still pending or running anywhere (not only on this page): the page keeps refreshing while > 0. */
  activeCount: z.number().int().min(0),
});

export const posterImportDetailSchema = z.object({
  job: aiJobDtoSchema,
  status: posterImportStatusSchema,
  /** Null until the analysis is done. */
  review: posterReviewSchema.nullable(),
  /** Null once the source image was cleaned up (apply is then refused with 410). Sizes are of the EXIF-rotated image. */
  source: z.object({ attachmentId: objectIdSchema, width: z.number().int().min(1), height: z.number().int().min(1), contentPath: z.string() }).nullable(),
});

export const savePosterDraftSchema = z.strictObject({ revision: z.number().int().min(1), draft: desktopDraftSchema });
export const savePosterDraftResponseSchema = z.object({ review: posterReviewSchema });

export const applyPosterImportSchema = z.strictObject({ revision: z.number().int().min(1) });
export const applyPosterImportResponseSchema = z.object({
  outfitId: objectIdSchema,
  collectionId: objectIdSchema,
  adminOutfitPath: z.string(),
  adminCollectionPath: z.string(),
  review: posterReviewSchema,
});

export type PosterImportListQuery = z.infer<typeof posterImportListQuerySchema>;
export type PosterImportReceiptDto = z.infer<typeof posterImportReceiptSchema>;
export type PosterReviewDto = z.infer<typeof posterReviewSchema>;
export type PosterImportListItemDto = z.infer<typeof posterImportListItemSchema>;
export type PosterImportListDto = z.infer<typeof posterImportListSchema>;
export type PosterImportDetailDto = z.infer<typeof posterImportDetailSchema>;
export type SavePosterDraftInput = z.infer<typeof savePosterDraftSchema>;
export type SavePosterDraftResponse = z.infer<typeof savePosterDraftResponseSchema>;
export type ApplyPosterImportInput = z.infer<typeof applyPosterImportSchema>;
export type ApplyPosterImportResponse = z.infer<typeof applyPosterImportResponseSchema>;
