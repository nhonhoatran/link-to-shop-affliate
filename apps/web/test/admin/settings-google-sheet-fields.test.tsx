import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsForm } from '@/components/admin/settings-form';
import { jsonResponse } from './admin-outfit-fixture';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/admin' }));

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const SHEET_ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcd';
const KEY = 'AIzaSyD-test-key-0123456789abcdefWXYZ';
const base = { siteName: 'Shop', seoTitle: 'Shop title', seoDescription: '' };

const sentGoogleSheet = () => JSON.parse(fetchMock.mock.calls[0]![1].body as string).googleSheet as Record<string, unknown>;

describe('Google Sheet settings', () => {
  it('sends the ID from a pasted link with the typed key, then clears the key field and shows its last characters', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse({ ...base, googleSheet: { spreadsheetId: SHEET_ID, apiKeyHint: 'WXYZ' } }));
    render(<SettingsForm initial={base} initialTab="google" />);

    await user.click(screen.getByLabelText('Link Google Sheet'));
    await user.paste(`https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit#gid=0`);
    await user.type(screen.getByLabelText('API key'), KEY);
    await user.click(screen.getByRole('button', { name: 'Lưu' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sentGoogleSheet()).toEqual({ spreadsheetId: SHEET_ID, apiKey: KEY });
    await waitFor(() => expect(screen.getByLabelText('API key')).toHaveValue(''));
    expect(screen.getByLabelText('Link Google Sheet')).toHaveValue(SHEET_ID);
    expect(screen.getByText(/Đang dùng key kết thúc bằng …WXYZ/)).toBeInTheDocument();
  });

  it('sends the folder ID from a pasted Drive link and rejects anything else', async () => {
    const user = userEvent.setup();
    const saved = { ...base, googleSheet: { spreadsheetId: SHEET_ID, apiKeyHint: null } };
    fetchMock.mockImplementation(async () => jsonResponse(saved));
    render(<SettingsForm initial={saved} initialTab="google" />);
    const folder = screen.getByLabelText('Thư mục Drive ảnh đại diện');
    await user.type(folder, 'anh');
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    expect(await screen.findByText(/Dán link thư mục Google Drive/)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    await user.clear(folder);
    await user.click(folder);
    await user.paste('https://drive.google.com/drive/u/0/folders/1iyIKfZbMxS0PeV8-w0NUBw6c6YPu2zXK?usp=sharing');
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sentGoogleSheet()).toEqual({ spreadsheetId: SHEET_ID, posterFolderId: '1iyIKfZbMxS0PeV8-w0NUBw6c6YPu2zXK' });
  });

  it('keeps a saved key unless it is removed, and can undo the removal before saving', async () => {
    const user = userEvent.setup();
    const saved = { ...base, googleSheet: { spreadsheetId: SHEET_ID, apiKeyHint: 'WXYZ' } };
    fetchMock.mockImplementation(async () => jsonResponse(saved));
    render(<SettingsForm initial={saved} initialTab="google" />);

    await user.click(screen.getByRole('button', { name: 'Xoá key đã lưu' }));
    expect(screen.getByLabelText('API key')).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Giữ lại key' }));
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sentGoogleSheet()).toEqual({ spreadsheetId: SHEET_ID });

    fetchMock.mockClear();
    await user.click(screen.getByRole('button', { name: 'Xoá key đã lưu' }));
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sentGoogleSheet()).toEqual({ spreadsheetId: SHEET_ID, apiKey: null });
  });

  it('shows only the three automatic sync tabs and ignores obsolete manual import ranges', async () => {
    const user = userEvent.setup();
    const ranges = { outfitRange: 'Outfit', collectionRange: 'BST', collectionOutfitRange: 'BST outfit' };
    const saved = { ...base, googleSheet: { ...ranges, productRange: 'SP', mappingRange: 'Món', spreadsheetId: SHEET_ID, apiKeyHint: null, collectionRange: undefined } };
    fetchMock.mockResolvedValue(jsonResponse(saved));
    render(<SettingsForm initial={saved} initialTab="google" />);

    expect(screen.getAllByLabelText(/^Tên tab /).map((input) => input.id)).toEqual([
      'settings-google-outfit-range',
      'settings-google-collection-range',
      'settings-google-collection-outfit-range',
    ]);
    expect(screen.getByLabelText('Tên tab bộ sưu tập')).toHaveAttribute('placeholder', '3. collection');
    await user.type(screen.getByLabelText('Tên tab bộ sưu tập'), 'BST');
    await user.click(screen.getByRole('button', { name: 'Lưu' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sentGoogleSheet()).toEqual({ spreadsheetId: SHEET_ID, ...ranges });
  });

  it('explains a text that is not a Sheet link without saving', async () => {
    const user = userEvent.setup();
    render(<SettingsForm initial={base} initialTab="google" />);

    await user.type(screen.getByLabelText('Link Google Sheet'), 'trang tính của tôi');
    await user.click(screen.getByRole('button', { name: 'Lưu' }));

    expect(await screen.findByText(/Dán link Google Sheet/)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
