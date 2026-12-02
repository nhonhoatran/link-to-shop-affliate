import supertest from 'supertest';
import { buildCollectionSearchText, buildOutfitSearchText } from '@under30ss/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CollectionModel } from '../src/models/collection-model';
import { OutfitModel } from '../src/models/outfit-model';
import { backfillSearchText, formatBackfillSummary } from '../src/services/search-text-backfill-service';
import { buildCollectionPayload } from './helpers/content-api';
import { buildOutfitPayload } from './helpers/outfit-payloads';
import { startTestApp, type TestApp } from './helpers/test-app';

let testApp: TestApp;

beforeAll(async () => {
  testApp = await startTestApp();
});

afterAll(async () => {
  await testApp.stop();
});

beforeEach(async () => {
  await Promise.all([CollectionModel.deleteMany({}), OutfitModel.deleteMany({})]);
});

const stored = async (slug: string) => OutfitModel.findOne({ slug }).select('+searchText').lean();

/** Raw inserts mimic documents written before searchText existed (no searchText, fixed updatedAt). */
const insertLegacyData = async () => {
  const updatedAt = new Date(Date.UTC(2026, 0, 1));
  await OutfitModel.collection.insertMany([
    { ...buildOutfitPayload({ slug: 'legacy', title: 'Áo cũ', status: 'published' }), featured: false, createdAt: updatedAt, updatedAt },
    { ...buildOutfitPayload({ slug: 'stale', title: 'Tên mới' }), featured: false, searchText: 'ten cu', createdAt: updatedAt, updatedAt },
  ]);
  await CollectionModel.collection.insertOne({ ...buildCollectionPayload({ slug: 'he', name: 'Hè' }), order: 0, createdAt: updatedAt, updatedAt });
  return updatedAt;
};

describe('backfillSearchText', () => {
  it('writes missing or stale values without touching updatedAt, then finds nothing to do', async () => {
    const updatedAt = await insertLegacyData();

    const first = await backfillSearchText();
    expect(first).toEqual({ outfits: { scanned: 2, updated: 2 }, collections: { scanned: 1, updated: 1 } });
    expect(formatBackfillSummary(first)).toBe('searchText backfill: 2/2 outfits, 1/1 collections updated');

    const legacy = await stored('legacy');
    expect(legacy?.searchText).toBe(buildOutfitSearchText(buildOutfitPayload({ title: 'Áo cũ' })));
    expect(legacy?.updatedAt).toEqual(updatedAt);
    expect((await stored('stale'))?.searchText).toBe(buildOutfitSearchText(buildOutfitPayload({ title: 'Tên mới' })));
    const collection = await CollectionModel.findOne({ slug: 'he' }).select('+searchText').lean();
    expect(collection?.searchText).toBe(buildCollectionSearchText({ name: 'Hè', slug: 'he' }));
    expect(collection?.updatedAt).toEqual(updatedAt);

    const second = await backfillSearchText();
    expect(second).toEqual({ outfits: { scanned: 2, updated: 0 }, collections: { scanned: 1, updated: 0 } });
  });

  it('counts only documents actually modified and keeps a concurrent edit', async () => {
    await insertLegacyData();
    const bulkWrite = OutfitModel.bulkWrite.bind(OutfitModel);
    const spy = vi.spyOn(OutfitModel, 'bulkWrite').mockImplementationOnce((async (...args: Parameters<typeof bulkWrite>) => {
      await OutfitModel.collection.updateOne({ slug: 'stale' }, { $set: { searchText: 'admin edit' } });
      return bulkWrite(...args);
    }) as never);
    try {
      const result = await backfillSearchText();
      expect(result.outfits).toEqual({ scanned: 2, updated: 1 });
      expect((await stored('stale'))?.searchText).toBe('admin edit');
    } finally {
      spy.mockRestore();
    }
  });

  it('makes legacy outfits searchable on the public list', async () => {
    await insertLegacyData();
    await backfillSearchText();
    const response = await supertest(testApp.app).get('/api/public/outfits').query({ q: 'ao cu' });
    expect(response.body.items.map((item: { slug: string }) => item.slug)).toEqual(['legacy']);
  });
});
