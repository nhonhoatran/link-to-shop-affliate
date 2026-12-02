import supertest from 'supertest';
import type { OutfitInput } from '@under30ss/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { OutfitModel } from '../src/models/outfit-model';
import { createOutfit } from '../src/services/outfit-service';
import { buildOutfitPayload } from './helpers/outfit-payloads';
import { startTestApp, type TestApp } from './helpers/test-app';

let testApp: TestApp;

beforeAll(async () => {
  testApp = await startTestApp({ PUBLIC_LOOKS_PAGE_SIZE: '2', PUBLIC_RELATED_OUTFITS_COUNT: '2', PUBLIC_PAGE_SIZE_MAX: '3' });
});

afterAll(async () => {
  await testApp.stop();
});

beforeEach(async () => {
  await OutfitModel.deleteMany({});
});

const search = (q: string, extra: Record<string, string | number> = {}) =>
  supertest(testApp.app).get('/api/public/outfits').query({ q, ...extra });
const slugsOf = (body: { items: { slug: string }[] }) => body.items.map((item) => item.slug);

/** Goes through createOutfit so searchText is written exactly as in production. */
const addOutfit = async (slug: string, title: string, overrides: Partial<OutfitInput> = {}, minutesAgo = 0) => {
  const outfit = await createOutfit(buildOutfitPayload({ slug, title, status: 'published', seoDescription: undefined, ...overrides }));
  const updatedAt = new Date(Date.now() - minutesAgo * 60_000);
  await OutfitModel.updateOne({ _id: outfit.id }, { $set: { updatedAt } }, { timestamps: false });
  return outfit;
};

const withItems = (names: { name: string; subtitle?: string; hidden?: boolean; productCode?: string; variant?: string }[]) =>
  buildOutfitPayload().items.slice(0, names.length).map((item, index) => ({ ...item, ...names[index] }));

describe('GET /api/public/outfits?q', () => {
  it('matches without diacritics, by word start, with every token required in any order', async () => {
    await addOutfit('so-mi', 'Áo sơ mi trắng', {}, 1);
    await addOutfit('bao-tay', 'Bao tay len', {}, 2);
    await addOutfit('dam', 'Đầm đen dự tiệc', {}, 3);

    expect(slugsOf((await search('ao so mi')).body)).toEqual(['so-mi']);
    expect(slugsOf((await search('TRANG ao')).body)).toEqual(['so-mi']);
    expect(slugsOf((await search('ao')).body)).toEqual(['so-mi']);
    expect(slugsOf((await search('den')).body)).toEqual(['dam']);
    expect(slugsOf((await search('Đầm')).body)).toEqual(['dam']);
    expect(slugsOf((await search('ao xanh')).body)).toEqual([]);
  });

  it('searches seoDescription and visible item names and subtitles only', async () => {
    await addOutfit('seo', 'Look một', { seoDescription: 'Phối đồ công sở' });
    await addOutfit('items', 'Look hai', {
      items: withItems([
        { name: 'Blazer kem', subtitle: 'Vải linen', productCode: 'P23', variant: 'Size M' },
        { name: 'Túi bí mật', hidden: true },
      ]),
    });

    expect(slugsOf((await search('cong so')).body)).toEqual(['seo']);
    expect(slugsOf((await search('blazer')).body)).toEqual(['items']);
    expect(slugsOf((await search('linen')).body)).toEqual(['items']);
    for (const internal of ['bi mat', 'P23', 'size']) {
      expect((await search(internal)).body, internal).toMatchObject({ total: 0, items: [] });
    }
  });

  it('never returns drafts and counts, sorts and paginates the filtered set', async () => {
    await addOutfit('ao-1', 'Áo một', {}, 3);
    await addOutfit('ao-2', 'Áo hai', {}, 2);
    await addOutfit('ao-3', 'Áo ba', {}, 1);
    await addOutfit('ao-draft', 'Áo nháp', { status: 'draft' });
    await addOutfit('quan', 'Quần tây');

    const first = await search('ao');
    expect(first.body).toMatchObject({ total: 3, page: 1, size: 2 });
    expect(slugsOf(first.body)).toEqual(['ao-3', 'ao-2']);
    expect(slugsOf((await search('ao', { page: 2 })).body)).toEqual(['ao-1']);
    expect(Object.keys(first.body.items[0]).sort()).toEqual(['modelImage', 'slug', 'title', 'updatedAt']);

    expect((await search('   ')).body.total).toBe(4);
  });

  it('treats regex characters literally and bounds the query length', async () => {
    await addOutfit('literal', 'Áo [mới]');
    await addOutfit('plain', 'Áo mới');
    expect(slugsOf((await search('[moi]')).body)).toEqual(['literal']);
    expect((await search('.*')).body).toMatchObject({ total: 0, items: [] });
    expect((await search('x'.repeat(101))).status).toBe(400);
  });

  it('treats sentence punctuation and hyphens as word separators', async () => {
    await addOutfit('so-mi', 'Áo sơ mi, quần tây', {}, 1);
    await addOutfit('dam', 'Đầm đen', {}, 2);
    for (const q of ['áo, quần', 'sơ mi.', 'áo-sơ-mi', '(quần tây)', 'áo/quần']) {
      expect(slugsOf((await search(q)).body), q).toEqual(['so-mi']);
    }
  });

  it('returns nothing, not everything, when the query has no letter or digit', async () => {
    await addOutfit('ao', 'Áo');
    for (const q of ['!!!', '.*', '- , .', '[]']) {
      expect((await search(q)).body, q).toMatchObject({ total: 0, items: [] });
    }
  });
});
