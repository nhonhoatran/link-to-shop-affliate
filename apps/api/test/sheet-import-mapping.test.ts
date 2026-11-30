import supertest from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { OutfitModel } from '../src/models/outfit-model';
import { ProductModel } from '../src/models/product-model';
import { adminApi } from './helpers/content-api';
import type * as RemoteImageFetch from '../src/services/remote-image-fetch-service';
import { createFakeNetwork, type FakeResponse } from './helpers/fake-https';
import { buildProductPayload, seedOutfit } from './helpers/product-fixtures';
import { loggedInAgent, makePng, startTestApp, type TestApp } from './helpers/test-app';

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

const serve = (routes: Record<string, FakeResponse> = {}) => {
  network.current = createFakeNetwork({ 'img.shop.test': ['93.184.216.34'] }, routes);
};
const IMAGE_OK: FakeResponse = { headers: { 'content-type': 'image/png' }, get chunks() { return [png]; } };

beforeEach(async () => {
  await Promise.all([ProductModel.deleteMany({}), OutfitModel.deleteMany({})]);
  testApp.revalidateHits.length = 0;
  serve();
});

const tsv = (...lines: string[][]) => lines.map((cells) => cells.join('\t')).join('\n');
const HEADER = ['Mã outfit', 'Mã SP', 'Biến thể', 'Thứ tự', 'Tên hiển thị', 'Có trên lookbook', 'Bên', 'X', 'Y'];
const preview = (text: string, outfitNumber = 15) => api.post('/api/admin/sheet-import/mapping/preview', { text, outfitNumber });
const apply = (text: string, outfitNumber = 15) => api.post('/api/admin/sheet-import/mapping/apply', { text, outfitNumber });
const reload = async (id: string) => (await OutfitModel.findById(id).lean())!;

/** Outfit #15: P1 (left), P23 (right), P9 (left); all anchored, published. */
const seedOutfit15 = async () => {
  const id = await seedOutfit('look-15', [{ productCode: 'P1', name: 'Blazer' }, { productCode: 'P23', name: 'Túi' }, { productCode: 'P9', name: 'Giày' }], { number: 15 });
  await OutfitModel.updateOne({ _id: id }, { $set: { featured: true } });
  return id;
};
const addProduct = (overrides = {}) => api.post('/api/admin/products', buildProductPayload(overrides));

describe('mapping sheet import: access and input', () => {
  it('requires a session, a known outfit number and a readable sheet', async () => {
    expect((await supertest(testApp.app).post('/api/admin/sheet-import/mapping/preview').send({ text: 'x', outfitNumber: 1 })).status).toBe(401);
    expect((await api.post('/api/admin/sheet-import/mapping/preview', { text: 'x' })).status).toBe(400);
    expect((await preview(tsv(HEADER, ['', 'P1', '', '', '', '', '', '', '']), 99)).status).toBe(404);

    await seedOutfit15();
    const noCode = await apply(tsv(['Tên hiển thị', 'Bên'], ['A', 'trái']));
    expect(noCode.body).toMatchObject({ applied: false, missingRequired: ['productCode'] });
  });
});

describe('mapping sheet import: existing items', () => {
  const SHEET = tsv(
    HEADER,
    ['#15', 'p1', 'Kem', '2', 'Blazer kem', 'x', 'phải', '0.5', '25%'],
    ['15', 'P23', '', '', '', '', '', '', ''],
    ['16', 'P9', '', '', 'Của outfit khác', 'x', '', '', ''],
  );

  it('previews the changes row by row and writes nothing', async () => {
    // Product first: creating it afterwards would already copy price and link into the items.
    await addProduct({ price: 289000, isFlashSale: true });
    const id = await seedOutfit15();
    const before = await reload(id);
    const response = await preview(SHEET);
    expect(response.status).toBe(200);
    expect(response.body.applied).toBe(false);
    expect(response.body.summary).toMatchObject({ update: 2, skip: 1, create: 0, error: 0 });
    expect(response.body.rows[0]).toMatchObject({ key: 'P1', action: 'update' });
    expect(response.body.rows[0].changes).toEqual(expect.arrayContaining(['name', 'variant', 'side', 'order', 'anchor', 'price', 'isFlashSale', 'affiliateUrl']));
    expect(response.body.rows[1]).toMatchObject({ key: 'P23', action: 'update', changes: ['hidden'] });
    expect(response.body.rows[2]).toMatchObject({ action: 'skip' });
    expect(response.body.messages).toEqual([expect.stringContaining('Giày')]);
    expect(await reload(id)).toEqual(before);
  });

  it('applies by product code, keeps the rest of the outfit, and revalidates', async () => {
    await addProduct({ price: 289000, isFlashSale: true });
    const id = await seedOutfit15();
    const collection = '64b7f0c2a1b2c3d4e5f60801';
    await OutfitModel.updateOne({ _id: id }, { $set: { collectionIds: [collection], showArrows: true } });
    const before = await reload(id);

    const response = await apply(SHEET);
    expect(response.body).toMatchObject({ applied: true, summary: { update: 2, skip: 1 } });
    const after = await reload(id);
    const [p1, p23, p9] = after.items;
    expect(p1).toMatchObject({
      name: 'Blazer kem', variant: 'Kem', side: 'right', order: 2, anchor: { x: 50, y: 25 },
      price: 289000, isFlashSale: true, affiliateUrl: 'https://shop.example.com/p1?aff=1',
    });
    expect(p23).toMatchObject({ productCode: 'P23', hidden: true });
    expect(p23).not.toHaveProperty('anchor', undefined);
    expect(p9).toEqual(before.items[2]);
    expect(after).toMatchObject({
      slug: 'look-15', number: 15, title: 'look-15', seoDescription: before.seoDescription, status: 'published', featured: true, showArrows: true,
    });
    expect((after.collectionIds ?? []).map(String)).toEqual([collection]);
    expect(testApp.revalidateHits.flatMap((hit) => hit.paths)).toEqual(expect.arrayContaining(['/look/look-15', '/15']));

    // Re-running changes nothing.
    const again = await apply(SHEET);
    expect(again.body.summary).toMatchObject({ update: 0, unchanged: 2, skip: 1 });
  });

  it('hides items on "Có trên lookbook" = empty and shows them again on x, without needing an anchor while hidden', async () => {
    const id = await seedOutfit15();
    await OutfitModel.updateOne({ _id: id }, { $unset: { 'items.1.anchor': 1 } });
    const hide = await apply(tsv(['Mã SP', 'Có trên lookbook'], ['P23', 'không']));
    expect(hide.body.rows[0].action).toBe('update');
    expect((await reload(id)).items[1]!.hidden).toBe(true);
    const show = await apply(tsv(['Mã SP', 'Có trên lookbook', 'X', 'Y'], ['P23', 'x', '0.7', '0.6']));
    expect(show.body.summary.update).toBe(1);
    expect((await reload(id)).items[1]).toMatchObject({ anchor: { x: 70, y: 60 } });
    expect((await reload(id)).items[1]).not.toHaveProperty('hidden');
  });

  it('reports bad cells and repeated codes as row errors but applies the other rows', async () => {
    const id = await seedOutfit15();
    const response = await apply(tsv(HEADER, ['15', 'P1', '', '', '', '', 'giữa', '', ''], ['15', 'P23', '', '', 'Túi mới', '', '', '2', ''], ['15', 'P23', '', '', 'Lặp', '', '', '', ''], ['15', 'zz zz', '', '', '', '', '', '', '']));
    expect(response.body.rows.map((row: { action: string }) => row.action)).toEqual(['error', 'update', 'error', 'error']);
    expect(response.body.rows[2].messages[0]).toMatch(/nhiều lần/);
    expect((await reload(id)).items[1]!.name).toBe('Túi mới');
    expect(response.body.rows[1].messages.join(' ')).toMatch(/cả X và Y/);
  });
});

describe('mapping sheet import: new items from the shop image', () => {
  const NEW_ROW = tsv(HEADER, ['15', 'P5', 'Đen', '', '', 'x', '', '0.3', '0.8']);

  it('previews "create" without fetching, then applies by fetching the shop image', async () => {
    const id = await seedOutfit15();
    await addProduct({ code: 'P5', name: 'Áo thun', affiliateUrl: 'https://shop.example.com/p5', imageUrl: 'https://img.shop.test/p5.png', price: 99000 });
    serve({ 'img.shop.test/p5.png': IMAGE_OK });
    const puts = testApp.s3Puts.length;

    const dry = await preview(NEW_ROW);
    expect(dry.body.rows[0]).toMatchObject({ action: 'create' });
    expect(dry.body.rows[0].messages.join(' ')).toMatch(/Sẽ lấy ảnh shop/);
    expect(network.current!.connects).toEqual([]);
    expect(testApp.s3Puts).toHaveLength(puts);
    expect((await reload(id)).items).toHaveLength(3);

    const done = await apply(NEW_ROW);
    expect(done.body).toMatchObject({ applied: true, summary: { create: 1, error: 0 } });
    expect(done.body.rows[0].messages.join(' ')).toMatch(/Đã lấy ảnh shop/);
    expect(testApp.s3Puts).toHaveLength(puts + 1);
    const item = (await reload(id)).items[3]!;
    expect(item).toMatchObject({
      name: 'Áo thun', productCode: 'P5', variant: 'Đen', price: 99000, affiliateUrl: 'https://shop.example.com/p5', anchor: { x: 30, y: 80 },
    });
    expect(item.image.key).toMatch(/^public\/item\//);
    expect(item.side).toBe('right');
    expect(item.order).toBe(1);

    const again = await apply(NEW_ROW);
    expect(again.body.summary).toMatchObject({ create: 0, unchanged: 1 });
    expect(testApp.s3Puts).toHaveLength(puts + 1);
  });

  it('errors a missing item with no catalogue entry or no shop image', async () => {
    await seedOutfit15();
    await addProduct({ code: 'P6', name: 'Không ảnh', affiliateUrl: '' });
    const response = await apply(tsv(['Mã SP', 'Bên'], ['P6', ''], ['P404', '']));
    for (const row of response.body.rows) {
      expect(row).toMatchObject({ action: 'error', messages: ['Chưa có món và chưa có link ảnh shop — tải ảnh thẻ trước'] });
    }
  });

  it('turns an image download failure into a row error and still applies the other rows', async () => {
    const id = await seedOutfit15();
    await addProduct({ code: 'P5', name: 'Áo thun', affiliateUrl: '', imageUrl: 'https://img.shop.test/gone.png' });
    serve({ 'img.shop.test/gone.png': { status: 404 } });
    const response = await apply(tsv(['Mã SP', 'Tên hiển thị', 'X', 'Y'], ['P5', '', '0.3', '0.3'], ['P1', 'Tên khác', '', '']));
    expect(response.body.rows[0]).toMatchObject({ action: 'error' });
    expect(response.body.rows[0].messages[0]).toMatch(/Không lấy được ảnh shop: Không tải được ảnh/);
    expect(response.body.rows[1].action).toBe('update');
    const after = await reload(id);
    expect(after.items).toHaveLength(3);
    expect(after.items[0]!.name).toBe('Tên khác');
  });

  it('balances new items to the emptier side and appends to the end of that side', async () => {
    const id = await seedOutfit('look-15', [{ productCode: 'P1' }, { productCode: 'P2' }, { productCode: 'P3' }], { number: 15 });
    await OutfitModel.updateOne({ _id: id }, { $set: { 'items.0.side': 'left', 'items.1.side': 'left', 'items.2.side': 'right', 'items.0.order': 0, 'items.1.order': 1, 'items.2.order': 4 } });
    await addProduct({ code: 'P5', name: 'Áo', affiliateUrl: '', imageUrl: 'https://img.shop.test/p5.png' });
    await addProduct({ code: 'P7', name: 'Quần', affiliateUrl: '', imageUrl: 'https://img.shop.test/p5.png' });
    serve({ 'img.shop.test/p5.png': IMAGE_OK });
    await apply(tsv(['Mã SP', 'X', 'Y'], ['P5', '0.1', '0.1'], ['P7', '0.2', '0.2']));
    const items = (await reload(id)).items;
    expect(items[3]).toMatchObject({ productCode: 'P5', side: 'right', order: 5 });
    expect(items[4]).toMatchObject({ productCode: 'P7', side: 'left', order: 2 });
  });
});

describe('mapping sheet import: publish rules block the whole write', () => {
  it('writes nothing and fetches nothing when a new visible item has no anchor on a published outfit', async () => {
    const id = await seedOutfit15();
    await addProduct({ code: 'P5', name: 'Áo', affiliateUrl: '', imageUrl: 'https://img.shop.test/p5.png' });
    serve({ 'img.shop.test/p5.png': IMAGE_OK });
    const before = await reload(id);
    const puts = testApp.s3Puts.length;

    const response = await apply(tsv(['Mã SP', 'Tên hiển thị'], ['P5', 'Áo mới'], ['P1', 'Đổi tên']));
    expect(response.status).toBe(200);
    expect(response.body.applied).toBe(false);
    expect(response.body.messages[0]).toMatch(/Áo mới.*thiếu điểm neo/);
    expect(network.current!.connects).toEqual([]);
    expect(testApp.s3Puts).toHaveLength(puts);
    expect(await reload(id)).toEqual(before);

    // A hidden new item needs no anchor.
    const hidden = await apply(tsv(['Mã SP', 'Có trên lookbook'], ['P5', 'không']));
    expect(hidden.body).toMatchObject({ applied: true, summary: { create: 1 } });
    expect((await reload(id)).items[3]).toMatchObject({ productCode: 'P5', hidden: true });
  });

  it('blocks going over 30 items', async () => {
    const items = Array.from({ length: 30 }, (_, index) => ({ productCode: `Q${index}` }));
    const id = await seedOutfit('full', items, { number: 15, status: 'draft' });
    await addProduct({ code: 'P5', name: 'Áo', affiliateUrl: '', imageUrl: 'https://img.shop.test/p5.png' });
    const response = await apply(tsv(['Mã SP', 'Bên'], ['P5', 'trái']));
    expect(response.body.applied).toBe(false);
    expect(response.body.messages.join(' ')).toMatch(/Outfit/);
    expect((await reload(id)).items).toHaveLength(30);
  });
});
