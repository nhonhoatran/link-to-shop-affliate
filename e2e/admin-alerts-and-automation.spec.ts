import { expect, test, type Page } from '@playwright/test';
import { signInContext } from './support/admin-api';

// Read-only: never starts a sync or daily run and never saves settings, so it can run beside the other projects.
const ALERTS = '/admin/alerts';
const VIEWS = ['Cảnh báo', 'Báo cáo ngày', 'Lịch sử đồng bộ'] as const;

test.beforeEach(async ({ context }) => {
  await signInContext(context);
});

const viewNav = (page: Page) => page.getByRole('navigation', { name: 'Chế độ xem' });

test('nav entry opens the alerts page with run buttons and three views', async ({ page }) => {
  await page.goto('/admin');
  await page.getByRole('link', { name: /Thống kê & cảnh báo/ }).first().click();
  await expect(page).toHaveURL(/\/admin\/alerts/);
  await expect(page.getByRole('heading', { level: 1, name: 'Thống kê & cảnh báo' })).toBeVisible();
  for (const label of ['Chạy ngay', 'Chạy thử (không ghi)', 'Chạy báo cáo ngày ngay']) {
    await expect(page.getByRole('button', { name: label })).toBeVisible();
  }
  const nav = viewNav(page);
  for (const label of VIEWS) await expect(nav.getByRole('link', { name: label })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Cảnh báo' })).toHaveAttribute('aria-current', 'page');
});

test('views switch through plain links and render their own content', async ({ page }) => {
  await page.goto(ALERTS);
  await viewNav(page).getByRole('link', { name: 'Báo cáo ngày' }).click();
  await expect(page).toHaveURL(/view=daily/);
  await expect(viewNav(page).getByRole('link', { name: 'Báo cáo ngày' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText(/Chưa có báo cáo ngày nào|Hoa hồng tiềm năng/).first()).toBeVisible();

  await viewNav(page).getByRole('link', { name: 'Lịch sử đồng bộ' }).click();
  await expect(page).toHaveURL(/view=runs/);
  await expect(page.getByText(/Chưa có lượt chạy nào|Đồng bộ Sheet|Báo cáo ngày/).first()).toBeVisible();
});

test('search is a server-side GET filter and an unmatched term shows the filtered empty state', async ({ page }) => {
  await page.goto(ALERTS);
  const term = `e2e-no-match-${Date.now().toString(36)}`;
  await page.getByLabel('Tìm theo mã hoặc tên').fill(term);
  await page.getByRole('button', { name: 'Tìm', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`q=${term}`));
  await expect(page.getByText('Không có cảnh báo nào khớp bộ lọc')).toBeVisible();
  await expect(page.getByLabel('Tìm theo mã hoặc tên')).toHaveValue(term);
});

test('out-of-range page numbers keep the page usable', async ({ page }) => {
  for (const query of ['?page=999999999999999999999', '?view=daily&page=-4', '?view=runs&page=abc']) {
    const response = await page.goto(`${ALERTS}${query}`);
    expect(response?.status(), query).toBeLessThan(400);
    await expect(page.getByRole('heading', { level: 1, name: 'Thống kê & cảnh báo' }), query).toBeVisible();
  }
});

test('settings automation tab shows its four groups', async ({ page }) => {
  await page.goto('/admin/settings?tab=automation');
  for (const title of ['Đồng bộ tự động', 'Báo cáo hằng ngày', 'Ngưỡng cảnh báo', 'Lưu trữ']) {
    await expect(page.getByRole('region', { name: title })).toBeVisible();
  }
  await expect(page.getByRole('checkbox', { name: 'Tự động đồng bộ từ Sheet' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Bật báo cáo & cảnh báo hằng ngày' })).toBeVisible();
});

for (const width of [320, 390] as const) {
  test(`alerts views have no horizontal scroll at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    for (const view of ['alerts', 'daily', 'runs']) {
      await page.goto(`${ALERTS}?view=${view}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const { scrollWidth, innerWidth } = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(scrollWidth, `${view} at ${width}px`).toBeLessThanOrEqual(innerWidth);
    }
  });
}
