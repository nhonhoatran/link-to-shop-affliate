import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DriveConnectionDto, ProductImageRunDto } from '@under30ss/shared';
import { ProductImageDrivePanel } from '@/components/admin/products/product-image-drive-panel';
import { jsonResponse } from '../admin-outfit-fixture';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/admin' }));

const fetchMock = vi.fn();
beforeEach(() => {
  vi.useFakeTimers();
  fetchMock.mockReset();
  router.refresh.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const connection: DriveConnectionDto = {
  clientId: 'c',
  hasClientSecret: true,
  pendingClientId: null,
  connected: true,
  needsReconnect: false,
  folder: { name: 'Ảnh sản phẩm', url: 'https://drive.google.com/drive/folders/abc' },
  redirectUri: 'https://shop.example/callback',
};
const run = (overrides: Partial<ProductImageRunDto> = {}): ProductImageRunDto => ({
  id: 'r1',
  status: 'running',
  startedAt: '2026-12-26T03:00:00.000Z',
  total: 3,
  done: 1,
  counts: { uploaded: 0, exists: 1, conflict: 0, check: 0, error: 0 },
  results: [],
  ...overrides,
});
const finished = run({
  status: 'partial',
  done: 3,
  finishedAt: '2026-12-26T03:01:00.000Z',
  startedBy: 'admin@example.com',
  counts: { uploaded: 1, exists: 1, conflict: 0, check: 0, error: 1 },
  results: [
    { code: 'P03', status: 'error', message: 'Ô "Hình ảnh từ link" đang trống. Thêm link ảnh rồi chạy lại' },
    { code: 'P01', status: 'uploaded', url: 'https://drive.google.com/file/d/1/view' },
    { code: 'P02', status: 'exists', url: 'https://drive.google.com/file/d/2/view' },
  ],
});

const show = (props: Partial<Parameters<typeof ProductImageDrivePanel>[0]> = {}) =>
  render(<ProductImageDrivePanel connection={connection} initialRun={null} timeZone="Asia/Ho_Chi_Minh" {...props} />);
const tick = (ms = 2000) => act(() => vi.advanceTimersByTimeAsync(ms));

describe('ProductImageDrivePanel', () => {
  it('starts a run, follows its progress and shows what needs attention', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ runId: 'r1' }, 202))
      .mockResolvedValueOnce(jsonResponse({ run: run() }))
      .mockResolvedValueOnce(jsonResponse({ run: finished }));
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Lưu ảnh lên Drive' }));
    await tick(0);
    expect(screen.getByRole('button', { name: 'Đang lưu ảnh…' })).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Đang xử lý 1/3 ảnh');
    expect(screen.getByRole('progressbar', { name: 'Tiến độ lưu ảnh' })).toHaveAttribute('value', '1');

    await tick();
    expect(screen.getByRole('status')).toHaveTextContent('Xong. Tải lên 1 ảnh mới, 1 ảnh đã có sẵn, 1 ảnh cần xem lại.');
    expect(screen.getByRole('button', { name: 'Lưu ảnh lên Drive' })).toBeEnabled();
    const problems = screen.getByRole('table', { name: 'Ảnh cần xem lại' });
    expect(within(problems).getByText('P03')).toBeInTheDocument();
    expect(within(problems).getByText(/đang trống/)).toBeInTheDocument();
    expect(screen.getByText('Xem 2 ảnh đã ổn')).toBeInTheDocument();
    expect(screen.getByText(/10:00.*bởi admin@example\.com/)).toBeInTheDocument();
    await tick(10_000);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('picks up a run that is already going after a reload', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ run: finished }));
    show({ initialRun: run() });
    expect(screen.getByRole('button', { name: 'Đang lưu ảnh…' })).toBeDisabled();
    await tick();
    expect(screen.getByRole('status')).toHaveTextContent('Xong.');
  });

  it('survives a short network loss and says so after a long one', async () => {
    fetchMock.mockRejectedValue(new TypeError('offline'));
    show({ initialRun: run() });
    await tick(4000);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await tick(8000);
    expect(screen.getByRole('alert')).toHaveTextContent('Mất liên lạc với máy chủ');
  });

  it('shows why a run failed or could not start', async () => {
    show({ initialRun: run({ status: 'failed', done: 0, error: 'Google Drive đã đầy. Dọn bớt dung lượng rồi chạy lại' }) });
    expect(screen.getByRole('alert')).toHaveTextContent('Google Drive đã đầy');
    fetchMock.mockResolvedValue(jsonResponse({ error: { code: 'CONFLICT', message: 'Đang có lượt lưu ảnh khác' } }, 409));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu ảnh lên Drive' }));
    await tick(0);
    expect(screen.getByRole('alert')).toHaveTextContent('Đang có lượt lưu ảnh khác');
  });

  it('follows a run started in another tab instead of only refusing', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ error: { code: 'CONFLICT', message: 'Đang có lượt lưu ảnh khác' } }, 409))
      .mockResolvedValueOnce(jsonResponse({ run: run() }))
      .mockResolvedValueOnce(jsonResponse({ run: finished }));
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Lưu ảnh lên Drive' }));
    await tick(0);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Đang xử lý 1/3 ảnh');
    await tick();
    expect(screen.getByRole('status')).toHaveTextContent('Xong.');
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it('reloads the connection when a run fails, and names the folder of the last run', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ run: run({ status: 'failed', error: 'Kết nối đã hết hiệu lực', folder: { name: 'Thư mục cũ', url: 'https://drive.google.com/drive/folders/old' } }) }));
    show({ initialRun: run() });
    await tick();
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('link', { name: 'Thư mục cũ' })).toHaveAttribute('href', 'https://drive.google.com/drive/folders/old');
  });

  it.each([
    [false, 'Kết nối Google Drive'],
    [true, 'Kết nối lại Google Drive'],
  ])('leads to the settings when Drive is not connected (dropped: %s)', (needsReconnect, name) => {
    show({ connection: { ...connection, connected: false, needsReconnect } });
    expect(screen.getByRole('link', { name })).toHaveAttribute('href', '/admin/settings?tab=google#settings-drive-title');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
