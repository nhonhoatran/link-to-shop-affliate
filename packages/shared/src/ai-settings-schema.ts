import { z } from 'zod';
import { DEFAULT_CODEX_MODEL } from './desktop-settings-schema';

export const AI_API_KEY_HINT_LENGTH = 4;
export const AI_PROMPT_FEATURES = ['content', 'imagePrompts', 'imageCheck', 'posterImport'] as const;
export type AiPromptFeature = (typeof AI_PROMPT_FEATURES)[number];

export const DEFAULT_AI_BASE_URL = 'https://api.xingchiapi.com/v1';
export const MAX_AI_PROMPT_LENGTH = 30_000;

// The numbers are defaults and the schema ranges are technical ceilings; every value is editable in Settings › AI.
export const DEFAULT_AI_LIMITS = {
  concurrency: 1, maxQueued: 20, timeoutSeconds: 180, maxOutputKb: 1024, imageMaxEdge: 1600, maxImageMegapixels: 40, maxImagesPerJob: 8,
  minFreeMemoryMb: 700, maxWaitMinutes: 30, posterBatchMax: 10, attachmentRetentionDays: 7, jobRetentionDays: 180, jobsPageSize: 20,
} as const;

/** Technical ceilings of each limit, shared by the schema and the admin form. */
export const AI_LIMIT_RANGES: { [K in keyof typeof DEFAULT_AI_LIMITS]: readonly [min: number, max: number] } = {
  concurrency: [1, 4], maxQueued: [1, 200], timeoutSeconds: [30, 900], maxOutputKb: [64, 4096], imageMaxEdge: [512, 4096],
  maxImageMegapixels: [4, 100], maxImagesPerJob: [1, 16], minFreeMemoryMb: [300, 2048], maxWaitMinutes: [5, 240], posterBatchMax: [1, 50], attachmentRetentionDays: [1, 90],
  jobRetentionDays: [7, 3650], jobsPageSize: [5, 100],
};

const int = (min: number, max: number) => z.number().int().min(min).max(max);
const limit = (key: keyof typeof AI_LIMIT_RANGES) => int(...AI_LIMIT_RANGES[key]);
// These values reach the worker's generated config.toml and the Codex argv/env, so only plain printable ASCII is accepted.
const UNSAFE_URL_CHARS = /[^\x21-\x7E]|["'\\`<>{}|^]/;
export const aiBaseUrlSchema = z.string().trim().max(2048).refine((value) => {
  if (UNSAFE_URL_CHARS.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash;
  } catch { return false; }
}, 'Use an https URL without credentials, query, fragment or special characters').transform((value) => new URL(value).href.replace(/\/$/, ''));
export const aiModelSchema = z.string().trim().min(1).max(100)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._:/-]*$/, 'Use letters, digits and . _ : / - only');
export const aiApiKeySchema = z.string().trim().min(8).max(512)
  .regex(/^[\x21-\x7E]+$/, 'The key must only contain printable characters without spaces');
const promptSchema = z.string().trim().min(1).max(MAX_AI_PROMPT_LENGTH);

const providerInputSchema = z.object({
  baseUrl: aiBaseUrlSchema.optional(),
  model: aiModelSchema.optional(),
  // Write-only: absent keeps the saved key, null removes it. The API never sends a key back.
  apiKey: aiApiKeySchema.nullable().optional(),
});
const limitsInputSchema = z.object({
  concurrency: limit('concurrency').optional(),
  maxQueued: limit('maxQueued').optional(),
  timeoutSeconds: limit('timeoutSeconds').optional(),
  maxOutputKb: limit('maxOutputKb').optional(),
  imageMaxEdge: limit('imageMaxEdge').optional(),
  maxImageMegapixels: limit('maxImageMegapixels').optional(),
  maxImagesPerJob: limit('maxImagesPerJob').optional(),
  minFreeMemoryMb: limit('minFreeMemoryMb').optional(),
  maxWaitMinutes: limit('maxWaitMinutes').optional(),
  posterBatchMax: limit('posterBatchMax').optional(),
  attachmentRetentionDays: limit('attachmentRetentionDays').optional(),
  jobRetentionDays: limit('jobRetentionDays').optional(),
  jobsPageSize: limit('jobsPageSize').optional(),
});
// Absent `enabled` = on; absent `prompt` = the default prompt of that feature.
const featureInputSchema = z.object({ enabled: z.boolean().optional(), prompt: promptSchema.optional() });
const featuresInputSchema = z.object({
  content: featureInputSchema.optional(),
  imagePrompts: featureInputSchema.extend({ includeItemImages: z.boolean().optional() }).optional(),
  imageCheck: featureInputSchema.optional(),
  posterImport: featureInputSchema.optional(),
});

// Absent leaves the saved AI settings untouched; the connection test is always on and not configurable.
export const aiSettingsInputSchema = z.object({
  provider: providerInputSchema.optional(),
  limits: limitsInputSchema.optional(),
  features: featuresInputSchema.optional(),
});

export const adminAiSettingsSchema = aiSettingsInputSchema.omit({ provider: true }).extend({
  provider: providerInputSchema.omit({ apiKey: true }).extend({
    /** Last characters of the saved key, so the admin can tell which one is in use; null when none is saved. */
    apiKeyHint: z.string().nullable(),
  }).optional(),
});

export interface ResolvedAiSettings {
  provider: { baseUrl: string; model: string };
  limits: { [K in keyof typeof DEFAULT_AI_LIMITS]: number };
  features: {
    [K in AiPromptFeature]: { enabled: boolean; prompt?: string } & (K extends 'imagePrompts' ? { includeItemImages: boolean } : unknown);
  };
}

export const DEFAULT_AI_SETTINGS: ResolvedAiSettings = {
  provider: { baseUrl: DEFAULT_AI_BASE_URL, model: DEFAULT_CODEX_MODEL },
  limits: { ...DEFAULT_AI_LIMITS },
  features: {
    content: { enabled: true, prompt: undefined }, imagePrompts: { enabled: true, prompt: undefined, includeItemImages: true },
    imageCheck: { enabled: true, prompt: undefined }, posterImport: { enabled: true, prompt: undefined },
  },
};

export const resolveAiSettings = (saved?: AiSettingsInput | AdminAiSettingsDto | null): ResolvedAiSettings => {
  const defaults = DEFAULT_AI_SETTINGS;
  // Only keys that exist in the defaults are copied, so a write-only `apiKey` can never leak into resolved settings.
  const pick = <T extends object>(base: T, override?: object | null): T => {
    const merged = { ...base } as Record<string, unknown>;
    const source = (override ?? {}) as Record<string, unknown>;
    for (const key of Object.keys(base)) if (source[key] !== undefined) merged[key] = source[key];
    return merged as T;
  };
  return {
    provider: pick(defaults.provider, saved?.provider),
    limits: pick(defaults.limits, saved?.limits),
    features: {
      content: pick(defaults.features.content, saved?.features?.content),
      imagePrompts: pick(defaults.features.imagePrompts, saved?.features?.imagePrompts),
      imageCheck: pick(defaults.features.imageCheck, saved?.features?.imageCheck),
      posterImport: pick(defaults.features.posterImport, saved?.features?.posterImport),
    },
  };
};

export type AiSettingsInput = z.infer<typeof aiSettingsInputSchema>;
export type AdminAiSettingsDto = z.infer<typeof adminAiSettingsSchema>;
