import { z } from 'zod';
import { objectIdSchema } from './object-id-schema';

export const AI_FEATURES = ['content', 'imagePrompts', 'imageCheck', 'posterImport', 'connectionTest'] as const;
export const aiFeatureSchema = z.enum(AI_FEATURES);
export type AiFeature = z.infer<typeof aiFeatureSchema>;

export const AI_JOB_STATUSES = ['pending', 'running', 'done', 'failed', 'cancelled'] as const;
export const aiJobStatusSchema = z.enum(AI_JOB_STATUSES);
export type AiJobStatus = z.infer<typeof aiJobStatusSchema>;

/** Technical ceiling on attachments in one request; the effective limit is `limits.maxImagesPerJob` in settings. */
export const AI_ATTACHMENTS_REQUEST_MAX = 16;

export const createAiJobSchema = z.strictObject({
  feature: aiFeatureSchema,
  outfitId: objectIdSchema.optional(),
  attachmentIds: z.array(objectIdSchema).max(AI_ATTACHMENTS_REQUEST_MAX).optional(),
  retryOf: objectIdSchema.optional(),
}).superRefine((value, ctx) => {
  const needsOutfit = value.feature === 'content' || value.feature === 'imagePrompts' || value.feature === 'imageCheck';
  if (needsOutfit && !value.outfitId) ctx.addIssue({ code: 'custom', path: ['outfitId'], message: 'This feature needs an outfit' });
  if (value.feature === 'posterImport' && !value.attachmentIds?.length) {
    ctx.addIssue({ code: 'custom', path: ['attachmentIds'], message: 'Poster import needs at least one image' });
  }
});

export const aiJobDtoSchema = z.object({
  id: objectIdSchema,
  feature: aiFeatureSchema,
  status: aiJobStatusSchema,
  outfitId: objectIdSchema.nullable(),
  model: z.string(),
  promptVersion: z.string(),
  attachmentCount: z.number().int().min(0),
  createdBy: z.string().nullable(),
  createdAt: z.string(),
  startedAt: z.string().nullable(),
  finishedAt: z.string().nullable(),
  durationMs: z.number().int().min(0).nullable(),
  // Feature-specific output, validated with AI_OUTPUT_SCHEMAS[feature] before it is stored.
  result: z.unknown().nullable(),
  // Already redacted; never contains the provider key.
  error: z.string().nullable(),
  retryOf: objectIdSchema.nullable(),
});

export const aiJobListQuerySchema = z.object({
  feature: aiFeatureSchema.optional(),
  status: aiJobStatusSchema.optional(),
  outfitId: objectIdSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  // Absent = the jobsPageSize setting, applied by the API.
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
});

export const aiJobListSchema = z.object({
  items: z.array(aiJobDtoSchema),
  total: z.number().int().min(0),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
});

export const AI_API_PATHS = {
  jobs: '/api/admin/ai/jobs',
  jobById: '/api/admin/ai/jobs/:id',
  jobCancel: '/api/admin/ai/jobs/:id/cancel',
  attachments: '/api/admin/ai/attachments',
  connectionTest: '/api/admin/ai/connection-test',
} as const;

export type CreateAiJobInput = z.infer<typeof createAiJobSchema>;
export type AiJobDto = z.infer<typeof aiJobDtoSchema>;
export type AiJobListQuery = z.infer<typeof aiJobListQuerySchema>;
export type AiJobListDto = z.infer<typeof aiJobListSchema>;
