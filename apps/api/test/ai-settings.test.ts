import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AI_DEFAULT_PROMPTS, API_PATHS, DEFAULT_AI_BASE_URL, DEFAULT_AI_LIMITS, DEFAULT_AI_SETTINGS } from '@under30ss/shared';
import { SettingsModel } from '../src/models/settings-model';
import { loadAiRuntimeSettings } from '../src/services/ai/ai-settings-service';
import { adminApi } from './helpers/content-api';
import { loggedInAgent, startTestApp, type TestApp } from './helpers/test-app';
import supertest from 'supertest';

const SITE = { siteName: 'Under30ss', seoTitle: 'Under30ss', seoDescription: '' };
const KEY = 'sk-test-0123456789-abcdWXYZ';
const OTHER_KEY = 'sk-other-9876543210-qrstLMNO';

let app: TestApp;
let api: ReturnType<typeof adminApi>;
let logged: string[];

const rawStoredAi = async () => (await SettingsModel.findOne().lean())?.ai as { provider?: { apiKey?: string } } | undefined;

beforeAll(async () => {
  app = await startTestApp();
  api = adminApi(await loggedInAgent(app, 'ai-settings-admin@example.com'));
});
afterAll(async () => {
  await app.stop();
});
beforeEach(async () => {
  await SettingsModel.deleteMany({});
  logged = [];
  for (const method of ['log', 'info', 'warn', 'error'] as const) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => void logged.push(args.map(String).join(' ')));
  }
});
afterEach(() => vi.restoreAllMocks());

describe('AI settings', () => {
  it('never sends the key back in any response or log line, only its last characters', async () => {
    const saved = await api.put(API_PATHS.admin.settings, { ...SITE, ai: { provider: { model: 'gpt-x', apiKey: KEY } } });
    expect(saved.status).toBe(200);
    expect(saved.body.ai.provider).toEqual({ model: 'gpt-x', apiKeyHint: 'WXYZ' });
    const bodies = [saved.body, (await api.get(API_PATHS.admin.settings)).body, (await supertest(app.app).get(API_PATHS.public.settings)).body];
    for (const body of bodies) expect(JSON.stringify(body)).not.toContain(KEY);
    await api.put(API_PATHS.admin.settings, { ...SITE, ai: { limits: { concurrency: 99 }, provider: { apiKey: KEY } } });
    expect(logged.join('\n')).not.toContain(KEY);
    expect((await rawStoredAi())?.provider?.apiKey).toBe(KEY);
  });

  it('keeps the key when it is left out, replaces it on a string and clears it on null', async () => {
    await api.put(API_PATHS.admin.settings, { ...SITE, ai: { provider: { apiKey: KEY } } });

    const kept = await api.put(API_PATHS.admin.settings, { ...SITE, ai: { provider: { model: 'gpt-y' } } });
    expect(kept.body.ai.provider).toEqual({ model: 'gpt-y', apiKeyHint: 'WXYZ' });

    const replaced = await api.put(API_PATHS.admin.settings, { ...SITE, ai: { provider: { apiKey: OTHER_KEY } } });
    expect(replaced.body.ai.provider).toEqual({ apiKeyHint: 'LMNO' });

    const cleared = await api.put(API_PATHS.admin.settings, { ...SITE, ai: { provider: { apiKey: null } } });
    expect(cleared.body.ai.provider).toEqual({ apiKeyHint: null });
    expect((await rawStoredAi())?.provider?.apiKey).toBeUndefined();
  });

  it('keeps every stored AI setting when ai is absent from the PUT', async () => {
    await api.put(API_PATHS.admin.settings, {
      ...SITE,
      ai: { provider: { apiKey: KEY, model: 'gpt-z' }, limits: { timeoutSeconds: 200 }, features: { content: { enabled: false } } },
    });
    const untouched = await api.put(API_PATHS.admin.settings, SITE);
    expect(untouched.body.ai).toEqual({
      provider: { model: 'gpt-z', apiKeyHint: 'WXYZ' },
      limits: { timeoutSeconds: 200 },
      features: { content: { enabled: false } },
    });
  });

  it('clears fields that are left out of a present ai, and falls back to defaults at runtime', async () => {
    await api.put(API_PATHS.admin.settings, { ...SITE, ai: { provider: { apiKey: KEY, model: 'gpt-z' }, limits: { timeoutSeconds: 200 } } });
    await api.put(API_PATHS.admin.settings, { ...SITE, ai: { provider: {} } });
    const runtime = await loadAiRuntimeSettings();
    expect(runtime.apiKey).toBe(KEY);
    expect(runtime.settings).toEqual(DEFAULT_AI_SETTINGS);
    expect(runtime.settings.limits).toEqual(DEFAULT_AI_LIMITS);
    expect(runtime.settings.provider.baseUrl).toBe(DEFAULT_AI_BASE_URL);
  });

  it('exposes resolved settings plus the key to the server-side loader only', async () => {
    await api.put(API_PATHS.admin.settings, {
      ...SITE,
      ai: { provider: { baseUrl: 'https://gateway.example.com/v1/', apiKey: KEY }, limits: { jobsPageSize: 40, minFreeMemoryMb: 900 } },
    });
    const runtime = await loadAiRuntimeSettings();
    expect(runtime.apiKey).toBe(KEY);
    expect(runtime.settings.provider.baseUrl).toBe('https://gateway.example.com/v1');
    expect(runtime.settings.limits).toMatchObject({ jobsPageSize: 40, minFreeMemoryMb: 900, concurrency: DEFAULT_AI_LIMITS.concurrency });
    expect(JSON.stringify(runtime.settings)).not.toContain(KEY);
  });

  it('does not store a prompt that is empty-equivalent or equal to the default', async () => {
    const custom = 'Viết ngắn gọn hơn.';
    const saved = await api.put(API_PATHS.admin.settings, {
      ...SITE,
      ai: { features: { content: { enabled: true, prompt: AI_DEFAULT_PROMPTS.content.text }, imageCheck: { prompt: custom } } },
    });
    expect(saved.body.ai.features).toEqual({ content: { enabled: true }, imageCheck: { prompt: custom } });
  });

  it('answers 400 on the exact field for out-of-range numbers, bad URLs and bad models', async () => {
    const limits = await api.put(API_PATHS.admin.settings, { ...SITE, ai: { limits: { concurrency: 99 } } });
    expect(limits.status).toBe(400);
    expect(Object.keys(limits.body.error.fields)).toEqual(['ai.limits.concurrency']);
    const url = await api.put(API_PATHS.admin.settings, { ...SITE, ai: { provider: { baseUrl: 'http://insecure.example.com' } } });
    expect(url.status).toBe(400);
    const model = await api.put(API_PATHS.admin.settings, { ...SITE, ai: { provider: { model: 'bad model!' } } });
    expect(model.status).toBe(400);
    expect(await SettingsModel.countDocuments()).toBe(0);
  });

  it('rejects a prompt that contains the new or the saved key, on that prompt field', async () => {
    const withNew = await api.put(API_PATHS.admin.settings, {
      ...SITE,
      ai: { provider: { apiKey: KEY }, features: { content: { prompt: `Dùng khoá ${KEY} khi gọi` } } },
    });
    expect(withNew.status).toBe(400);
    expect(JSON.stringify(withNew.body)).toContain('ai.features.content.prompt');
    expect(JSON.stringify(withNew.body)).not.toContain(KEY);
    expect(await SettingsModel.countDocuments()).toBe(0);

    await api.put(API_PATHS.admin.settings, { ...SITE, ai: { provider: { apiKey: KEY } } });
    const withSaved = await api.put(API_PATHS.admin.settings, { ...SITE, ai: { features: { posterImport: { prompt: `x ${KEY} y` } } } });
    expect(withSaved.status).toBe(400);
    expect(JSON.stringify(withSaved.body)).toContain('ai.features.posterImport.prompt');
    expect((await api.get(API_PATHS.admin.settings)).body.ai.features).toBeUndefined();
  });

  it('survives invalid stored data: reads fall back to defaults and the admin page still loads', async () => {
    await SettingsModel.create({
      ...SITE,
      ai: { provider: { baseUrl: 'http://not-https', apiKey: 'short' }, limits: { concurrency: 'many' }, features: { content: { enabled: false } } },
    });
    const response = await api.get(API_PATHS.admin.settings);
    expect(response.status).toBe(200);
    expect(response.body.ai).toEqual({ provider: { apiKeyHint: null }, features: { content: { enabled: false } } });
    const runtime = await loadAiRuntimeSettings();
    expect(runtime.apiKey).toBeNull();
    expect(runtime.settings.limits).toEqual(DEFAULT_AI_LIMITS);
    expect(runtime.settings.features.content.enabled).toBe(false);

    await SettingsModel.updateOne({}, { $set: { ai: 'garbage' } });
    expect((await api.get(API_PATHS.admin.settings)).body.ai).toEqual({ provider: { apiKeyHint: null } });
    expect((await loadAiRuntimeSettings()).settings).toEqual(DEFAULT_AI_SETTINGS);
  });

  it('drops only the invalid stored field, keeping the key, disabled features and custom prompts beside it', async () => {
    await SettingsModel.create({
      ...SITE,
      ai: {
        provider: { baseUrl: 'http://not-https', apiKey: KEY },
        limits: { concurrency: 99, timeoutSeconds: 120 },
        features: { content: { enabled: false, prompt: 'x'.repeat(40_000) }, imageCheck: { prompt: 'Kiểm từng món thật kỹ theo checklist.' } },
      },
    });
    const response = await api.get(API_PATHS.admin.settings);
    expect(response.body.ai.provider).toEqual({ apiKeyHint: KEY.slice(-4) });
    expect(response.body.ai.limits).toEqual({ timeoutSeconds: 120 });
    expect(response.body.ai.features.content).toEqual({ enabled: false });
    expect(response.body.ai.features.imageCheck.prompt).toBe('Kiểm từng món thật kỹ theo checklist.');
    expect((await loadAiRuntimeSettings()).apiKey).toBe(KEY);
  });

  it('lets the admin save over a stored ai value that is not an object', async () => {
    await SettingsModel.create({ ...SITE });
    await SettingsModel.collection.updateOne({}, { $set: { ai: 'garbage' } });
    const saved = await api.put(API_PATHS.admin.settings, { ...SITE, ai: { limits: { timeoutSeconds: 200 } } });
    expect(saved.status).toBe(200);
    expect(saved.body.ai.limits).toEqual({ timeoutSeconds: 200 });
  });

  it('rejects a prompt holding the old key while the key is being replaced', async () => {
    await api.put(API_PATHS.admin.settings, { ...SITE, ai: { provider: { apiKey: KEY } } });
    const replacing = await api.put(API_PATHS.admin.settings, {
      ...SITE,
      ai: { provider: { apiKey: `${KEY}-new` }, features: { content: { prompt: `Dùng ${KEY} nhé` } } },
    });
    expect(replacing.status).toBe(400);
    expect(JSON.stringify(replacing.body)).toContain('ai.features.content.prompt');
    expect((await loadAiRuntimeSettings()).apiKey).toBe(KEY);
  });

  it('accepts the edge values of jobsPageSize and minFreeMemoryMb and rejects values just outside them', async () => {
    for (const jobsPageSize of [5, 100]) {
      const ok = await api.put(API_PATHS.admin.settings, { ...SITE, ai: { limits: { jobsPageSize } } });
      expect(ok.status).toBe(200);
      expect(ok.body.ai.limits).toEqual({ jobsPageSize });
    }
    for (const minFreeMemoryMb of [300, 2048]) {
      const ok = await api.put(API_PATHS.admin.settings, { ...SITE, ai: { limits: { minFreeMemoryMb } } });
      expect(ok.status).toBe(200);
      expect(ok.body.ai.limits).toEqual({ minFreeMemoryMb });
    }

    const lowPage = await api.put(API_PATHS.admin.settings, { ...SITE, ai: { limits: { jobsPageSize: 4 } } });
    expect(lowPage.status).toBe(400);
    expect(Object.keys(lowPage.body.error.fields)).toEqual(['ai.limits.jobsPageSize']);
    const highPage = await api.put(API_PATHS.admin.settings, { ...SITE, ai: { limits: { jobsPageSize: 101 } } });
    expect(highPage.status).toBe(400);
    expect(Object.keys(highPage.body.error.fields)).toEqual(['ai.limits.jobsPageSize']);
    const lowMemory = await api.put(API_PATHS.admin.settings, { ...SITE, ai: { limits: { minFreeMemoryMb: 299 } } });
    expect(lowMemory.status).toBe(400);
    expect(Object.keys(lowMemory.body.error.fields)).toEqual(['ai.limits.minFreeMemoryMb']);
    const highMemory = await api.put(API_PATHS.admin.settings, { ...SITE, ai: { limits: { minFreeMemoryMb: 2049 } } });
    expect(highMemory.status).toBe(400);
    expect(Object.keys(highMemory.body.error.fields)).toEqual(['ai.limits.minFreeMemoryMb']);
  });

  it('keeps GET settings working when legacy invalid data sits in a non-AI field', async () => {
    // Written through the driver so Mongoose validation does not block the bad legacy values.
    await SettingsModel.collection.updateOne(
      { singleton: 'site' },
      {
        $set: {
          ...SITE,
          updatedAt: new Date(),
          contactEmail: 'not-an-email',
          homeMode: 'bogus-mode',
          uploadMaxMb: -5,
          ai: { provider: { apiKey: KEY, model: 'gpt-legacy' } },
        },
      },
      { upsert: true },
    );
    const response = await api.get(API_PATHS.admin.settings);
    expect(response.status).toBe(200);
    expect(response.body.siteName).toBe(SITE.siteName);
    expect(response.body.ai).toEqual({ provider: { model: 'gpt-legacy', apiKeyHint: 'WXYZ' } });
    expect(JSON.stringify(response.body)).not.toContain(KEY);
  });

  it('reports no AI config and no key before anything is saved', async () => {
    const response = await api.get(API_PATHS.admin.settings);
    expect(response.body.ai).toEqual({ provider: { apiKeyHint: null } });
    expect((await loadAiRuntimeSettings()).apiKey).toBeNull();
  });
});
