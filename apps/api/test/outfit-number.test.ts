import supertest from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { OutfitModel } from '../src/models/outfit-model';
import { buildOutfitPayload } from './helpers/outfit-payloads';
import { TEST_ORIGIN, loggedInAgent, startTestApp, type TestApp } from './helpers/test-app';

let testApp: TestApp;
let agent: Awaited<ReturnType<typeof loggedInAgent>>;

beforeAll(async () => {
  testApp = await startTestApp();
  agent = await loggedInAgent(testApp);
  await OutfitModel.syncIndexes();
});

afterAll(async () => {
  await testApp.stop();
});

beforeEach(async () => {
  await OutfitModel.deleteMany({});
  testApp.revalidateHits.length = 0;
});

const create = (body: object) => agent.post('/api/admin/outfits').set('Origin', TEST_ORIGIN).send(body);
const update = (id: string, body: object) => agent.put(`/api/admin/outfits/${id}`).set('Origin', TEST_ORIGIN).send(body);
const { featured: _featured, ...updateBase } = buildOutfitPayload();
const payload = (overrides: object = {}) => ({ ...updateBase, ...overrides });
const slugsOf = (body: { items: { slug: string }[] }) => body.items.map((item) => item.slug);

describe('outfit number on admin create and update', () => {
  it('stores the number on create and returns it', async () => {
    const created = await create(buildOutfitPayload({ slug: 'a', number: 15 }));
    expect(created.status).toBe(201);
    expect(created.body.number).toBe(15);
  });

  it('rejects a duplicate number with a Vietnamese 409 on create and update', async () => {
    await create(buildOutfitPayload({ slug: 'a', number: 15 }));
    const dup = await create(buildOutfitPayload({ slug: 'b', number: 15 }));
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('CONFLICT');
    expect(dup.body.error.fields.number).toBe('Mã outfit #15 đã dùng cho outfit khác');

    const other = await create(buildOutfitPayload({ slug: 'c', number: 16 }));
    const clash = await update(other.body.id, payload({ slug: 'c', number: 15 }));
    expect(clash.status).toBe(409);
    expect(clash.body.error.fields.number).toBe('Mã outfit #15 đã dùng cho outfit khác');
  });

  it('keeps the slug conflict behaviour', async () => {
    await create(buildOutfitPayload({ slug: 'a', number: 1 }));
    const dup = await create(buildOutfitPayload({ slug: 'a', number: 2 }));
    expect(dup.status).toBe(409);
    expect(dup.body.error.fields.slug).toBeDefined();
    expect(dup.body.error.fields.number).toBeUndefined();
  });

  it('keeps the number when PUT omits it and clears it when PUT sends null', async () => {
    const created = await create(buildOutfitPayload({ slug: 'a', number: 15 }));
    const kept = await update(created.body.id, payload({ slug: 'a', title: 'Renamed' }));
    expect(kept.status).toBe(200);
    expect(kept.body.number).toBe(15);
    const cleared = await update(created.body.id, payload({ slug: 'a', number: null }));
    expect(cleared.status).toBe(200);
    expect(cleared.body.number).toBeUndefined();
    expect((await OutfitModel.findById(created.body.id).lean())?.number).toBeUndefined();
    const reused = await create(buildOutfitPayload({ slug: 'b', number: 15 }));
    expect(reused.status).toBe(201);
  });

  it('clears seoDescription when PUT omits or empties it', async () => {
    const created = await create(buildOutfitPayload({ slug: 'a', seoDescription: 'old text' }));
    const { seoDescription: _seo, ...withoutSeo } = payload({ slug: 'a' }) as Record<string, unknown>;
    const omitted = await update(created.body.id, withoutSeo);
    expect(omitted.status).toBe(200);
    expect(omitted.body.seoDescription).toBeUndefined();

    await update(created.body.id, payload({ slug: 'a', seoDescription: 'again' }));
    const emptied = await update(created.body.id, payload({ slug: 'a', seoDescription: '' }));
    expect(emptied.body.seoDescription).toBeUndefined();
  });

  it('revalidates /<number> for the current and previous number', async () => {
    const created = await create(buildOutfitPayload({ slug: 'a', number: 15 }));
    expect(testApp.revalidateHits.at(-1)?.paths).toContain('/15');
    await update(created.body.id, payload({ slug: 'a', number: 16 }));
    expect(testApp.revalidateHits.at(-1)?.paths).toEqual(expect.arrayContaining(['/16', '/15', '/look/a']));
    await agent.delete(`/api/admin/outfits/${created.body.id}`).set('Origin', TEST_ORIGIN);
    expect(testApp.revalidateHits.at(-1)?.paths).toContain('/16');
  });
});

describe('admin list search and stage filter', () => {
  it('matches the number with q=15 and q=#15 and still matches text', async () => {
    await create(buildOutfitPayload({ slug: 'a', title: 'First', number: 15 }));
    await create(buildOutfitPayload({ slug: 'b', title: 'Second', number: 16 }));
    for (const q of ['15', '#15']) {
      const response = await agent.get('/api/admin/outfits').query({ q });
      expect(slugsOf(response.body)).toEqual(['a']);
      expect(response.body.items[0].number).toBe(15);
    }
    const text = await agent.get('/api/admin/outfits').query({ q: 'second' });
    expect(slugsOf(text.body)).toEqual(['b']);
  });

  it('filters by ops stage, where new includes outfits without ops', async () => {
    const a = await create(buildOutfitPayload({ slug: 'a', number: 1 }));
    await create(buildOutfitPayload({ slug: 'b', number: 2 }));
    await agent.put(`/api/admin/outfits/${a.body.id}/ops/steps/productsChecked`).set('Origin', TEST_ORIGIN).send({ done: true });
    const checked = await agent.get('/api/admin/outfits').query({ stage: 'productsChecked' });
    expect(slugsOf(checked.body)).toEqual(['a']);
    expect(checked.body.items[0].opsStage).toBe('productsChecked');
    const fresh = await agent.get('/api/admin/outfits').query({ stage: 'new' });
    expect(slugsOf(fresh.body)).toEqual(['b']);
  });
});

describe('GET /api/public/outfits/number/:number', () => {
  const publicGet = (number: string) => supertest(testApp.app).get(`/api/public/outfits/number/${number}`);

  it('returns a published outfit by number without admin-only data', async () => {
    const created = await create(buildOutfitPayload({ slug: 'a', number: 15, status: 'published' }));
    await agent.put(`/api/admin/outfits/${created.body.id}/ops/content`).set('Origin', TEST_ORIGIN).send({ caption: 'secret' });
    const response = await publicGet('15');
    expect(response.status).toBe(200);
    expect(response.body.slug).toBe('a');
    expect(JSON.stringify(response.body)).not.toContain('secret');
    expect(response.body.ops).toBeUndefined();
  });

  it('404s for drafts, unknown numbers and malformed numbers', async () => {
    await create(buildOutfitPayload({ slug: 'd', number: 20, status: 'draft' }));
    for (const value of ['20', '99', '015', '0', 'abc', '1234567']) {
      expect((await publicGet(value)).status).toBe(404);
    }
  });
});
