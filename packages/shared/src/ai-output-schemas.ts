import { z } from 'zod';
import type { AiFeature } from './ai-feature-contract';
import { IMAGE_CHECK_KEYS } from './image-check-items';
import { MAX_ITEMS_PER_OUTFIT } from './outfit-schemas';
import { POSTER_ANALYSIS_JSON_SCHEMA, posterAnalysisSchema } from './poster-analysis-schema';

export const AI_LINK_TOKEN = '{{link}}';

const reviewReasonsSchema = z.array(z.string().min(1).max(500)).max(30);

const contentBaseSchema = z.strictObject({
  caption: z.string().max(4000),
  hashtags: z.string().max(500),
  pinnedComment: z.string().max(500).regex(/\{\{link\}\}/),
  reviewReasons: reviewReasonsSchema,
});
export const aiContentOutputSchema = contentBaseSchema.refine(
  (value) => value.pinnedComment.includes(AI_LINK_TOKEN),
  { path: ['pinnedComment'], message: `The pinned comment must contain ${AI_LINK_TOKEN}` },
);

const imagePromptsBaseSchema = z.strictObject({
  items: z.array(z.strictObject({ itemId: z.string().min(1).max(100), line: z.string().max(200) })).max(MAX_ITEMS_PER_OUTFIT),
  scene: z.string().max(200),
  halfBodyDetails: z.string().max(200),
  shoesFocus: z.string().max(200),
  reviewReasons: reviewReasonsSchema,
});
export const aiImagePromptsOutputSchema = imagePromptsBaseSchema;

export const AI_IMAGE_CHECK_VERDICTS = ['pass', 'doubt', 'unknown'] as const;
const imageCheckBaseSchema = z.strictObject({
  checks: z.array(z.strictObject({
    key: z.enum(IMAGE_CHECK_KEYS),
    verdict: z.enum(AI_IMAGE_CHECK_VERDICTS),
    note: z.string().max(300),
    itemIds: z.array(z.string().min(1).max(100)).max(MAX_ITEMS_PER_OUTFIT),
  })).min(IMAGE_CHECK_KEYS.length).max(IMAGE_CHECK_KEYS.length),
  summary: z.string().max(500),
});
export const aiImageCheckOutputSchema = imageCheckBaseSchema.superRefine((value, ctx) => {
  const seen = new Set<string>();
  value.checks.forEach((check, index) => {
    if (seen.has(check.key)) ctx.addIssue({ code: 'custom', path: ['checks', index, 'key'], message: 'Duplicate check key' });
    seen.add(check.key);
  });
  for (const key of IMAGE_CHECK_KEYS) {
    if (!seen.has(key)) ctx.addIssue({ code: 'custom', path: ['checks'], message: `Missing check ${key}` });
  }
});

const connectionTestBaseSchema = z.strictObject({ ok: z.literal(true), echo: z.string().max(40) });
export const aiConnectionTestOutputSchema = connectionTestBaseSchema;

export const AI_OUTPUT_SCHEMAS: Record<AiFeature, z.ZodType> = {
  content: aiContentOutputSchema,
  imagePrompts: aiImagePromptsOutputSchema,
  imageCheck: aiImageCheckOutputSchema,
  posterImport: posterAnalysisSchema,
  connectionTest: aiConnectionTestOutputSchema,
};

// Cross-field rules are checked again with AI_OUTPUT_SCHEMAS after the CLI returns its structured output.
export const AI_OUTPUT_JSON_SCHEMAS: Record<AiFeature, Record<string, unknown>> = {
  content: z.toJSONSchema(contentBaseSchema, { target: 'draft-7' }),
  imagePrompts: z.toJSONSchema(imagePromptsBaseSchema, { target: 'draft-7' }),
  imageCheck: z.toJSONSchema(imageCheckBaseSchema, { target: 'draft-7' }),
  posterImport: POSTER_ANALYSIS_JSON_SCHEMA,
  connectionTest: z.toJSONSchema(connectionTestBaseSchema, { target: 'draft-7' }),
};

export type AiContentOutput = z.infer<typeof aiContentOutputSchema>;
export type AiImagePromptsOutput = z.infer<typeof aiImagePromptsOutputSchema>;
export type AiImageCheckOutput = z.infer<typeof aiImageCheckOutputSchema>;
export type AiConnectionTestOutput = z.infer<typeof aiConnectionTestOutputSchema>;
