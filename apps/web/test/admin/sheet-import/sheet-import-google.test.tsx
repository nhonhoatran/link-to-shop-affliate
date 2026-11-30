import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GoogleSheetSyncStatus, SheetImportResult } from '@under30ss/shared';
import { SheetImportForm } from '@/components/admin/sheet-import/sheet-import-form';
import { AdminToastContext } from '@/components/admin/shell/use-admin-toast';
import { jsonResponse } from '../admin-outfit-fixture';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/admin/products/import',
}));

const fetchMock = vi.fn();
const toast = { success: vi.fn(), error: vi.fn() };
beforeEach(() => {
  fetchMock.mockReset();
  toast.success.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const configured: GoogleSheetSyncStatus = { configured: true, productRange: '0. product', mappingRange: '2. outfit_product' };
const result = (overrides: Partial<SheetImportResult> = {}): SheetImportResult => ({
  applied: false,
  headerRow: 1,
  columns: [{ field: 'code', header: 'Mã SP' }],
  unknownHeaders: [],
  missingRequired: [],
  rows: [{ row: 2, key: 'P1', action: 'create', changes: ['name'], messages: [] }],
  summary: { create: 1, update: 0, unchanged: 0, skip: 0, error: 0 },
  messages: [],
  propagatedOutfits: 0,
  ...overrides,
});

const renderForm = (status: GoogleSheetSyncStatus | null) =>
  render(
    <AdminToastContext.Provider value={toast}>
      <SheetImportForm googleStatus={status} />
    </AdminToastContext.Provider>,
  );
const body = (call: number) => JSON.parse(fetchMock.mock.calls[call]![1].body);

describe('Google Sheet import actions', () => {
  it('shows a short setup hint and no button when not configured (or the status is unknown)', () => {
    for (const status of [null, { ...configured, configured: false }]) {
      const { unmount } = renderForm(status);
      expect(screen.queryByRole('button', { name: 'Lấy từ Google Sheet' })).not.toBeInTheDocument();
      expect(screen.getByText(/Chưa nối trực tiếp với Google Sheet/)).toBeInTheDocument();
      unmount();
    }
  });

  it('previews products straight from the Sheet without any pasted text, then applies from the Sheet', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(jsonResponse(result())).mockResolvedValueOnce(jsonResponse(result({ applied: true })));
    renderForm(configured);
    expect(screen.getByText(/tab "0\. product"/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Áp dụng' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Lấy từ Google Sheet' }));
    await waitFor(() => expect(screen.getByText('Kết quả xem trước')).toBeInTheDocument());
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/admin/sheet-import/google/products/preview');
    expect(body(0)).toEqual({});
    expect(screen.getByText(/đọc lại Sheet/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Áp dụng' }));
    await waitFor(() => expect(screen.getByText('Kết quả áp dụng')).toBeInTheDocument());
    expect(fetchMock.mock.calls[1]![0]).toBe('/api/admin/sheet-import/google/products/apply');
    expect(toast.success).toHaveBeenCalledWith('Đã áp dụng dữ liệu từ Sheet');
  });

  it('needs an outfit number for the mapping tab and locks apply when the number changes after the preview', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse(result()));
    renderForm(configured);
    await user.selectOptions(screen.getByLabelText('Loại dữ liệu'), 'mapping');
    expect(screen.getByText(/tab "2\. outfit_product"/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Lấy từ Google Sheet' }));
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Mã outfit'), { target: { value: '15' } });
    await user.click(screen.getByRole('button', { name: 'Lấy từ Google Sheet' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Áp dụng' })).toBeEnabled());
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/admin/sheet-import/google/mapping/preview');
    expect(body(0)).toEqual({ outfitNumber: 15 });

    fireEvent.change(screen.getByLabelText('Mã outfit'), { target: { value: '16' } });
    expect(screen.getByRole('button', { name: 'Áp dụng' })).toBeDisabled();
  });

  it('shows the API message when Google is not available (409) and keeps the pasted flow usable', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse({ error: { code: 'CONFLICT', message: 'Chưa cấu hình Google Sheet' } }, 409));
    renderForm(configured);
    await user.click(screen.getByRole('button', { name: 'Lấy từ Google Sheet' }));
    await waitFor(() => expect(screen.getByText('Chưa cấu hình Google Sheet')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Xem trước' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Lấy từ Google Sheet' })).toBeEnabled();
  });

  it('a pasted-text preview afterwards goes back to the text endpoints', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse(result()));
    renderForm(configured);
    await user.click(screen.getByRole('button', { name: 'Lấy từ Google Sheet' }));
    await waitFor(() => expect(screen.getByText('Kết quả xem trước')).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText('Dán dữ liệu'), { target: { value: 'Mã SP\tTên\nP1\tÁo' } });
    await user.click(screen.getByRole('button', { name: 'Xem trước' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(fetchMock.mock.calls[1]![0]).toBe('/api/admin/sheet-import/products/preview');
    expect(body(1)).toEqual({ text: 'Mã SP\tTên\nP1\tÁo' });
  });
});
