import supertest from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type * as RemoteImageFetch from '../src/services/remote-image-fetch-service';
import { createFakeNetwork, type FakeResponse } from './helpers/fake-https';
import { TEST_ORIGIN, loggedInAgent, makePng, startTestApp, type TestApp } from './helpers/test-app';

// The route runs unchanged; only the network underneath it is replaced.
const network = vi.hoisted(() => ({ current: undefined as undefined | ReturnType<typeof createFakeNetwork> }));
vi.mock('../src/services/remote-image-fetch-service', async (importOriginal) => {
  const original = await importOriginal<typeof RemoteImageFetch>();
  return {
    ...original,
    fetchRemoteImage: (url: string, options: Parameters<typeof original.fetchRemoteImage>[1]) =>
      original.fetchRemoteImage(url, { ...options, request: network.current!.request, lookup: network.current!.lookup }),
  };
});

let testApp: TestApp;
let agent: Awaited<ReturnType<typeof loggedInAgent>>;

beforeAll(async () => {
  testApp = await startTestApp({ UPLOAD_MAX_MB: '1', IMAGE_MAX_EDGE_ITEM: '300' });
  agent = await loggedInAgent(testApp);
});

afterAll(async () => {
  await testApp.stop();
});

const serve = (routes: Record<string, FakeResponse>) => {
  network.current = createFakeNetwork({ 'img.shop.test': ['93.184.216.34'], 'internal.test': ['10.0.0.9'] }, routes);
};
const post = (body: object) => agent.post('/api/admin/media/from-url').set('Origin', TEST_ORIGIN).send(body);

describe('POST /api/admin/media/from-url', () => {
  it('requires a session', async () => {
    const response = await supertest(testApp.app).post('/api/admin/media/from-url').set('Origin', TEST_ORIGIN).send({ url: 'https://img.shop.test/a.png', kind: 'item' });
    expect(response.status).toBe(401);
  });

  it('stores the remote picture through the upload pipeline', async () => {
    serve({ 'img.shop.test/a.png': { headers: { 'content-type': 'image/png' }, chunks: [await makePng(600, 400)] } });
    const puts = testApp.s3Puts.length;
    const response = await post({ url: 'https://img.shop.test/a.png', kind: 'item' });
    expect(response.status).toBe(201);
    expect(response.body.key).toMatch(/^public\/item\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.webp$/);
    expect(response.body).toMatchObject({ width: 300, height: 200, url: `http://cdn.test/media/${response.body.key}` });
    expect(testApp.s3Puts).toHaveLength(puts + 1);
    expect(testApp.s3Puts.at(-1)).toMatchObject({ ContentType: 'image/webp', Bucket: 'under30ss-test' });
  });

  it('validates the body', async () => {
    serve({});
    expect((await post({ url: 'https://img.shop.test/a.png', kind: 'banner' })).status).toBe(400);
    expect((await post({ kind: 'item' })).status).toBe(400);
  });

  it.each([
    ['http link', 'http://img.shop.test/a.png', 'Link ảnh phải là https'],
    ['private literal', 'https://127.0.0.1/a.png', 'Không tải được ảnh từ link này'],
    ['host resolving to a private address', 'https://internal.test/a.png', 'Không tải được ảnh từ link này'],
  ])('rejects %s with a Vietnamese fields.url', async (_name, url, message) => {
    serve({ 'img.shop.test/a.png': { headers: { 'content-type': 'image/png' }, chunks: [await makePng(10, 10)] } });
    const puts = testApp.s3Puts.length;
    const response = await post({ url, kind: 'item' });
    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({ code: 'VALIDATION_ERROR', fields: { url: message } });
    expect(testApp.s3Puts).toHaveLength(puts);
  });

  it('rejects non-image content types, oversize images and bytes that are not a picture', async () => {
    serve({
      'img.shop.test/page': { headers: { 'content-type': 'text/html' }, chunks: [Buffer.from('<html></html>')] },
      'img.shop.test/big': { headers: { 'content-type': 'image/png', 'content-length': String(2 * 1024 * 1024) } },
      'img.shop.test/fake.png': { headers: { 'content-type': 'image/png' }, chunks: [Buffer.from('definitely not a png')] },
    });
    const html = await post({ url: 'https://img.shop.test/page', kind: 'item' });
    expect(html.body.error.fields.url).toBe('Link không trỏ tới ảnh');
    const big = await post({ url: 'https://img.shop.test/big', kind: 'item' });
    expect(big.status).toBe(400);
    expect(big.body.error.fields.url).toBe('Ảnh vượt dung lượng cho phép');
    const fake = await post({ url: 'https://img.shop.test/fake.png', kind: 'item' });
    expect(fake.status).toBe(400);
    expect(fake.body.error.fields.url).toBe('Link không trỏ tới ảnh');
  });
});
