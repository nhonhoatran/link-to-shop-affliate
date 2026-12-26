/// <reference lib="dom" />
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { adminApi } from './support/admin-api';
import { CONTENT_SLUG_PREFIX, createNumberedOutfit } from './support/collection-fixtures';
import { openFeedMenu } from './support/feed-helpers';

// Header search → /search. The outfit created here has an accented title and a number; afterAll deletes it.
test.describe.configure({ mode: 'serial' });

const stamp = Date.now().toString(36);
const TITLE = `Áo sơ mi lụa e2e ${stamp}`;
const SLUG = `${CONTENT_SLUG_PREFIX}search-${stamp}`;
const ACCENTLESS_QUERY = `ao so mi lua ${stamp}`;
const SEARCH_LABEL = 'Tìm outfit, bộ sưu tập';

let api: APIRequestContext;
let outfitId = '';
let outfitNumber = 0;

test.beforeAll(async () => {
  api = await adminApi();
  ({ id: outfitId, number: outfitNumber } = await createNumberedOutfit(api, SLUG, TITLE));
});

test.afterAll(async () => {
  if (outfitId) {
    const deleted = await api.delete(`/api/admin/outfits/${outfitId}`);
    expect([200, 204, 404]).toContain(deleted.status());
  }
  await api.dispose();
});

const headerSearchBox = (page: Page) => page.getByRole('banner').getByRole('searchbox', { name: SEARCH_LABEL, exact: true });

async function searchFromHeader(page: Page, query: string): Promise<void> {
  await page.goto('/');
  await headerSearchBox(page).fill(query);
  await headerSearchBox(page).press('Enter');
}

test('an accent-less query from the header finds the accented outfit', async ({ page }) => {
  await searchFromHeader(page, ACCENTLESS_QUERY);
  await page.waitForURL((url) => url.pathname === '/search' && url.searchParams.get('q') === ACCENTLESS_QUERY);

  await expect(page.getByRole('searchbox')).toHaveCount(1);
  await expect(headerSearchBox(page)).toHaveValue(ACCENTLESS_QUERY);
  const card = page.getByRole('link').filter({ has: page.getByRole('heading', { level: 3, name: TITLE, exact: true }) });
  await expect(card).toHaveCount(1);
  await expect(card).toHaveAttribute('href', `/look/${SLUG}`);
});

test('typing the outfit number jumps straight to its look page', async ({ page }) => {
  await searchFromHeader(page, `#${outfitNumber}`);
  await page.waitForURL((url) => url.pathname === `/look/${SLUG}`);
  await expect(page.getByRole('heading', { level: 1, name: TITLE, exact: true })).toBeVisible();
});

test('a query with no match shows the empty state and a clear link', async ({ page }) => {
  await searchFromHeader(page, `zzqx${stamp}`);
  await page.waitForURL((url) => url.pathname === '/search');

  await expect(page.getByRole('heading', { name: 'Không tìm thấy kết quả', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Xoá tìm kiếm', exact: true })).toHaveAttribute('href', '/search');
});

test.describe('on a 360px phone', () => {
  test.use({ viewport: { width: 360, height: 780 } });

  test('the header search box fits, submits from its button and the results do not scroll sideways', async ({ page }) => {
    await page.goto('/');
    await openFeedMenu(page);
    const box = headerSearchBox(page);
    await expect(box).toBeVisible();
    const rect = await box.boundingBox();
    expect(rect?.x ?? -1, 'search box left edge').toBeGreaterThanOrEqual(0);
    expect((rect?.x ?? 0) + (rect?.width ?? Number.POSITIVE_INFINITY), 'search box right edge').toBeLessThanOrEqual(360);

    await box.fill(ACCENTLESS_QUERY);
    await page.getByRole('banner').getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
    await page.waitForURL((url) => url.pathname === '/search');
    await expect(page.getByRole('heading', { level: 3, name: TITLE, exact: true })).toBeVisible();

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, 'horizontal overflow on /search').toBeLessThanOrEqual(0);
  });
});
