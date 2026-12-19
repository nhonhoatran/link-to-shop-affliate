import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminOutfitListPage from '@/app/admin/(protected)/outfits/page';

import NewOutfit from '@/app/admin/(protected)/outfits/new/page';
import NewProduct from '@/app/admin/(protected)/products/new/page';

const { adminGet, refresh, toast } = vi.hoisted(() => ({
  adminGet: vi.fn(),
  refresh: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh }),
  redirect: (url: string) => { throw new Error(url); },
}));
vi.mock('@/components/admin/shell/use-admin-toast', () => ({ useAdminToast: () => toast }));
vi.mock('@/app/admin/_lib/admin-api', () => ({ adminGet }));

const item = {
  id: 'o1',
  slug: 'a',
  title: 'Outfit A',
  status: 'published',
  featured: false,
  modelImageUrl: '/media/a.webp',
  updatedAt: '2026-11-05T20:00:00.000Z',
};

const renderPage = async (searchParams: Record<string, string | string[] | undefined>) =>
  render(await AdminOutfitListPage({ searchParams: Promise.resolve(searchParams) }));

beforeAll(() => {
  vi.stubEnv('API_INTERNAL_URL', 'http://api.test:4000');
  vi.stubEnv('SITE_URL', 'https://shop.example.test');
  vi.stubEnv('MEDIA_PUBLIC_BASE_URL', '/media');
  vi.stubEnv('REVALIDATE_SECRET', 'test-secret-0123456789');
  vi.stubEnv('ADMIN_TIME_ZONE', 'Asia/Ho_Chi_Minh');
});

beforeEach(() => {
  vi.clearAllMocks();
  adminGet.mockReset().mockResolvedValue({ items: [item], total: 41, page: 2, size: 20 });
});

describe('admin outfit list page', () => {
  it('passes q, status and page from the URL to the API', async () => {
    await renderPage({ q: ' áo thun ', status: 'draft', page: '2' });
    expect(adminGet).toHaveBeenCalledTimes(1);
    expect(adminGet).toHaveBeenCalledWith('/api/admin/outfits?page=2&q=%C3%A1o+thun&status=draft');
  });

  it('asks for page 1 without filters when the URL has no params, and ignores bad values', async () => {
    await renderPage({});
    expect(adminGet).toHaveBeenLastCalledWith('/api/admin/outfits?page=1');
    await renderPage({ status: 'weird', page: '-3' });
    expect(adminGet).toHaveBeenLastCalledWith('/api/admin/outfits?page=1');
  });

  it('renders one h1, the rows, and shows dates in the configured admin time zone', async () => {
    await renderPage({ page: '2' });
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Outfit A' })).toHaveAttribute('href', '/admin/outfits/o1');
    // 20:00 UTC on 5 Nov is 03:00 on 6 Nov in Ho Chi Minh City.
    expect(screen.getByText(/\b6\/11\/26/)).toBeInTheDocument();
    expect(screen.getByText('Trang 2 / 3')).toBeInTheDocument();
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('redirects old manual creation links to the lists', () => {
  expect(NewOutfit).toThrow('/admin/outfits');
  expect(NewProduct).toThrow('/admin/products');
});

it('applies the Sheet sync and refreshes only when the accepted run finishes', async () => {
  vi.useFakeTimers();
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json({ runId: 'run1' }))
    .mockResolvedValueOnce(Response.json({ status: 'running' }))
    .mockResolvedValueOnce(Response.json({ status: 'ok', tabs: { outfit: { create: 2, update: 1, skip: 0 } } }));
  vi.stubGlobal('fetch', request);
  await renderPage({ page: '2' });
  expect(screen.queryByText('Tạo outfit')).toBeNull();
  const button = screen.getByRole('button', { name: 'Làm mới' });
  await act(async () => { fireEvent.click(button); });
  expect(button).toBeDisabled();
  expect(request).toHaveBeenCalledWith('/api/admin/automation/sync-runs', expect.objectContaining({
    method: 'POST', body: JSON.stringify({ apply: true }),
  }));
  expect(refresh).not.toHaveBeenCalled();
  await act(async () => { await vi.advanceTimersByTimeAsync(2500); });
  expect(request.mock.calls.slice(1).map(([url]) => url)).toEqual(Array(2).fill('/api/admin/automation/sync-runs/run1'));
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('Tạo mới 2'));
  expect(button).toBeEnabled();
});

it('reports a busy sync and allows retrying without refreshing prematurely', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({
    error: { code: 'CONFLICT', message: 'Đang đồng bộ' },
  }, { status: 409 })));
  await renderPage({});
  const button = screen.getByRole('button', { name: 'Làm mới' });
  fireEvent.click(button);
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Đang đồng bộ'));
  expect(refresh).not.toHaveBeenCalled();
  expect(button).toBeEnabled();
});
