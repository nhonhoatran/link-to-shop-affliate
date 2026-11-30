import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { OutfitModel } from '../src/models/outfit-model';
import { ProductModel } from '../src/models/product-model';
import { importMappingSheet } from '../src/services/sheet-import/mapping-sheet-import-service';
import type * as RemoteImageFetch from '../src/services/remote-image-fetch-service';
import { adminApi } from './helpers/content-api';
import { createFakeNetwork } from './helpers/fake-https';
import { buildProductPayload, seedOutfit } from './helpers/product-fixtures';
import { loggedInAgent, makePng, startTestApp, type TestApp } from './helpers/test-app';

const shared = vi.hoisted(() => ({
  network: undefined as undefined | ReturnType<typeof createFakeNetwork>,
  /** Runs while the import is waiting for the shop image, i.e. between its read and its write. */
  duringFetch: undefined as undefined | (() => Promise<void>),
}));
vi.mock('../src/services/remote-image-fetch-service', async (importOriginal) => {
  const original = await importOriginal<typeof RemoteImageFetch>();
  return {
    ...original,
    fetchRemoteImage: async (url: string, options: Parameters<typeof original.fetchRemoteImage>[1]) => {
      await shared.duringFetch?.();
      return original.fetchRemoteImage(url, { ...options, request: shared.network!.request, lookup: shared.network!.lookup });
    },
  };
});

let testApp: TestApp;
let api: ReturnType<typeof adminApi>;
let png: Buffer;

beforeAll(async () => {
  testApp = await startTestApp();
  api = adminApi(await loggedInAgent(testApp));
  png = await makePng(500, 500);
});
afterAll(async () => {
  await testApp.stop();
});
beforeEach(async () => {
  await Promise.all([ProductModel.deleteMany({}), OutfitModel.deleteMany({})]);
  testApp.revalidateHits.length = 0;
  shared.duringFetch = undefined;
  shared.network = createFakeNetwork({ 'img.shop.test': ['93.184.216.34'] }, { 'img.shop.test/p5.png': { headers: { 'content-type': 'image/png' }, chunks: [png] } });
});

const tsv = (...lines: string[][]) => lines.map((cells) => cells.join('\t')).join('\n');
const apply = (text: string) => api.post('/api/admin/sheet-import/mapping/apply', { text, outfitNumber: 15 });
const reload = async (id: string) => (await OutfitModel.findById(id).lean())!;
const addProduct = (overrides = {}) => api.post('/api/admin/products', buildProductPayload(overrides));

describe('mapping import: guarded write of items only', () => {
  it('answers 409 and overwrites nothing when the outfit changed between the read and the write', async () => {
    const id = await seedOutfit('look-15', [{ productCode: 'P1', name: 'Blazer' }], { number: 15 });
    await addProduct({ code: 'P5', name: 'Áo', affiliateUrl: '', imageUrl: 'https://img.shop.test/p5.png' });
    shared.duringFetch = async () => {
      await OutfitModel.updateOne({ _id: id }, { $set: { status: 'draft', title: 'Tên mới của admin B' } });
    };

    const response = await apply(tsv(['Mã SP', 'Tên hiển thị', 'Có trên lookbook'], ['P1', 'Tên món từ sheet', 'x'], ['P5', '', 'không']));
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('CONFLICT');
    expect(response.body.error.message).toBe('Outfit vừa được sửa ở nơi khác, hãy xem trước lại');
    const after = await reload(id);
    expect(after).toMatchObject({ status: 'draft', title: 'Tên mới của admin B' });
    expect(after.items).toHaveLength(1);
    expect(after.items[0]!.name).toBe('Blazer');
    expect(testApp.revalidateHits).toHaveLength(0);
  });

  it('writes only the items: title, status and the rest stay as stored', async () => {
    const id = await seedOutfit('look-15', [{ productCode: 'P1', name: 'Blazer' }], { number: 15 });
    const before = await reload(id);
    const response = await apply(tsv(['Mã SP', 'Tên hiển thị'], ['P1', 'Blazer kem']));
    expect(response.body).toMatchObject({ applied: true, summary: { update: 1 } });
    const after = await reload(id);
    expect(after.items[0]!.name).toBe('Blazer kem');
    expect({ ...after, items: [], updatedAt: 0 }).toEqual({ ...before, items: [], updatedAt: 0 });
    expect(after.updatedAt.getTime()).toBeGreaterThanOrEqual(before.updatedAt.getTime());
    expect(testApp.revalidateHits.flatMap((hit) => hit.paths)).toEqual(expect.arrayContaining(['/look/look-15', '/15']));
  });
});

describe('mapping import: outfit-number column for the Google source', () => {
  const ROWS = [['Mã SP', 'Tên hiển thị'], ['P1', 'Tên từ sheet']];

  it('is required for rows read from Google: reported as missing, nothing applied', async () => {
    const id = await seedOutfit('look-15', [{ productCode: 'P1', name: 'Blazer' }], { number: 15 });
    const result = await importMappingSheet(ROWS, 15, true, testApp.ctx, { requireOutfitColumn: true });
    expect(result).toMatchObject({ applied: false, missingRequired: ['outfitNumber'], rows: [] });
    expect(result.messages[0]).toBe("Thiếu cột bắt buộc: Mã outfit");
    expect((await reload(id)).items[0]!.name).toBe('Blazer');
  });

  it('stays optional for pasted text and is accepted from Google when present', async () => {
    const id = await seedOutfit('look-15', [{ productCode: 'P1', name: 'Blazer' }], { number: 15 });
    const pasted = await apply(tsv(...ROWS));
    expect(pasted.body).toMatchObject({ applied: true, missingRequired: [] });
    const withColumn = await importMappingSheet([['Mã outfit', 'Mã SP', 'Tên hiển thị'], ['15', 'P1', 'Lại đổi'], ['16', 'P1', 'Outfit khác']], 15, true, testApp.ctx, { requireOutfitColumn: true });
    expect(withColumn.summary).toMatchObject({ update: 1, skip: 1 });
    expect((await reload(id)).items[0]!.name).toBe('Lại đổi');
  });
});

describe('mapping import: anchor tolerance and the catalogue rule', () => {
  it('treats a TSV round trip (ratios rounded to 3 decimals) as unchanged and does not bump updatedAt', async () => {
    const id = await seedOutfit('look-15', [{ productCode: 'P1' }, { productCode: 'P2' }], { number: 15 });
    await OutfitModel.updateOne({ _id: id }, { $set: { 'items.0.anchor': { x: 50.345, y: 25.123 } } }, { timestamps: false });
    const before = await reload(id);
    await new Promise((resolve) => setTimeout(resolve, 15));

    const same = await apply(tsv(['Mã SP', 'X', 'Y'], ['P1', '0.503', '0.251']));
    expect(same.body.rows[0]).toMatchObject({ action: 'unchanged', changes: [] });
    const after = await reload(id);
    expect(after.updatedAt.getTime()).toBe(before.updatedAt.getTime());
    expect(after.items[0]!.anchor).toEqual({ x: 50.345, y: 25.123 });

    const moved = await apply(tsv(['Mã SP', 'X', 'Y'], ['P1', '0.51', '0.251']));
    expect(moved.body.rows[0]).toMatchObject({ action: 'update', changes: ['anchor'] });
    expect((await reload(id)).items[0]!.anchor).toEqual({ x: 51, y: 25.1 });
  });

  it('mirrors the product: an absent price and a cleared flash sale are removed, a missing link keeps the item link', async () => {
    const id = await seedOutfit('look-15', [{ productCode: 'P1', price: 289000, isFlashSale: true, affiliateUrl: 'https://old.example.com/x' }], { number: 15 });
    await ProductModel.create({ code: 'P1', name: 'Áo', affiliateUrl: '' });
    const response = await apply(tsv(['Mã SP', 'Tên hiển thị'], ['P1', '']));
    expect(response.body.rows[0]).toMatchObject({ action: 'update', changes: ['price', 'isFlashSale'] });
    const item = (await reload(id)).items[0]!;
    expect(item).not.toHaveProperty('price');
    expect(item).not.toHaveProperty('isFlashSale');
    expect(item.affiliateUrl).toBe('https://old.example.com/x');
  });
});
