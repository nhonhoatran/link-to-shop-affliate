import supertest from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { OutfitOpsDto } from '@under30ss/shared';
import { OutfitModel } from '../src/models/outfit-model';
import { adminApiWithIo } from './helpers/app-with-io';
import { createFakeNetwork, type FakeNetwork, type FakeResponse } from './helpers/fake-https';
import { seedOutfit } from './helpers/product-fixtures';
import { startTestApp, type TestApp } from './helpers/test-app';

const DNS = { 'ok.shop.test': ['93.184.216.34'], 'internal.test': ['10.0.0.8'] };
const redirect = (location: string): FakeResponse => ({ status: 302, headers: { location } });
const page = (status = 200): FakeResponse => ({ status, chunks: [Buffer.from('<html></html>')] });

let testApp: TestApp;
let api: Awaited<ReturnType<typeof adminApiWithIo>>;
let network: FakeNetwork;
let routes: Record<string, FakeResponse>;
let pageCalls: string[];
let pageStatus: number | 'throw';

beforeAll(async () => {
  testApp = await startTestApp();
  const fetchStub = (async (input: string | URL) => {
    pageCalls.push(String(input));
    if (pageStatus === 'throw') throw new Error('ECONNREFUSED');
    return new Response('<html></html>', { status: pageStatus });
  }) as typeof fetch;
  // The fake network reads `routes` lazily so each test can set its own.
  const lazy = (...args: Parameters<FakeNetwork['request']>) => network.request(...args);
  api = await adminApiWithIo(testApp, { fetch: fetchStub, lookup: ((...a: unknown[]) => (network.lookup as (...x: unknown[]) => void)(...a)) as FakeNetwork['lookup'], request: lazy });
});

afterAll(async () => {
  await testApp.stop();
});

beforeEach(async () => {
  await OutfitModel.deleteMany({});
  routes = {};
  pageCalls = [];
  pageStatus = 200;
  network = createFakeNetwork(DNS, routes);
});

const seed = (urls: (string | undefined)[], extra: { number?: number; status?: 'draft' | 'published' } = {}) =>
  seedOutfit('look-check', urls.map((affiliateUrl, index) => ({ name: `Món ${index + 1}`, ...(affiliateUrl !== undefined ? { affiliateUrl } : {}) })), extra);
const run = (id: string) => api.post(`/api/admin/outfits/${id}/link-check`);

describe('outfit link check', () => {
  it('classifies statuses: ok, error, unverified, and follows redirects to the final host', async () => {
    routes['ok.shop.test/ok'] = page(200);
    routes['ok.shop.test/gone'] = page(404);
    routes['ok.shop.test/boom'] = page(503);
    routes['ok.shop.test/bot'] = page(403);
    routes['ok.shop.test/rate'] = page(429);
    routes['ok.shop.test/start'] = redirect('/r1');
    routes['ok.shop.test/r1'] = redirect('https://ok.shop.test/ok');
    const id = await seed(['/ok', '/gone', '/boom', '/bot', '/rate', '/start'].map((path) => `https://ok.shop.test${path}`), { number: 12 });

    const response = await run(id);
    expect(response.status).toBe(200);
    const body = response.body as OutfitOpsDto;
    const items = body.linkCheck!.items;
    expect(items.map((item) => item.status)).toEqual(['ok', 'error', 'error', 'unverified', 'unverified', 'ok']);
    expect(items[0]).toMatchObject({ itemId: 'item-1', name: 'Món 1', httpStatus: 200, finalHost: 'ok.shop.test' });
    expect(items[1]).toMatchObject({ httpStatus: 404, message: 'Link trả lỗi HTTP 404' });
    expect(items[3]!.message).toMatch(/cần mở link bằng tay/);
    expect(body.linkCheck!.page).toEqual({ status: 'ok', path: '/12', httpStatus: 200 });
  });

  it('marks http / internal / unreachable / endless-redirect links as error without touching internal hosts', async () => {
    routes['ok.shop.test/to-http'] = redirect('http://ok.shop.test/x');
    routes['ok.shop.test/to-internal'] = redirect('https://internal.test/secret');
    routes['internal.test/secret'] = page(200);
    for (let n = 0; n < 7; n += 1) routes[`ok.shop.test/loop${n}`] = redirect(`/loop${n + 1}`);
    routes['ok.shop.test/loop7'] = page(200);
    const id = await seed([
      'https://ok.shop.test/to-http', 'https://ok.shop.test/to-internal', 'https://10.0.0.5/x', 'https://127.0.0.1/x',
      'https://nowhere.test/x', 'https://ok.shop.test/loop0', 'http://ok.shop.test/plain',
    ]);
    const items = (await run(id)).body.linkCheck.items as { status: string; message: string }[];
    expect(items.map((item) => item.status)).toEqual(Array(7).fill('error'));
    expect(items[0]!.message).toMatch(/https/);
    expect(items[1]!.message).toMatch(/nội bộ bị chặn/);
    expect(items[5]!.message).toMatch(/chuyển hướng quá nhiều/);
    expect(network.connects).not.toContain('internal.test/secret');
    expect(network.connects.some((key) => key.startsWith('10.0.0.5') || key.startsWith('127.0.0.1'))).toBe(false);
  });

  it('allows exactly 5 redirects', async () => {
    for (let n = 0; n < 5; n += 1) routes[`ok.shop.test/s${n}`] = redirect(`/s${n + 1}`);
    routes['ok.shop.test/s5'] = page(200);
    const id = await seed(['https://ok.shop.test/s0']);
    expect((await run(id)).body.linkCheck.items[0].status).toBe('ok');
  });

  it('checks only visible items that have a link; draft outfits skip the page check', async () => {
    routes['ok.shop.test/a'] = page();
    const id = await seed(['https://ok.shop.test/a', '', 'https://ok.shop.test/hidden'], { status: 'draft' });
    await OutfitModel.updateOne({ _id: id }, { $set: { 'items.2.hidden': true } });
    const body = (await run(id)).body as OutfitOpsDto;
    expect(body.linkCheck!.items.map((item) => item.itemId)).toEqual(['item-1']);
    expect(body.linkCheck!.page).toEqual({ status: 'skipped' });
    expect(pageCalls).toEqual([]);
  });

  it('opens /look/<slug> on the origin of WEB_REVALIDATE_URL when there is no number, and reports page failures', async () => {
    const id = await seed([]);
    const origin = new URL(testApp.env.WEB_REVALIDATE_URL).origin;
    expect((await run(id)).body.linkCheck.page).toEqual({ status: 'ok', path: '/look/look-check', httpStatus: 200 });
    expect(pageCalls).toEqual([`${origin}/look/look-check`]);

    pageStatus = 500;
    expect((await run(id)).body.linkCheck.page).toMatchObject({ status: 'error', httpStatus: 500 });
    pageStatus = 'throw';
    expect((await run(id)).body.linkCheck.page).toMatchObject({ status: 'error', message: expect.stringMatching(/Không mở được trang khách/) });
  });

  it('stores the last run only, keeps updatedAt and ticks no milestone, and survives later ops writes', async () => {
    routes['ok.shop.test/a'] = page();
    const id = await seed(['https://ok.shop.test/a']);
    const before = await OutfitModel.findById(id).lean();
    const first = await run(id);
    expect(first.body).toMatchObject({ stage: 'new', steps: {} });

    routes['ok.shop.test/a'] = page(404);
    await run(id);
    const after = await OutfitModel.findById(id).lean();
    expect(after!.updatedAt.getTime()).toBe(before!.updatedAt.getTime());
    expect(after!.ops!.revision).toBe(2);

    const stored = (await api.get(`/api/admin/outfits/${id}/ops`)).body as OutfitOpsDto;
    expect(stored.linkCheck!.items[0]!.status).toBe('error');
    expect(new Date(stored.linkCheck!.checkedAt).toISOString()).toBe(stored.linkCheck!.checkedAt);

    const step = await api.put(`/api/admin/outfits/${id}/ops/steps/productsChecked`, { done: true });
    expect(step.body.linkCheck.items[0].status).toBe('error');
    expect((await api.put(`/api/admin/outfits/${id}/ops/content`, { caption: 'x' })).body.linkCheck).toBeDefined();
  });

  it('requires a session and answers 404 for unknown or malformed ids', async () => {
    expect((await supertest(testApp.app).post('/api/admin/outfits/64b000000000000000000000/link-check')).status).toBe(401);
    expect((await run('64b000000000000000000000')).status).toBe(404);
    expect((await run('not-an-id')).status).toBe(404);
  });
});
