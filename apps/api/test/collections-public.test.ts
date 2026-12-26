import supertest from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CollectionModel } from '../src/models/collection-model';
import { OutfitModel } from '../src/models/outfit-model';
import { adminApi, createCollectionVia, createOutfitVia, type Agent } from './helpers/content-api';
import { loggedInAgent, startTestApp, type TestApp } from './helpers/test-app';

let testApp: TestApp;
let agent: Agent;
let api: ReturnType<typeof adminApi>;
const publicApi = () => supertest(testApp.app);

beforeAll(async () => {
  testApp = await startTestApp({ PUBLIC_LOOKS_PAGE_SIZE: '2', PUBLIC_RELATED_OUTFITS_COUNT: '2', PUBLIC_PAGE_SIZE_MAX: '3' });
  agent = await loggedInAgent(testApp);
  api = adminApi(agent);
});

afterAll(async () => {
  await testApp.stop();
});

beforeEach(async () => {
  await Promise.all([CollectionModel.deleteMany({}), OutfitModel.deleteMany({})]);
});

describe('public collections', () => {
  it('lists published collections only, in display order, with a page total', async () => {
    await createCollectionVia(agent, { slug: 'visible-a' });
    await createCollectionVia(agent, { slug: 'hidden', status: 'draft', coverImage: undefined });
    await createCollectionVia(agent, { slug: 'visible-b' });

    const response = await publicApi().get('/api/public/collections');
    expect(response.status).toBe(200);
    expect(response.body.items.map((item: { slug: string }) => item.slug)).toEqual(['visible-a', 'visible-b']);
    expect(response.body).toMatchObject({ total: 2, page: 1, size: 2 });
    expect(response.body.items[0].coverImage.url).toBe('http://cdn.test/media/public/model/2026/11/cover.webp');
    expect(response.body.items[0]).not.toHaveProperty('status');
  });

  it('uses a published member poster on the card and detail without changing the stored cover', async () => {
    const collection = await createCollectionVia(agent, { slug: 'summer' });
    const poster = await createOutfitVia(agent, 'poster');
    await api.post(`/api/admin/collections/${collection.id}/outfits`, { outfitIds: [poster.id] });
    await OutfitModel.updateOne({ slug: 'poster' }, { $set: { 'sheetSource.hasHtml': true, items: [] } });
    const list = await publicApi().get('/api/public/collections');
    const detail = await publicApi().get('/api/public/collections/summer');
    expect(list.body.items[0].coverImage).toEqual(detail.body.outfits.items[0].modelImage);
    expect(detail.body.collection.coverImage).toEqual(list.body.items[0].coverImage);
    await OutfitModel.updateOne({ slug: 'poster' }, { $set: { posterImage: { key: 'public/model/2026/12/poster.webp', width: 900, height: 1600, source: 'drive:hash' } } });
    const withPoster = await publicApi().get('/api/public/collections');
    expect(withPoster.body.items[0].coverImage).toEqual({
      key: 'public/model/2026/12/poster.webp', width: 900, height: 1600, url: 'http://cdn.test/media/public/model/2026/12/poster.webp',
    });
    await OutfitModel.updateOne({ slug: 'poster' }, { $set: { status: 'draft' } });
    const fallback = await publicApi().get('/api/public/collections');
    expect(fallback.body.items[0].coverImage.key).toBe('public/model/2026/11/cover.webp');
  });

  it('paginates with the settings page size and clamps size to the ceiling', async () => {
    for (const slug of ['c1', 'c2', 'c3', 'c4']) await createCollectionVia(agent, { slug });
    const second = await publicApi().get('/api/public/collections?page=2');
    expect(second.body).toMatchObject({ total: 4, page: 2, size: 2 });
    expect(second.body.items.map((item: { slug: string }) => item.slug)).toEqual(['c3', 'c4']);

    const clamped = await publicApi().get('/api/public/collections?size=1000');
    expect(clamped.body.size).toBe(testApp.env.PUBLIC_PAGE_SIZE_MAX);
    expect(clamped.body.items).toHaveLength(3);
  });

  it('searches name and slug case-insensitively before counting and paginating, without drafts', async () => {
    await createCollectionVia(agent, { slug: 'summer-a', name: 'First' });
    await createCollectionVia(agent, { slug: 'second', name: 'Summer second' });
    await createCollectionVia(agent, { slug: 'summer-c', name: 'Third' });
    await createCollectionVia(agent, { slug: 'winter', name: 'Winter' });
    await createCollectionVia(agent, { slug: 'summer-draft', status: 'draft' });
    const response = await publicApi().get('/api/public/collections').query({ q: '  SUMMER  ', page: 2 });
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ total: 3, page: 2, size: 2 });
    expect(response.body.items.map((item: { slug: string }) => item.slug)).toEqual(['summer-c']);
  });

  it('treats regex characters literally and bounds the search length', async () => {
    await createCollectionVia(agent, { slug: 'literal', name: 'Summer [edit]' });
    await createCollectionVia(agent, { slug: 'plain', name: 'Summer edit' });
    const literal = await publicApi().get('/api/public/collections').query({ q: '[edit]' });
    expect(literal.body.items.map((item: { slug: string }) => item.slug)).toEqual(['literal']);
    const missing = await publicApi().get('/api/public/collections').query({ q: '.*' });
    expect(missing.body).toMatchObject({ total: 0, items: [] });
    expect((await publicApi().get('/api/public/collections').query({ q: 'x'.repeat(101) })).status).toBe(400);
  });

  it('searches without diacritics, by word start, with every word required', async () => {
    await createCollectionVia(agent, { slug: 'he-ruc-ro', name: 'Hè rực rỡ' });
    await createCollectionVia(agent, { slug: 'dong', name: 'Đông ấm áp' });
    await createCollectionVia(agent, { slug: 'the-thao', name: 'Thể thao' });
    const slugsFor = async (q: string) =>
      (await publicApi().get('/api/public/collections').query({ q })).body.items.map((item: { slug: string }) => item.slug);
    expect(await slugsFor('he ruc')).toEqual(['he-ruc-ro']);
    expect(await slugsFor('ruc HÈ')).toEqual(['he-ruc-ro']);
    expect(await slugsFor('dong am')).toEqual(['dong']);
    expect(await slugsFor('ap')).toEqual(['dong']);
    expect(await slugsFor('hao')).toEqual([]);
    expect(await slugsFor('he xanh')).toEqual([]);
  });

  it('serves slugs for the sitemap before the :slug route and skips drafts', async () => {
    await createCollectionVia(agent, { slug: 'live' });
    await createCollectionVia(agent, { slug: 'wip', status: 'draft', coverImage: undefined });
    const response = await publicApi().get('/api/public/collections/slugs');
    expect(response.status).toBe(200);
    expect(response.body.items.map((item: { slug: string }) => item.slug)).toEqual(['live']);
    expect(typeof response.body.items[0].updatedAt).toBe('string');
  });

  it('answers 404 for a draft or unknown collection page', async () => {
    await createCollectionVia(agent, { slug: 'wip', status: 'draft', coverImage: undefined });
    expect((await publicApi().get('/api/public/collections/wip')).status).toBe(404);
    expect((await publicApi().get('/api/public/collections/nothing')).status).toBe(404);
  });

  it('shows only published outfits of the collection, newest first, with their own total', async () => {
    const collection = await createCollectionVia(agent, { slug: 'summer', seoDescription: 'Summer picks' });
    const other = await createCollectionVia(agent, { slug: 'winter' });
    const older = await createOutfitVia(agent, 'older');
    const newer = await createOutfitVia(agent, 'newer');
    const hidden = await createOutfitVia(agent, 'hidden-draft', { status: 'draft' });
    const elsewhere = await createOutfitVia(agent, 'elsewhere');
    await api.post(`/api/admin/collections/${collection.id}/outfits`, { outfitIds: [older.id, newer.id, hidden.id] });
    await api.post(`/api/admin/collections/${other.id}/outfits`, { outfitIds: [elsewhere.id] });
    await OutfitModel.updateOne({ slug: 'newer' }, { $set: { updatedAt: new Date(Date.now() + 60_000) } }, { timestamps: false });

    const response = await publicApi().get('/api/public/collections/summer');
    expect(response.status).toBe(200);
    expect(response.body.collection).toMatchObject({ slug: 'summer', name: 'Summer', seoDescription: 'Summer picks' });
    expect(response.body.outfits.items.map((item: { slug: string }) => item.slug)).toEqual(['newer', 'older']);
    expect(response.body.outfits).toMatchObject({ total: 2, page: 1, size: 2 });
    expect(response.body.outfits.items[0].modelImage.url).toContain('http://cdn.test/media/');

    const page2 = await publicApi().get('/api/public/collections/summer?size=1&page=2');
    expect(page2.body.outfits.items.map((item: { slug: string }) => item.slug)).toEqual(['older']);
  });
});
