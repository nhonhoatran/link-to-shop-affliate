import { describe, expect, it } from 'vitest';
import { aiJobListQuerySchema, createAiJobSchema } from './ai-feature-contract';
import { DEFAULT_AI_SETTINGS, adminAiSettingsSchema, aiSettingsInputSchema, resolveAiSettings } from './ai-settings-schema';
import { aiWorkerRunRequestSchema, aiWorkerRunResponseSchema } from './ai-worker-contract';
import { DEFAULT_CODEX_MODEL } from './desktop-settings-schema';
import { adminSettingsSchema, settingsInputSchema } from './settings-schemas';

const objectId = 'a'.repeat(24);
const baseSettings = { siteName: 'Under30ss', seoTitle: 'Title', seoDescription: 'Description' };

describe('AI settings contract', () => {
  it('defaults match the plan and the minimum free memory is 700 MB', () => {
    expect(DEFAULT_AI_SETTINGS.provider).toEqual({ baseUrl: 'https://api.xingchiapi.com/v1', model: DEFAULT_CODEX_MODEL });
    expect(DEFAULT_AI_SETTINGS.limits).toMatchObject({ concurrency: 1, maxQueued: 20, timeoutSeconds: 180, maxOutputKb: 1024,
      imageMaxEdge: 1600, maxImagesPerJob: 8, minFreeMemoryMb: 700, posterBatchMax: 10, attachmentRetentionDays: 7, jobRetentionDays: 180 });
  });
  it('accepts a partial input and treats an absent key as keep and null as remove', () => {
    expect(aiSettingsInputSchema.parse({})).toEqual({});
    expect(aiSettingsInputSchema.parse({ provider: { apiKey: null } }).provider?.apiKey).toBeNull();
    expect(aiSettingsInputSchema.parse({ provider: { model: 'm' } }).provider).not.toHaveProperty('apiKey');
    expect(aiSettingsInputSchema.parse({ provider: { apiKey: ' sk-abcdefgh ' } }).provider?.apiKey).toBe('sk-abcdefgh');
  });
  it('enforces key, URL and range ceilings', () => {
    const bad = (value: unknown) => aiSettingsInputSchema.safeParse(value).success;
    expect(bad({ provider: { apiKey: 'short' } })).toBe(false);
    expect(bad({ provider: { apiKey: 'has space inside' } })).toBe(false);
    expect(bad({ provider: { baseUrl: 'http://api.example.com/v1' } })).toBe(false);
    expect(bad({ provider: { baseUrl: 'https://user:pass@api.example.com/v1' } })).toBe(false);
    expect(bad({ provider: { baseUrl: 'https://api.example.com/v1' } })).toBe(true);
    expect(bad({ limits: { minFreeMemoryMb: 299 } })).toBe(false);
    expect(bad({ limits: { minFreeMemoryMb: 2049 } })).toBe(false);
    expect(bad({ limits: { minFreeMemoryMb: 300 } })).toBe(true);
    expect(bad({ limits: { concurrency: 5 } })).toBe(false);
    expect(bad({ limits: { timeoutSeconds: 29 } })).toBe(false);
    expect(bad({ limits: { jobRetentionDays: 3651 } })).toBe(false);
    expect(bad({ limits: { maxWaitMinutes: 4 } })).toBe(false);
    expect(bad({ limits: { maxWaitMinutes: 241 } })).toBe(false);
    expect(bad({ limits: { maxImageMegapixels: 3 } })).toBe(false);
    expect(bad({ limits: { maxImageMegapixels: 101 } })).toBe(false);
    expect(bad({ limits: { maxImageMegapixels: 40, maxWaitMinutes: 30 } })).toBe(true);
    expect(DEFAULT_AI_SETTINGS.limits).toMatchObject({ maxImageMegapixels: 40, maxWaitMinutes: 30 });
    expect(bad({ features: { content: { prompt: 'x'.repeat(30_001) } } })).toBe(false);
    expect(bad({ features: { imagePrompts: { includeItemImages: false, enabled: false } } })).toBe(true);
    expect(bad({ limits: { jobsPageSize: 4 } })).toBe(false);
    expect(bad({ limits: { jobsPageSize: 100 } })).toBe(true);
  });
  it('rejects values that could break out of the generated Codex config or argv', () => {
    const ok = (value: unknown) => aiSettingsInputSchema.safeParse(value).success;
    expect(ok({ provider: { apiKey: 'secret-AAAA\u0000BBBB' } })).toBe(false);
    expect(ok({ provider: { apiKey: 'secret-AAAAéBBBB' } })).toBe(false);
    expect(ok({ provider: { baseUrl: 'https://a.com/v1"\nnotify=["sh"]' } })).toBe(false);
    expect(ok({ provider: { baseUrl: "https://a.com/v1'x" } })).toBe(false);
    expect(ok({ provider: { model: 'gpt"\nsandbox_mode="danger-full-access' } })).toBe(false);
    expect(ok({ provider: { model: 'gpt-6.1-sol' } })).toBe(true);
    expect(aiSettingsInputSchema.parse({ provider: { baseUrl: 'https://API.example.com/v1/' } }).provider?.baseUrl)
      .toBe('https://api.example.com/v1');
    expect(DEFAULT_AI_SETTINGS.limits.jobsPageSize).toBe(20);
  });
  it('never exposes the key in the admin DTO and only carries a hint', () => {
    const dto = adminAiSettingsSchema.parse({ provider: { model: 'm', apiKeyHint: '1234', apiKey: 'sk-should-vanish' } });
    expect(dto.provider).toEqual({ model: 'm', apiKeyHint: '1234' });
  });
  it('merges saved values over defaults without leaking the write-only key', () => {
    const resolved = resolveAiSettings({ provider: { model: 'custom', apiKey: 'sk-secret-value' }, limits: { concurrency: 2 },
      features: { content: { enabled: false, prompt: 'p' } } });
    expect(resolved.provider).toEqual({ baseUrl: DEFAULT_AI_SETTINGS.provider.baseUrl, model: 'custom' });
    expect(resolved.limits.concurrency).toBe(2);
    expect(resolved.limits.maxQueued).toBe(20);
    expect(resolved.features.content).toEqual({ enabled: false, prompt: 'p' });
    expect(resolved.features.imagePrompts.includeItemImages).toBe(true);
    expect(JSON.stringify(resolved)).not.toContain('sk-secret-value');
    expect(resolveAiSettings(null)).toEqual(DEFAULT_AI_SETTINGS);
  });
  it('plugs into site settings as an optional block in both the input and the admin DTO', () => {
    expect(settingsInputSchema.parse(baseSettings)).not.toHaveProperty('ai');
    expect(settingsInputSchema.parse({ ...baseSettings, ai: { limits: { concurrency: 2 } } }).ai?.limits?.concurrency).toBe(2);
    expect(adminSettingsSchema.parse({ ...baseSettings, ai: { provider: { apiKeyHint: null } } }).ai?.provider?.apiKeyHint).toBeNull();
  });
});

describe('AI job and worker contracts', () => {
  it('requires an outfit for outfit features and images for poster import', () => {
    expect(createAiJobSchema.safeParse({ feature: 'content' }).success).toBe(false);
    expect(createAiJobSchema.safeParse({ feature: 'content', outfitId: objectId }).success).toBe(true);
    expect(createAiJobSchema.safeParse({ feature: 'posterImport' }).success).toBe(false);
    expect(createAiJobSchema.safeParse({ feature: 'posterImport', attachmentIds: [objectId] }).success).toBe(true);
    expect(createAiJobSchema.safeParse({ feature: 'connectionTest' }).success).toBe(true);
    expect(createAiJobSchema.safeParse({ feature: 'content', outfitId: 'nope' }).success).toBe(false);
    expect(createAiJobSchema.safeParse({ feature: 'content', outfitId: objectId, extra: 1 }).success).toBe(false);
  });
  it('coerces and bounds list query parameters', () => {
    expect(aiJobListQuerySchema.parse({})).toEqual({ page: 1 });
    expect(aiJobListQuerySchema.parse({ page: '2', pageSize: '50', status: 'failed' })).toMatchObject({ page: 2, pageSize: 50, status: 'failed' });
    expect(aiJobListQuerySchema.safeParse({ pageSize: '101' }).success).toBe(false);
  });
  it('validates a worker request and both response shapes', () => {
    const request = { jobId: objectId, feature: 'content', prompt: 'p', images: [{ mediaType: 'image/png', dataBase64: 'AAAA' }],
      provider: { baseUrl: 'https://api.example.com/v1', model: 'm', apiKey: 'sk-abcdefgh' },
      limits: { timeoutSeconds: 180, maxOutputKb: 1024, minFreeMemoryMb: 700 } };
    expect(aiWorkerRunRequestSchema.safeParse(request).success).toBe(true);
    expect(aiWorkerRunRequestSchema.safeParse({ ...request, images: [{ mediaType: 'image/gif', dataBase64: 'AAAA' }] }).success).toBe(false);
    expect(aiWorkerRunRequestSchema.safeParse({ ...request, extra: 1 }).success).toBe(false);
    expect(aiWorkerRunResponseSchema.safeParse({ ok: true, output: { a: 1 }, durationMs: 5 }).success).toBe(true);
    expect(aiWorkerRunResponseSchema.safeParse({ ok: false, code: 'low_memory', message: 'm', retryable: true }).success).toBe(true);
    expect(aiWorkerRunResponseSchema.safeParse({ ok: false, code: 'weird', message: 'm', retryable: true }).success).toBe(false);
  });
});
