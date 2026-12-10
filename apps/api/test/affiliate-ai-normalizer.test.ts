import { afterEach, describe, expect, it, vi } from 'vitest';
import { normalizeAffiliateWithAi } from '../src/services/affiliate-metrics/affiliate-ai-normalizer';
import type { ProductMetrics } from '../src/services/affiliate-metrics/affiliate-metrics-types';

const ENV = {
  AFFILIATE_AI_PROVIDER: 'openrouter' as const,
  AFFILIATE_AI_BASE_URL: undefined,
  AFFILIATE_AI_API_KEY: 'unit-test-key-do-not-use',
  AFFILIATE_AI_MODEL: 'test/model',
};

const metrics = (): ProductMetrics => ({
  productId: '123',
  sourceUrl: 'https://www.tiktok.com/view/product/123?affiliate_id=private-reference',
  title: 'Áo kiểm thử', price: 129000, priceMax: 139000, sold: 17, stock: 6,
  skus: [{ id: 'sku-1', price: 129000, stock: 6, attributes: ['Size: M'] }], warnings: [],
});

const respond = (content: unknown, status = 200): Response =>
  new Response(JSON.stringify({ choices: [{ message: { content: typeof content === 'string' ? content : JSON.stringify(content) } }] }), { status });

afterEach(() => vi.unstubAllGlobals());

describe('affiliate AI advisory', () => {
  it('sends compact source evidence to OpenRouter and preserves numeric metrics', async () => {
    const source = metrics();
    const before = structuredClone(source);
    const doFetch = vi.fn<typeof fetch>().mockResolvedValue(respond({ title: 'Áo kiểm thử', notes: 'Số liệu từ TikTok' }));
    vi.stubGlobal('fetch', doFetch);
    const result = await normalizeAffiliateWithAi(source, ENV);
    expect(result).toMatchObject({ provider: 'openrouter', model: 'test/model', verified: true });
    expect(source).toEqual(before);
    expect(doFetch).toHaveBeenCalledTimes(1);
    const [url, init] = doFetch.mock.calls[0]!;
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
    const body = JSON.parse(String(init!.body)) as { messages: Array<{ role: string; content: string }>; response_format: unknown };
    expect(JSON.parse(body.messages.find((message) => message.role === 'user')!.content)).toEqual({ title: source.title, price: 129000, sold: 17, stock: 6 });
    expect(String(init!.body)).not.toContain('private-reference');
    expect(body.response_format).toMatchObject({ type: 'json_schema' });
    expect(JSON.stringify(result)).not.toContain(ENV.AFFILIATE_AI_API_KEY);
  });

  it('uses the direct DeepSeek endpoint when requested', async () => {
    const doFetch = vi.fn<typeof fetch>().mockResolvedValue(respond({ title: 'Áo kiểm thử', notes: '' }));
    vi.stubGlobal('fetch', doFetch);
    const result = await normalizeAffiliateWithAi(metrics(), { ...ENV, AFFILIATE_AI_PROVIDER: 'deepseek' });
    expect(doFetch.mock.calls[0]![0]).toBe('https://api.deepseek.com/chat/completions');
    expect(JSON.parse(String(doFetch.mock.calls[0]![1]!.body))).toMatchObject({ response_format: { type: 'json_object' } });
    expect(result).toMatchObject({ provider: 'deepseek', verified: true });
  });

  it('does not call AI when optional credentials are absent', async () => {
    const doFetch = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', doFetch);
    const result = await normalizeAffiliateWithAi(metrics(), { ...ENV, AFFILIATE_AI_API_KEY: undefined, AFFILIATE_AI_MODEL: undefined });
    expect(result.verified).toBe(false);
    expect(doFetch).not.toHaveBeenCalled();
  });

  it.each([
    null,
    [],
    {},
    { title: 'Áo' },
    { title: 'Áo', notes: 42 },
    { title: 'Áo', notes: '', stock: 999999 },
  ])('rejects response content outside the strict advisory schema: %j', async (content) => {
    const source = metrics();
    const before = structuredClone(source);
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(respond(content)));
    const result = await normalizeAffiliateWithAi(source, ENV);
    expect(result.verified).toBe(false);
    expect(source).toEqual(before);
    expect(result).not.toHaveProperty('stock');
  });

  it('retains deterministic data after malformed JSON or provider HTTP failures', async () => {
    for (const response of [respond('not JSON'), respond({ title: 'Áo', notes: 'Không hợp lệ' }, 429)]) {
      const source = metrics();
      const before = structuredClone(source);
      vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(response));
      expect((await normalizeAffiliateWithAi(source, ENV)).verified).toBe(false);
      expect(source).toEqual(before);
    }
  });

  it('keeps credentials out of error reports when fetch rejects', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockRejectedValue(new Error(`Connection failed: ${ENV.AFFILIATE_AI_API_KEY}`)));
    const result = await normalizeAffiliateWithAi(metrics(), ENV);
    expect(result.verified).toBe(false);
    expect(JSON.stringify(result)).not.toContain(ENV.AFFILIATE_AI_API_KEY);
  });

  it('refuses a provider base URL on an unrelated host before sending the credential', async () => {
    const doFetch = vi.fn<typeof fetch>().mockResolvedValue(respond({ title: 'Áo', notes: '' }));
    vi.stubGlobal('fetch', doFetch);
    const result = await normalizeAffiliateWithAi(metrics(), { ...ENV, AFFILIATE_AI_BASE_URL: 'https://unrelated.example/api/v1' });
    expect(result.verified).toBe(false);
    expect(doFetch).not.toHaveBeenCalled();
  });
});
