import fs from 'node:fs';
import { expect, test, type APIRequestContext } from '@playwright/test';
import { adminApi, signInContext } from './support/admin-api';
import { stripUrl, uploadMedia, type ImageRef } from './support/collection-fixtures';
import { assetPath } from './support/env';

// SOP journey: catalogue product → outfit with a number → /<number> shows the card price → ops milestones in order
// → 1080 × 1920 poster PNG → sheet import creates a product. Everything created here is deleted in afterAll.
test.describe.configure({ mode: 'serial' });

const stamp = Date.now().toString(36);
const OUTFIT_NUMBER = 900_000 + (Date.now() % 90_000);
const SLUG = `e2e-sop-ops-${stamp}`;
const CODE = `E2E-SOP-${stamp.toUpperCase()}`;
const IMPORTED_CODE = `E2E-IMP-${stamp.toUpperCase()}`;
const LINK = 'https://example.com/e2e-sop-ops';

let api: APIRequestContext;
let outfitId = '';
const productIds: string[] = [];

const uploadItemImage = async (): Promise<ImageRef> => {
  const response = await api.post('/api/admin/media?kind=item', {
    multipart: {
      file: { name: 'ao-thun-trang.png', mimeType: 'image/png', buffer: fs.readFileSync(assetPath('ao-thun-trang.png')) },
    },
  });
  expect(response.status(), 'upload item image').toBe(201);
  return (await response.json()) as ImageRef;
};

test.beforeAll(async () => {
  api = await adminApi();
  const product = await api.post('/api/admin/products', {
    data: { code: CODE, name: 'Áo thun e2e', affiliateUrl: LINK, price: 289_000 },
  });
  expect(product.status(), 'create product').toBe(201);
  productIds.push(((await product.json()) as { product: { id: string } }).product.id);

  const modelImage = stripUrl(await uploadMedia(api, 'model'));
  const itemImage = stripUrl(await uploadItemImage());
  const outfit = await api.post('/api/admin/outfits', {
    data: {
      slug: SLUG,
      number: OUTFIT_NUMBER,
      title: `E2E SOP ${stamp}`,
      status: 'published',
      featured: false,
      modelImage,
      items: [
        {
          id: 'item-1',
          name: 'Áo thun e2e',
          image: itemImage,
          side: 'left',
          order: 0,
          anchor: { x: 50, y: 40 },
          affiliateUrl: LINK,
          productCode: CODE,
          price: 289_000,
        },
      ],
    },
  });
  expect(outfit.status(), 'create outfit with a number').toBe(201);
  outfitId = ((await outfit.json()) as { id: string }).id;
});

test.afterAll(async () => {
  if (outfitId) await api.delete(`/api/admin/outfits/${outfitId}`);
  const imported = await api.get(`/api/admin/products/by-code/${IMPORTED_CODE}`);
  if (imported.ok()) productIds.push(((await imported.json()) as { id: string }).id);
  for (const id of productIds) await api.delete(`/api/admin/products/${id}`);
  await api.dispose();
});

test('the short URL /<number> shows the lookbook with the card price; non-canonical forms are 404', async ({ page }) => {
  const response = await page.goto(`/${OUTFIT_NUMBER}`);
  expect(response?.status()).toBe(200);
  await expect(page.locator('[data-item-price]').first()).toHaveText('289.000đ');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', new RegExp(`/look/${SLUG}$`));

  const padded = await page.goto(`/0${OUTFIT_NUMBER}`);
  expect(padded?.status()).toBe(404);
});

test('ops milestones unlock in order', async ({ page, context }) => {
  await signInContext(context);
  await page.goto(`/admin/outfits/${outfitId}/ops`);
  const step1 = page.locator('li').filter({ hasText: 'Bước 1 · Nhập và kiểm tra sản phẩm' });
  const approval1 = page.locator('li').filter({ hasText: 'Duyệt 1 · Chốt outfit' });
  await expect(approval1.getByRole('button', { name: 'Đánh dấu xong' })).toBeDisabled();

  await step1.getByRole('button', { name: 'Đánh dấu xong' }).click();
  await expect(step1.getByRole('button', { name: 'Bỏ đánh dấu' })).toBeVisible();
  await expect(approval1.getByRole('button', { name: 'Đánh dấu xong' })).toBeEnabled();
});

test('the poster page downloads a 1080 × 1920 PNG', async ({ page, context }) => {
  await signInContext(context);
  await page.goto(`/admin/outfits/${outfitId}/poster`);
  const button = page.getByRole('button', { name: 'Tải PNG 1080 × 1920' });
  await expect(button).toBeEnabled({ timeout: 30_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
  expect(download.suggestedFilename()).toMatch(/\.png$/);
  const png = fs.readFileSync(await download.path());
  // PNG IHDR: width at byte 16, height at byte 20 (big-endian).
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1920]);
});

test('pasting the product tab previews, then applies a new catalogue row', async ({ page, context }) => {
  await signInContext(context);
  await page.goto('/admin/products/import');
  const tsv = `Mã SP\tTên\tLink affiliate\tGiá\n${IMPORTED_CODE}\tQuần e2e\t${LINK}-2\t199.000đ`;
  await page.getByLabel('Dán dữ liệu', { exact: true }).fill(tsv);
  await page.getByRole('button', { name: 'Xem trước', exact: true }).click();
  await expect(page.getByRole('cell', { name: IMPORTED_CODE })).toBeVisible();
  await expect(page.getByText('Tạo mới').first()).toBeVisible();

  await page.getByRole('button', { name: 'Áp dụng', exact: true }).click();
  await expect.poll(async () => (await api.get(`/api/admin/products/by-code/${IMPORTED_CODE}`)).status()).toBe(200);
  const product = (await (await api.get(`/api/admin/products/by-code/${IMPORTED_CODE}`)).json()) as { price?: number };
  expect(product.price).toBe(199_000);
});
