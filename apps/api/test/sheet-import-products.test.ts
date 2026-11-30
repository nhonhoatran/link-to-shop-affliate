import supertest from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { OutfitModel } from '../src/models/outfit-model';
import { ProductModel } from '../src/models/product-model';
import { adminApi } from './helpers/content-api';
import { buildProductPayload, seedOutfit } from './helpers/product-fixtures';
import { loggedInAgent, startTestApp, type TestApp } from './helpers/test-app';

let testApp: TestApp;
let api: ReturnType<typeof adminApi>;

beforeAll(async () => {
  testApp = await startTestApp();
  api = adminApi(await loggedInAgent(testApp));
});

afterAll(async () => {
  await testApp.stop();
});

beforeEach(async () => {
  await Promise.all([ProductModel.deleteMany({}), OutfitModel.deleteMany({})]);
  testApp.revalidateHits.length = 0;
});

const tsv = (...lines: string[][]) => lines.map((cells) => cells.join('\t')).join('\n');
const HEADER = ['Mã SP', 'Tên', 'Link affiliate', 'Ảnh', 'Giá', 'Đã bán', 'Tồn kho', 'Biến thể', 'Hoa hồng', 'Ghi chú'];
const preview = (text: string) => api.post('/api/admin/sheet-import/products/preview', { text });
const apply = (text: string) => api.post('/api/admin/sheet-import/products/apply', { text });

const SHEET = tsv(
  HEADER,
  ['p1', 'Áo blazer', 'https://shop.example.com/p1', '"=IMAGE(""https://img.example.com/p1.jpg"")"', '289.000đ', '1.200', '35', 'Kem, Đen', '10%', 'bán chạy'],
  ['P2', 'Quần', 'https://shop.example.com/p2', 'https://img.example.com/p2.jpg', '350k', '', '', '', '12', ''],
);

describe('product sheet import: access and unreadable input', () => {
  it('requires a session and validates the body', async () => {
    expect((await supertest(testApp.app).post('/api/admin/sheet-import/products/preview').send({ text: 'x' })).status).toBe(401);
    expect((await api.post('/api/admin/sheet-import/products/preview', { text: '' })).status).toBe(400);
    expect((await api.post('/api/admin/sheet-import/products/apply', { text: 'x', extra: 1 })).status).toBe(400);
  });

  it('explains a missing header row or required column and writes nothing', async () => {
    const noHeader = await apply('hello world\nfoo bar');
    expect(noHeader.status).toBe(200);
    expect(noHeader.body).toMatchObject({ applied: false, headerRow: 0, rows: [] });
    expect(noHeader.body.messages[0]).toMatch(/hàng tiêu đề/);

    const noCode = await apply(tsv(['Tên', 'Giá'], ['Áo', '1000']));
    expect(noCode.body).toMatchObject({ applied: false, missingRequired: ['code'], rows: [] });
    expect(await ProductModel.countDocuments()).toBe(0);
  });
});

describe('product sheet import: preview and apply', () => {
  it('previews without writing and reports recognised and unknown columns', async () => {
    const response = await preview(tsv([...HEADER, 'Cột lạ'], ['P1', 'Áo', '', '', '1000', '', '', '', '', '', 'x']));
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ applied: false, headerRow: 1, unknownHeaders: ['Cột lạ'], missingRequired: [], summary: { create: 1, error: 0 } });
    expect(response.body.columns.map((column: { field: string }) => column.field)).toContain('commission');
    expect(await ProductModel.countDocuments()).toBe(0);
  });

  it('creates rows on apply, reads IMAGE() formulas, and is idempotent', async () => {
    const first = await apply(SHEET);
    expect(first.body).toMatchObject({ applied: true, summary: { create: 2, unchanged: 0, error: 0 } });
    expect(first.body.rows[0]).toMatchObject({ row: 2, key: 'P1', action: 'create' });

    const stored = (await api.get('/api/admin/products/by-code/P1')).body;
    expect(stored).toMatchObject({
      name: 'Áo blazer', price: 289000, soldCount: 1200, stock: 35, variants: 'Kem, Đen', note: 'bán chạy',
      imageUrl: 'https://img.example.com/p1.jpg', commissionValue: 10, commissionUnit: 'percent',
    });

    const second = await apply(SHEET);
    expect(second.body.summary).toMatchObject({ create: 0, update: 0, unchanged: 2 });
    expect(await ProductModel.countDocuments()).toBe(2);
  });

  it('warns about an unverified commission unit and keeps the value without a unit', async () => {
    const response = await apply(SHEET);
    const row = response.body.rows[1];
    expect(row.messages).toContain('Chưa xác minh đơn vị hoa hồng (% hay đ), giá trị chưa dùng để tính');
    const stored = (await api.get('/api/admin/products/by-code/P2')).body;
    expect(stored.commissionValue).toBe(12);
    expect(stored).not.toHaveProperty('commissionUnit');
    // Same sheet again: the number is unchanged, so the row stays unchanged.
    expect((await apply(SHEET)).body.rows[1].action).toBe('unchanged');
  });

  it('updates by code: blank cells keep old values, changed ones are listed', async () => {
    await apply(SHEET);
    const response = await apply(tsv(['Mã SP', 'Tên', 'Giá', 'Tồn kho'], ['P1', '', '259.000', '']));
    expect(response.body.rows[0]).toMatchObject({ action: 'update', changes: ['price'] });
    const stored = (await api.get('/api/admin/products/by-code/P1')).body;
    expect(stored).toMatchObject({ name: 'Áo blazer', price: 259000, stock: 35, affiliateUrl: 'https://shop.example.com/p1' });
  });

  it('propagates price changes to outfit items without touching updatedAt', async () => {
    await apply(SHEET);
    const outfitId = await seedOutfit('look', [{ productCode: 'P1', price: 289000 }], { number: 3 });
    const before = (await OutfitModel.findById(outfitId).lean())!.updatedAt;
    await new Promise((resolve) => setTimeout(resolve, 15));
    testApp.revalidateHits.length = 0;

    const response = await apply(tsv(['Mã SP', 'Giá'], ['P1', '199.000']));
    expect(response.body).toMatchObject({ applied: true, propagatedOutfits: 1 });
    const outfit = (await OutfitModel.findById(outfitId).lean())!;
    expect(outfit.items[0]!.price).toBe(199000);
    expect(outfit.updatedAt.getTime()).toBe(before.getTime());
    expect(testApp.revalidateHits.flatMap((hit) => hit.paths)).toEqual(expect.arrayContaining(['/look/look', '/3']));

    expect((await preview(tsv(['Mã SP', 'Giá'], ['P1', '100.000']))).body.propagatedOutfits).toBe(0);
  });
});

describe('product sheet import: flash sale', () => {
  it('follows the flash column when present (empty = no)', async () => {
    await apply(tsv(['Mã SP', 'Tên', 'Flash sale'], ['A1', 'Áo', 'x'], ['A2', 'Quần', '']));
    expect((await api.get('/api/admin/products/by-code/A1')).body.isFlashSale).toBe(true);
    expect((await api.get('/api/admin/products/by-code/A2')).body).not.toHaveProperty('isFlashSale');
    await apply(tsv(['Mã SP', 'Flash sale'], ['A1', '']));
    expect((await api.get('/api/admin/products/by-code/A1')).body).not.toHaveProperty('isFlashSale');
  });

  it('without a flash column: "flash" in the price or note cells sets it, a row without the hint clears it', async () => {
    await apply(tsv(['Mã SP', 'Tên', 'Giá', 'Ghi chú'], ['A1', 'Áo', '100k flash', ''], ['A2', 'Quần', '100k', 'Flash 12h']));
    expect((await api.get('/api/admin/products/by-code/A1')).body.isFlashSale).toBe(true);
    expect((await api.get('/api/admin/products/by-code/A2')).body.isFlashSale).toBe(true);
    const again = await apply(tsv(['Mã SP', 'Giá', 'Ghi chú'], ['A1', '120k', 'hết đợt'], ['A2', '100k', 'flash tiếp']));
    expect(again.body.rows[0]).toMatchObject({ action: 'update' });
    expect(again.body.rows[0].changes).toContain('isFlashSale');
    expect((await api.get('/api/admin/products/by-code/A1')).body).not.toHaveProperty('isFlashSale');
    expect((await api.get('/api/admin/products/by-code/A2')).body.isFlashSale).toBe(true);
  });

  it('keeps the flag when the row has the price/note columns but both cells are empty', async () => {
    await apply(tsv(['Mã SP', 'Tên', 'Giá'], ['A1', 'Áo', '100k flash']));
    await apply(tsv(['Mã SP', 'Tên', 'Giá', 'Ghi chú'], ['A1', 'Áo', '', '']));
    expect((await api.get('/api/admin/products/by-code/A1')).body).toMatchObject({ price: 100000, isFlashSale: true });
  });

  it('without a flash, price or note column the current value is kept', async () => {
    await apply(tsv(['Mã SP', 'Tên', 'Giá'], ['A1', 'Áo', '100k flash']));
    await apply(tsv(['Mã SP', 'Tên'], ['A1', 'Áo mới']));
    expect((await api.get('/api/admin/products/by-code/A1')).body).toMatchObject({ name: 'Áo mới', isFlashSale: true });
  });
});

describe('product sheet import: affiliate links and batched revalidation', () => {
  it('reads the URL out of =HYPERLINK("url", "label") cells', async () => {
    const response = await apply(tsv(['Mã SP', 'Tên', 'Link affiliate'], ['H1', 'Áo', '"=HYPERLINK(""https://shop.example.com/h1?aff=1"", ""Mua ngay"")"']));
    expect(response.body.rows[0]).toMatchObject({ action: 'create' });
    expect((await api.get('/api/admin/products/by-code/H1')).body.affiliateUrl).toBe('https://shop.example.com/h1?aff=1');
  });

  it('stores the label, not the formula, when a name cell is a =HYPERLINK', async () => {
    await apply(tsv(['Mã SP', 'Tên', 'Link affiliate'], ['H2', '"=HYPERLINK(""https://shop.example.com/h2"", ""Áo khoác dù"")"', 'https://shop.example.com/h2']));
    expect((await api.get('/api/admin/products/by-code/H2')).body.name).toBe('Áo khoác dù');
  });

  it('previews a link already used by another code as an error even when the cell is a =HYPERLINK', async () => {
    await apply(tsv(['Mã SP', 'Tên', 'Link affiliate'], ['H3', 'Áo', 'https://shop.example.com/same']));
    const response = await preview(tsv(['Mã SP', 'Tên', 'Link affiliate'], ['H4', 'Quần', '"=HYPERLINK(""https://shop.example.com/same"", ""Mua"")"']));
    expect(response.body.rows[0]).toMatchObject({ action: 'error' });
    expect(response.body.rows[0].messages.join(' ')).toContain('H3');
  });

  it('revalidates each affected outfit once for the whole import, not once per row', async () => {
    await apply(tsv(['Mã SP', 'Tên', 'Giá'], ['A1', 'Áo', '100k'], ['A2', 'Quần', '100k'], ['A3', 'Túi', '100k']));
    await seedOutfit('both', [{ productCode: 'A1', price: 100000 }, { productCode: 'A2', price: 100000 }], { number: 5 });
    await seedOutfit('solo', [{ productCode: 'A3', price: 100000 }], { number: 6 });
    await seedOutfit('draft', [{ productCode: 'A1', price: 100000 }], { status: 'draft' });
    testApp.revalidateHits.length = 0;

    const response = await apply(tsv(['Mã SP', 'Giá'], ['A1', '90k'], ['A2', '80k'], ['A3', '70k']));
    expect(response.body).toMatchObject({ applied: true, propagatedOutfits: 3 });
    expect(testApp.revalidateHits).toHaveLength(1);
    const paths = testApp.revalidateHits[0]!.paths;
    expect(paths.filter((path) => path === '/look/both')).toHaveLength(1);
    expect(paths).toEqual(expect.arrayContaining(['/look/both', '/look/solo', '/5', '/6']));
    expect(paths).not.toContain('/look/draft');
    const both = (await OutfitModel.findOne({ slug: 'both' }).lean())!;
    expect(both.items.map((item) => item.price)).toEqual([90000, 80000]);
  });
});

describe('product sheet import: row errors', () => {
  it('reports duplicates, missing name, bad numbers and bad links per row and still applies the good rows', async () => {
    await api.post('/api/admin/products', buildProductPayload({ code: 'OLD', affiliateUrl: 'https://shop.example.com/old' }));
    const response = await apply(
      tsv(
        ['Mã SP', 'Tên', 'Link affiliate', 'Giá'],
        ['G1', 'Tốt', 'https://shop.example.com/g1', '100k'],
        ['g1', 'Trùng mã', 'https://shop.example.com/g1b', '100k'],
        ['G2', '', '', '100k'],
        ['G3', 'Giá sai', '', 'liên hệ'],
        ['G4', 'Trùng link trong dán', 'https://SHOP.example.com/g1/', '100k'],
        ['G5', 'Trùng link DB', 'https://shop.example.com/old', '100k'],
        ['G6', 'Link http', 'http://shop.example.com/g6', '100k'],
        ['', 'Thiếu mã', '', ''],
        ['bad code', 'Mã sai', '', ''],
      ),
    );
    expect(response.status).toBe(200);
    const byRow = Object.fromEntries(response.body.rows.map((row: { row: number }) => [row.row, row]));
    expect(byRow[2].action).toBe('create');
    expect(byRow[3]).toMatchObject({ action: 'error', messages: ['Mã SP G1 trùng với hàng 2'] });
    expect(byRow[4].messages[0]).toMatch(/Thiếu tên/);
    expect(byRow[5].messages[0]).toMatch(/Không hiểu giá/);
    expect(byRow[6].messages).toEqual(['Link đã dùng cho mã G1']);
    expect(byRow[7].messages).toEqual(['Link đã dùng cho mã OLD']);
    expect(byRow[8]).toMatchObject({ action: 'error' });
    expect(byRow[8].messages[0]).toMatch(/Link affiliate/);
    expect(byRow[9].messages).toEqual(['Thiếu mã SP']);
    expect(byRow[10].messages[0]).toMatch(/không hợp lệ/);
    expect(response.body.summary).toMatchObject({ create: 1, error: 8 });
    expect(await ProductModel.countDocuments()).toBe(2);
  });

  it('warns when an image cell holds no readable URL but still imports the row', async () => {
    const response = await apply(tsv(['Mã SP', 'Tên', 'Ảnh'], ['A1', 'Áo', '#VALUE!']));
    expect(response.body.rows[0]).toMatchObject({ action: 'create' });
    expect(response.body.rows[0].messages[0]).toMatch(/Hiện công thức/);
    expect(await ProductModel.countDocuments()).toBe(1);
  });
});
