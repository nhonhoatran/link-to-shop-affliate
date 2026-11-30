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

const createProduct = async (overrides = {}) => {
  const response = await api.post('/api/admin/products', buildProductPayload(overrides));
  if (response.status !== 201) throw new Error(`create failed: ${response.status} ${JSON.stringify(response.body)}`);
  return response.body.product as { id: string; code: string };
};

describe('products: access and validation', () => {
  it('rejects anonymous requests', async () => {
    const anonymous = supertest(testApp.app);
    expect((await anonymous.get('/api/admin/products')).status).toBe(401);
    expect((await anonymous.get('/api/admin/products/by-code/P1')).status).toBe(401);
  });

  it('validates the body with field errors', async () => {
    const response = await api.post('/api/admin/products', { code: 'bad code', name: '', affiliateUrl: 'http://x.test' });
    expect(response.status).toBe(400);
    expect(Object.keys(response.body.error.fields)).toEqual(expect.arrayContaining(['code', 'name', 'affiliateUrl']));
  });
});

describe('products: CRUD', () => {
  it('creates (201), reads by id and by code (case-insensitive), 404 otherwise', async () => {
    const created = await api.post('/api/admin/products', buildProductPayload({ variants: 'Đen, Kem', isFlashSale: true }));
    expect(created.status).toBe(201);
    expect(created.body.propagatedOutfits).toBe(0);
    expect(created.body.product).toMatchObject({ code: 'P1', name: 'Áo blazer kem', price: 289000, variants: 'Đen, Kem', isFlashSale: true });

    const byId = await api.get(`/api/admin/products/${created.body.product.id}`);
    expect(byId.body.code).toBe('P1');
    const byCode = await api.get('/api/admin/products/by-code/p1');
    expect(byCode.status).toBe(200);
    expect(byCode.body.id).toBe(created.body.product.id);
    expect((await api.get('/api/admin/products/by-code/NOPE')).status).toBe(404);
    expect((await api.get('/api/admin/products/64b7f0c2a1b2c3d4e5f60801')).status).toBe(404);
    expect((await api.get('/api/admin/products/not-an-id')).status).toBe(404);
  });

  it('replaces on PUT: fields left out are removed', async () => {
    const product = await createProduct({ price: 100000, variants: 'Đen', note: 'x', isFlashSale: true, imageUrl: 'https://i.test/a.jpg' });
    const response = await api.put(`/api/admin/products/${product.id}`, { code: 'P1', name: 'Tên mới', affiliateUrl: '' });
    expect(response.status).toBe(200);
    expect(response.body.product).not.toHaveProperty('price');
    expect(response.body.product).not.toHaveProperty('variants');
    expect(response.body.product).not.toHaveProperty('isFlashSale');
    expect(response.body.product).toMatchObject({ name: 'Tên mới', affiliateUrl: '' });
    const stored = await ProductModel.findById(product.id).lean();
    expect(stored).not.toHaveProperty('price');
    expect(stored).not.toHaveProperty('affiliateUrlKey');
  });

  it('deletes with 204 and leaves outfit items untouched', async () => {
    const product = await createProduct();
    const outfitId = await seedOutfit('o1', [{ productCode: 'P1', price: 289000 }]);
    expect((await api.del(`/api/admin/products/${product.id}`)).status).toBe(204);
    expect((await api.del(`/api/admin/products/${product.id}`)).status).toBe(404);
    const outfit = await OutfitModel.findById(outfitId).lean();
    expect(outfit!.items[0]).toMatchObject({ productCode: 'P1', price: 289000 });
  });

  it('allows many products without a link (no unique clash on the empty link)', async () => {
    await createProduct({ code: 'A1', affiliateUrl: '' });
    expect((await api.post('/api/admin/products', buildProductPayload({ code: 'A2', affiliateUrl: '' }))).status).toBe(201);
  });
});

describe('products: duplicates', () => {
  it('409 on a duplicate code with fields.code', async () => {
    await createProduct();
    const response = await api.post('/api/admin/products', buildProductPayload({ affiliateUrl: 'https://shop.example.com/other' }));
    expect(response.status).toBe(409);
    expect(response.body.error.fields.code).toBe('Mã SP P1 đã có');
  });

  it('409 on a duplicate link (normalised) naming the other code, also on update', async () => {
    await createProduct({ code: 'P1', affiliateUrl: 'https://Shop.Example.com/p1/?aff=1#frag' });
    const clash = await api.post('/api/admin/products', buildProductPayload({ code: 'P2', affiliateUrl: 'https://shop.example.com/p1?aff=1' }));
    expect(clash.status).toBe(409);
    expect(clash.body.error.fields.affiliateUrl).toBe('Link đã dùng cho mã P1');

    const p2 = await createProduct({ code: 'P2', affiliateUrl: 'https://shop.example.com/p2' });
    const update = await api.put(`/api/admin/products/${p2.id}`, buildProductPayload({ code: 'P2', affiliateUrl: 'https://shop.example.com/p1?aff=1' }));
    expect(update.status).toBe(409);
    // Saving a product with its own link is not a clash.
    expect((await api.put(`/api/admin/products/${p2.id}`, buildProductPayload({ code: 'P2', affiliateUrl: 'https://shop.example.com/p2' }))).status).toBe(200);
  });

  it('400 when an update changes the code (also onto an existing one); the product is untouched', async () => {
    await createProduct({ code: 'P1' });
    const p2 = await createProduct({ code: 'P2', affiliateUrl: 'https://shop.example.com/p2' });
    for (const code of ['P1', 'P3']) {
      const response = await api.put(`/api/admin/products/${p2.id}`, buildProductPayload({ code, affiliateUrl: 'https://shop.example.com/p2' }));
      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(response.body.error.fields.code).toBe('Không đổi mã SP sau khi tạo; hãy tạo mã mới');
    }
    expect((await api.get(`/api/admin/products/${p2.id}`)).body.code).toBe('P2');
  });
});

describe('products: list and usage', () => {
  it('lists by code with usage counts, search (escaped regex), flash filter and paging', async () => {
    await createProduct({ code: 'B2', name: 'Túi (xách)', affiliateUrl: 'https://shop.example.com/b2' });
    await createProduct({ code: 'A1', name: 'Áo', affiliateUrl: 'https://shop.example.com/a1', isFlashSale: true });
    await createProduct({ code: 'C3', name: 'Giày', affiliateUrl: '' });
    await seedOutfit('o1', [{ productCode: 'A1' }, { productCode: 'A1' }, { productCode: 'B2' }]);
    await seedOutfit('o2', [{ productCode: 'A1' }]);

    const all = await api.get('/api/admin/products');
    expect(all.body.items.map((item: { code: string }) => item.code)).toEqual(['A1', 'B2', 'C3']);
    expect(all.body.items.map((item: { usageCount: number }) => item.usageCount)).toEqual([2, 1, 0]);
    expect(all.body).toMatchObject({ total: 3, page: 1 });

    expect((await api.get('/api/admin/products?q=' + encodeURIComponent('(xách)'))).body.items.map((i: { code: string }) => i.code)).toEqual(['B2']);
    expect((await api.get('/api/admin/products?q=.*')).body.total).toBe(0);
    expect((await api.get('/api/admin/products?q=shop.example.com/a1')).body.total).toBe(1);
    expect((await api.get('/api/admin/products?flashSale=true')).body.items.map((i: { code: string }) => i.code)).toEqual(['A1']);
    const page2 = await api.get('/api/admin/products?size=2&page=2');
    expect(page2.body.items.map((i: { code: string }) => i.code)).toEqual(['C3']);
  });

  it('reports which outfits use a code', async () => {
    const product = await createProduct();
    await seedOutfit('o1', [{ productCode: 'P1', name: 'Blazer' }, { name: 'Khác' }], { number: 15 });
    await seedOutfit('o2', [{ name: 'Không mã' }], { status: 'draft' });
    const usage = await api.get(`/api/admin/products/${product.id}/usage`);
    expect(usage.status).toBe(200);
    expect(usage.body.items).toEqual([expect.objectContaining({ slug: 'o1', number: 15, status: 'published', itemNames: ['Blazer'] })]);
    expect((await api.get('/api/admin/products/64b7f0c2a1b2c3d4e5f60801/usage')).status).toBe(404);
  });
});

describe('products: propagation to outfit items', () => {
  it('copies price, flash sale and link, keeps updatedAt, revalidates only changed published outfits', async () => {
    const published = await seedOutfit('pub', [{ productCode: 'P1', price: 100000 }, { productCode: 'P9', price: 5 }], { number: 7 });
    await seedOutfit('draft', [{ productCode: 'P1', price: 100000 }], { status: 'draft' });
    await seedOutfit('same', [{ productCode: 'P1', price: 289000, isFlashSale: true, affiliateUrl: 'https://shop.example.com/p1?aff=1' }]);
    const before = (await OutfitModel.findById(published).lean())!.updatedAt;
    await new Promise((resolve) => setTimeout(resolve, 15));

    const response = await api.post('/api/admin/products', buildProductPayload({ isFlashSale: true }));
    expect(response.body.propagatedOutfits).toBe(2);

    const after = (await OutfitModel.findById(published).lean())!;
    expect(after.updatedAt.getTime()).toBe(before.getTime());
    expect(after.items[0]).toMatchObject({ price: 289000, isFlashSale: true, affiliateUrl: 'https://shop.example.com/p1?aff=1' });
    expect(after.items[1]).toMatchObject({ productCode: 'P9', price: 5 });

    const paths = testApp.revalidateHits.flatMap((hit) => hit.paths);
    expect(paths).toEqual(expect.arrayContaining(['/look/pub', '/7']));
    expect(paths).not.toContain('/look/draft');
    expect(paths).not.toContain('/look/same');
  });

  it('removes price and flash sale when the product no longer has them, and keeps the item link if the product has none', async () => {
    const product = await createProduct({ isFlashSale: true });
    const id = await seedOutfit('o1', [{ productCode: 'P1', price: 289000, isFlashSale: true, affiliateUrl: 'https://old.example.com/x' }]);
    const response = await api.put(`/api/admin/products/${product.id}`, { code: 'P1', name: 'Áo', affiliateUrl: '' });
    expect(response.body.propagatedOutfits).toBe(1);
    const item = (await OutfitModel.findById(id).lean())!.items[0]!;
    expect(item).not.toHaveProperty('price');
    expect(item).not.toHaveProperty('isFlashSale');
    expect(item.affiliateUrl).toBe('https://old.example.com/x');
  });

  it('revalidates in batches of at most 10 outfits (<= 50 paths per call)', async () => {
    await Promise.all(Array.from({ length: 23 }, (_, i) => seedOutfit(`bulk-${i}`, [{ productCode: 'P1', price: 1 }], { number: 100 + i })));
    testApp.revalidateHits.length = 0;
    const response = await api.post('/api/admin/products', buildProductPayload());
    expect(response.body.propagatedOutfits).toBe(23);
    expect(testApp.revalidateHits).toHaveLength(3);
    for (const hit of testApp.revalidateHits) expect(hit.paths.length).toBeLessThanOrEqual(50);
    const lookPaths = testApp.revalidateHits.flatMap((hit) => hit.paths).filter((path) => path.startsWith('/look/'));
    expect(new Set(lookPaths).size).toBe(23);
  });
});
