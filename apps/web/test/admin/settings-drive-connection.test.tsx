import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DriveConnectionDto, DriveConnectResult } from '@under30ss/shared';
import { SettingsForm } from '@/components/admin/settings-form';
import { AdminToastContext } from '@/components/admin/shell/use-admin-toast';
import { SettingsDriveConnectionPanel } from '@/components/admin/settings/settings-drive-connection-panel';
import { jsonResponse } from './admin-outfit-fixture';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/admin' }));

const fetchMock = vi.fn();
const navigate = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  navigate.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const CLIENT_ID = '123-abc.apps.googleusercontent.com';
const NEW: DriveConnectionDto = {
  clientId: null,
  hasClientSecret: false,
  pendingClientId: null,
  connected: false,
  needsReconnect: false,
  folder: null,
  redirectUri: 'https://shop.example/api/admin/product-images/drive/callback',
};
const LINKED: DriveConnectionDto = {
  ...NEW,
  clientId: CLIENT_ID,
  hasClientSecret: true,
  connected: true,
  folder: { name: 'Ảnh sản phẩm', url: 'https://drive.google.com/drive/folders/abc' },
};

const show = (initial: DriveConnectionDto, options: { result?: DriveConnectResult; dirty?: boolean } = {}) =>
  render(<SettingsDriveConnectionPanel initial={initial} result={options.result ?? null} dirty={options.dirty ?? false} navigate={navigate} />);
const body = (call = 0) => JSON.parse(fetchMock.mock.calls[call]![1].body as string);

describe('Drive connection panel', () => {
  it('shows the address to paste and goes to Google with the typed client', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse({ url: 'https://accounts.google.com/x' }));
    show(NEW);
    expect(screen.getByText(NEW.redirectUri)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Client ID'), CLIENT_ID);
    await user.type(screen.getByLabelText('Client secret'), 'GOCSPX-secret-value{Enter}');
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('https://accounts.google.com/x'));
    expect(body()).toEqual({ clientId: CLIENT_ID, clientSecret: 'GOCSPX-secret-value' });
  });

  it('marks the missing or malformed field and sends nothing', async () => {
    const user = userEvent.setup();
    show(NEW);
    await user.type(screen.getByLabelText('Client ID'), 'my-app');
    await user.click(screen.getByRole('button', { name: 'Kết nối Google Drive' }));
    expect(screen.getByLabelText('Client ID')).toHaveAccessibleDescription(/apps\.googleusercontent\.com/);
    expect(screen.getByLabelText('Client secret')).toBeInvalid();
    expect(screen.getByLabelText('Client ID')).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not leave the page while settings are unsaved', async () => {
    const user = userEvent.setup();
    show(LINKED, { dirty: true });
    await user.click(screen.getByRole('button', { name: 'Đổi thư mục' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Có thay đổi chưa lưu');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('changes the folder with the saved client, no typing needed', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse({ url: 'https://accounts.google.com/x' }));
    show(LINKED, { result: 'connected' });
    expect(screen.getByRole('link', { name: 'Ảnh sản phẩm' })).toHaveAttribute('href', LINKED.folder!.url);
    expect(screen.getByText(/Kết nối xong/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Đổi thư mục' }));
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(body()).toEqual({ clientId: CLIENT_ID });
  });

  it('explains a refused or failed sign-in', () => {
    show(NEW, { result: 'no-folder' });
    expect(screen.getByRole('alert')).toHaveTextContent('Chưa chọn thư mục');
  });

  it('keeps the other Google app ready after a failed switch', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse({ url: 'https://accounts.google.com/x' }));
    const other = '999-other.apps.googleusercontent.com';
    show({ ...LINKED, pendingClientId: other }, { result: 'api-disabled' });
    expect(screen.getByLabelText('Client ID')).toHaveValue(other);
    expect(screen.getByText('Đổi ứng dụng Google').closest('details')).toHaveAttribute('open');
    await user.click(screen.getByRole('button', { name: 'Kết nối Google Drive' }));
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(body()).toEqual({ clientId: other });
  });

  it('opens the fields and asks for the secret again when Google refused the client', async () => {
    const user = userEvent.setup();
    show(LINKED, { result: 'bad-client' });
    expect(screen.getByText('Đổi ứng dụng Google').closest('details')).toHaveAttribute('open');
    await user.click(screen.getByRole('button', { name: 'Đổi thư mục' }));
    expect(screen.getByLabelText('Client secret')).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('offers to reconnect when Google dropped the sign-in', () => {
    show({ ...LINKED, connected: false, needsReconnect: true });
    expect(screen.getByRole('alert')).toHaveTextContent('Google không còn nhận kết nối cũ');
    expect(screen.getByRole('button', { name: 'Kết nối lại' })).toBeEnabled();
  });

  it('disconnects after a confirmation and returns to the setup steps', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse({ ...LINKED, connected: false, folder: null, revoked: false }));
    show(LINKED);
    await user.click(screen.getByRole('button', { name: 'Ngắt kết nối' }));
    expect(fetchMock).not.toHaveBeenCalled();
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ngắt kết nối' }));
    expect(await screen.findByRole('button', { name: 'Kết nối Google Drive' })).toBeInTheDocument();
    expect(fetchMock.mock.calls[0]![1].method).toBe('DELETE');
    expect(screen.getByRole('alert')).toHaveTextContent('chưa báo được cho Google');
  });
});

describe('product image settings', () => {
  const base = { siteName: 'Shop', seoTitle: 'Shop title', seoDescription: '' };

  it('cleans pasted hosts and falls back to the defaults for blank fields', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse(base));
    render(<SettingsForm initial={base} initialTab="google" />);
    const hosts = screen.getByLabelText('Nguồn ảnh được phép');
    await user.clear(hosts);
    await user.type(hosts, 'https://cdn.shop.vn/a/b.jpg{Enter}*.ibyteimg.com{Enter}cdn.shop.vn');
    await user.clear(screen.getByLabelText('Tên cột chứa ảnh'));
    await user.clear(screen.getByLabelText('Chất lượng JPG'));
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(body().productImages).toEqual({ columnName: 'Hình ảnh từ link', allowedHosts: ['cdn.shop.vn', '*.ibyteimg.com'], jpegQuality: 95, concurrency: 5 });
  });

  it('says that saving the settings leaves out the Google client', async () => {
    const user = userEvent.setup();
    const toast = { success: vi.fn(), error: vi.fn() };
    fetchMock.mockImplementation(async () => jsonResponse(base));
    render(
      <AdminToastContext.Provider value={toast}>
        <SettingsForm initial={base} initialTab="google" drive={{ connection: NEW, result: null }} />
      </AdminToastContext.Provider>,
    );
    const secret = screen.getByLabelText('Client secret');
    await user.type(secret, 'GOCSPX-secret-value');
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('trừ Client ID và Client secret')));
    expect(secret).toHaveValue('GOCSPX-secret-value');
    await user.clear(secret);
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Đã lưu cài đặt'));
  });

  it('says what a host or a number must look like', async () => {
    const user = userEvent.setup();
    render(<SettingsForm initial={base} initialTab="google" />);
    const hosts = screen.getByLabelText('Nguồn ảnh được phép');
    await user.clear(hosts);
    await user.type(hosts, 'shop');
    const concurrency = screen.getByLabelText('Số ảnh xử lý cùng lúc');
    await user.clear(concurrency);
    await user.type(concurrency, '50');
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    expect(await screen.findByText(/mỗi dòng một tên/)).toBeInTheDocument();
    expect(screen.getByText('Nhập số nguyên từ 1 đến 10')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
