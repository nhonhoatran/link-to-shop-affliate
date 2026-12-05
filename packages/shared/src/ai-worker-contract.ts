import { z } from 'zod';
import { aiFeatureSchema } from './ai-feature-contract';
import { aiApiKeySchema, aiBaseUrlSchema, aiModelSchema } from './ai-settings-schema';
import { objectIdSchema } from './object-id-schema';

export const AI_WORKER_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
// Technical ceilings on the internal request; the worker also enforces its own body-size limit from its environment.
export const AI_WORKER_MAX_PROMPT_CHARS = 200_000;
export const AI_WORKER_MAX_IMAGE_BASE64_CHARS = 16_000_000;
export const AI_WORKER_MAX_IMAGES = 16;

export const aiWorkerRunRequestSchema = z.strictObject({
  jobId: objectIdSchema,
  feature: aiFeatureSchema,
  /** Template plus the fenced data block from buildAiPrompt. */
  prompt: z.string().min(1).max(AI_WORKER_MAX_PROMPT_CHARS),
  images: z.array(z.strictObject({
    mediaType: z.enum(AI_WORKER_IMAGE_TYPES),
    dataBase64: z.string().min(1).max(AI_WORKER_MAX_IMAGE_BASE64_CHARS),
  })).max(AI_WORKER_MAX_IMAGES),
  provider: z.strictObject({
    baseUrl: aiBaseUrlSchema,
    model: aiModelSchema,
    // Passed to the Codex child process only; never logged or stored by the worker.
    apiKey: aiApiKeySchema,
  }),
  limits: z.strictObject({
    timeoutSeconds: z.number().int().min(30).max(900),
    maxOutputKb: z.number().int().min(64).max(4096),
    minFreeMemoryMb: z.number().int().min(300).max(2048),
  }),
});

export const AI_WORKER_FAILURE_CODES = [
  'low_memory', 'busy', 'timeout', 'cancelled', 'invalid_output', 'codex_failed', 'bad_request',
] as const;

export const aiWorkerRunResponseSchema = z.discriminatedUnion('ok', [
  z.strictObject({
    ok: z.literal(true),
    /** Parsed JSON that already passed AI_OUTPUT_SCHEMAS[feature] inside the worker. */
    output: z.unknown(),
    durationMs: z.number().int().min(0),
  }),
  z.strictObject({
    ok: z.literal(false),
    code: z.enum(AI_WORKER_FAILURE_CODES),
    /** Redacted by the worker. */
    message: z.string().max(2000),
    /** True when the job can go back to the queue (low_memory, busy). */
    retryable: z.boolean(),
  }),
]);

export const aiWorkerHealthSchema = z.strictObject({
  ok: z.literal(true),
  codexVersion: z.string().nullable(),
  running: z.number().int().min(0),
  maxConcurrent: z.number().int().min(1),
  freeMemoryMb: z.number().int().min(0),
});

export type AiWorkerRunRequest = z.infer<typeof aiWorkerRunRequestSchema>;
export type AiWorkerRunResponse = z.infer<typeof aiWorkerRunResponseSchema>;
export type AiWorkerFailureCode = (typeof AI_WORKER_FAILURE_CODES)[number];
export type AiWorkerHealth = z.infer<typeof aiWorkerHealthSchema>;
