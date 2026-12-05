import { render, screen, within } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminAlertsPage from '@/app/admin/(protected)/alerts/page';
import AdminAlertRunPage from '@/app/admin/(protected)/alerts/runs/[id]/page';
import { ApiError } from '@/lib/api-client-error';
import type * as ServerApi from '@/lib/api-client-server';
import { alertCounts, automationStatus, dailyReport, sheetRowAlert, stockAlert, syncRun } from './alerts-fixtures';

const { adminGet, getAdminSettings } = vi.hoisted(() => ({ adminGet: vi.fn(), getAdminSettings: vi.fn() }));
vi.mock('@/app/admin/_lib/admin-api', () => ({ adminGet, getAdminSettings }));
// Side panels (status, counts) call apiGet directly; route them through the same fake API.
vi.mock('@/lib/api-client-server', async (importOriginal) => ({
  ...(await importOriginal<typeof ServerApi>()),
  forwardCookieHeader: async () => 'session=abc',
  apiGet: (path: string) => adminGet(path),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  redirect: vi.fn(),
  unstable_rethrow: vi.fn(),
}));

beforeAll(() => {
  vi.stubEnv('API_INTERNAL_URL', 'http://api.test:4000');
  vi.stubEnv('SITE_URL', 'https://shop.example.test');
  vi.stubEnv('MEDIA_PUBLIC_BASE_URL', '/media');
  vi.stubEnv('REVALIDATE_SECRET', 'test-secret-0123456789');
  vi.stubEnv('ADMIN_TIME_ZONE', 'Asia/Ho_Chi_Minh');
});

type Responses = Record<string, unknown>;
const respond = (responses: Responses) =>
  adminGet.mockImplementation(async (url: string) => {
    const path = url.split('?')[0]!;
    if (!(path in responses)) throw new Error(`unexpected ${url}`);
    const value = responses[path];
    if (value instanceof Error) throw value;
    return value;
  });

const base: Responses = {
  '/api/admin/automation/status': automationStatus(),
  '/api/admin/alerts/counts': alertCounts,
  '/api/admin/alerts': { items: [sheetRowAlert(), stockAlert()], total: 2, page: 1, size: 20 },
};

beforeEach(() => {
  adminGet.mockReset();
  getAdminSettings.mockReset().mockResolvedValue({ googleSheet: { outfitRange: '1. outfit', apiKeyHint: null } });
  respond(base);
});

const params = (value: Record<string, string>) => Promise.resolve(value);
const urlOf = (path: string) => (adminGet.mock.calls.map((call) => call[0] as string).find((url) => url.split('?')[0] === path) ?? '');
const query = (url: string) => Object.fromEntries(new URLSearchParams(url.split('?')[1]));

describe('admin alerts page', () => {
  it('opens on open alerts, forwards filters to the API and shows how to fix each one', async () => {
    render(await AdminAlertsPage({ searchParams: params({ group: 'stock', q: ' ao ', severity: 'bogus' }) }));
    expect(query(urlOf('/api/admin/alerts'))).toEqual({ group: 'stock', state: 'open', q: 'ao', page: '1' });
    expect(screen.getByRole('heading', { level: 1, name: 'Thống kê & cảnh báo' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Cảnh báo' })).toHaveAttribute('aria-current', 'page');
    const groups = screen.getByRole('navigation', { name: 'Nhóm cảnh báo' });
    expect(within(groups).getByRole('link', { name: 'Tồn kho (2)' })).toHaveAttribute('aria-current', 'page');
    expect(within(groups).getByRole('link', { name: 'Tất cả (3)' })).toHaveAttribute('href', '/admin/alerts?q=ao');
    expect(within(screen.getByRole('table')).getByText('Nghiêm trọng')).toBeInTheDocument();
    expect(screen.getByText(/Cách sửa: Mở Sheet tab “1\. outfit”, dòng 7/)).toBeInTheDocument();
    const sheetLink = screen.getByRole('link', { name: 'Mở dòng trong Sheet' });
    expect(sheetLink).toHaveAttribute('target', '_blank');
    expect(sheetLink).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByRole('link', { name: '#14 Đi biển' })).toHaveAttribute('href', '/admin/outfits/o1');
    expect(screen.getByRole('link', { name: 'Áo thun trắng' })).toHaveAttribute('href', '/admin/products/p1');
    expect(screen.getByRole('searchbox')).toHaveValue('ao');
  });

  it('says there is nothing to fix and since when, and keeps working when status is unavailable', async () => {
    const missing = new ApiError(404, { code: 'NOT_FOUND', message: 'x' });
    respond({ ...base, '/api/admin/automation/status': missing, '/api/admin/alerts': { items: [], total: 0, page: 1, size: 20 } });
    render(await AdminAlertsPage({ searchParams: params({}) }));
    expect(screen.getByText(/Không có gì cần xử lý/)).toBeInTheDocument();
    expect(screen.getByText(/Chưa đọc được trạng thái/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Chạy ngay' })).toBeEnabled();
  });

  it('warns when automation is off or the data is stale, with links to fix it', async () => {
    respond({ ...base, '/api/admin/automation/status': automationStatus({ autoSyncEnabled: false, staleSync: true }) });
    render(await AdminAlertsPage({ searchParams: params({}) }));
    expect(screen.getByRole('link', { name: 'bật trong Cài đặt' })).toHaveAttribute('href', '/admin/settings?tab=automation');
    expect(screen.getByRole('alert')).toHaveTextContent('Dữ liệu từ Sheet đã cũ');
    expect(screen.getByRole('link', { name: 'Mở Google Sheet' })).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('locks the run buttons while a run is going', async () => {
    respond({ ...base, '/api/admin/automation/status': automationStatus({ running: true, lastSync: syncRun({ status: 'running' }) }) });
    render(await AdminAlertsPage({ searchParams: params({}) }));
    expect(screen.getByRole('button', { name: 'Đang chạy…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Chạy báo cáo ngày ngay' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Chạy thử (không ghi)' })).toBeDisabled();
  });

  it('shows the daily report with day links and the agreed potential commission label', async () => {
    respond({ ...base, '/api/admin/daily-reports': dailyReport });
    render(await AdminAlertsPage({ searchParams: params({ view: 'daily', date: '2026-12-05', sort: 'code' }) }));
    expect(query(urlOf('/api/admin/daily-reports'))).toEqual({ date: '2026-12-05', sort: 'code', page: '1' });
    expect(screen.getByRole('link', { name: '‹ Ngày trước' })).toHaveAttribute('href', '/admin/alerts?view=daily&date=2026-12-04&sort=code');
    expect(screen.queryByRole('link', { name: 'Ngày sau ›' })).toBeNull();
    expect(screen.getAllByText('Hoa hồng tiềm năng (ước tính theo số bán toàn shop)')).toHaveLength(2);
    expect(screen.getByText('chưa rõ đơn vị')).toBeInTheDocument();
  });

  it('pages the daily report on the server and pins sort and page links to the shown day', async () => {
    respond({ ...base, '/api/admin/daily-reports': { ...dailyReport, total: 45, page: 2, size: 20 } });
    render(await AdminAlertsPage({ searchParams: params({ view: 'daily', page: '2' }) }));
    expect(query(urlOf('/api/admin/daily-reports'))).toEqual({ sort: 'soldDelta', page: '2' });
    expect(screen.getByRole('link', { name: 'Sau' })).toHaveAttribute('href', '/admin/alerts?view=daily&date=2026-12-05&page=3');
    expect(screen.getByRole('link', { name: 'Mã' })).toHaveAttribute('href', '/admin/alerts?view=daily&date=2026-12-05&sort=code');
  });

  it('says a page past the last one is empty and links back to page 1, not the all-clear', async () => {
    respond({ ...base, '/api/admin/alerts': { items: [], total: 3, page: 4, size: 20 } });
    render(await AdminAlertsPage({ searchParams: params({ group: 'stock', page: '4' }) }));
    expect(screen.getByText(/Trang này không có mục nào/)).toBeInTheDocument();
    expect(screen.queryByText(/Không có gì cần xử lý/)).toBeNull();
    expect(screen.getByRole('link', { name: 'Về trang 1' })).toHaveAttribute('href', '/admin/alerts?group=stock');
  });

  it('marks the button of the kind that is running', async () => {
    const running = syncRun({ kind: 'daily', status: 'running' });
    respond({ ...base, '/api/admin/automation/status': automationStatus({ running: true, lastDaily: running }) });
    render(await AdminAlertsPage({ searchParams: params({}) }));
    expect(screen.getByRole('button', { name: 'Chạy ngay' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Đang chạy…' })).toHaveAccessibleDescription(/báo cáo ngày/);
  });

  it('lists sync runs with kind filter and links each run to its detail', async () => {
    respond({ ...base, '/api/admin/automation/sync-runs': { items: [syncRun()], total: 41, page: 2, size: 20 } });
    render(await AdminAlertsPage({ searchParams: params({ view: 'runs', kind: 'sync', page: '2' }) }));
    expect(query(urlOf('/api/admin/automation/sync-runs'))).toEqual({ kind: 'sync', page: '2' });
    expect(screen.getByRole('link', { name: 'Đồng bộ Sheet' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('2 / 3 / 1')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sau' })).toHaveAttribute('href', '/admin/alerts?view=runs&kind=sync&page=3');
    const runLinks = screen.getAllByRole('link').filter((link) => link.getAttribute('href') === '/admin/alerts/runs/run1');
    expect(runLinks).toHaveLength(1);
  });
  it('clamps a hand-edited page past the API limit instead of failing', async () => {
    render(await AdminAlertsPage({ searchParams: params({ page: '999999999' }) }));
    expect(query(urlOf('/api/admin/alerts')).page).toBe('100000');
  });

  it('says no run matches when the kind filter leaves nothing', async () => {
    respond({ ...base, '/api/admin/automation/sync-runs': { items: [], total: 0, page: 1, size: 20 } });
    render(await AdminAlertsPage({ searchParams: params({ view: 'runs', kind: 'daily' }) }));
    expect(screen.getByText('Không có lượt chạy nào khớp bộ lọc')).toBeInTheDocument();
  });
});

describe('admin sync run detail page', () => {
  it('forwards tab and severity filters and links each issue to its Sheet row', async () => {
    const run = syncRun({ issues: [{ tab: 'outfit', row: 7, key: '#7', code: 'sheet-row-error', severity: 'warning', message: 'Thiếu ảnh mẫu' }] });
    respond({ ...base, '/api/admin/automation/sync-runs/run1': run });
    render(await AdminAlertRunPage({ params: params({ id: 'run1' }) as Promise<{ id: string }>, searchParams: params({ tab: 'outfit', severity: 'nope' }) }));
    expect(query(urlOf('/api/admin/automation/sync-runs/run1'))).toEqual({ tab: 'outfit' });
    expect(screen.getByText('Thiếu ảnh mẫu')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mở dòng trong Sheet' })).toHaveAttribute(
      'href',
      'https://docs.google.com/spreadsheets/d/abc/edit#gid=11&range=A7',
    );
    expect(screen.getByRole('combobox', { name: 'Tab' })).toHaveValue('outfit');
  });
});
