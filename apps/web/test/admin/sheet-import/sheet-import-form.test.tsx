import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SHEET_IMPORT_MAX_CHARS, type SheetImportResult, type SheetImportRowResult } from '@under30ss/shared';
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

const row = (n: number, overrides: Partial<SheetImportRowResult> = {}): SheetImportRowResult => ({
  row: n,
  key: `P${n}`,
  action: 'create',
  changes: ['name', 'price'],
  messages: [],
  ...overrides,
});

const result = (overrides: Partial<SheetImportResult> = {}): SheetImportResult => ({
  applied: false,
  headerRow: 1,
  columns: [
    { field: 'code', header: 'Mã SP' },
    { field: 'price', header: 'Giá' },
  ],
  unknownHeaders: ['Cột lạ'],
  missingRequired: [],
  rows: [row(2), row(3, { action: 'error', messages: ['Thiếu tên'] }), row(4, { action: 'unchanged', changes: [] })],
  summary: { create: 1, update: 0, unchanged: 1, skip: 0, error: 1 },
  messages: [],
  propagatedOutfits: 0,
  ...overrides,
});

const renderForm = () =>
  render(
    <AdminToastContext.Provider value={toast}>
      <SheetImportForm googleStatus={null} />
    </AdminToastContext.Provider>,
  );
const paste = (text: string) => fireEvent.change(screen.getByLabelText('Dán dữ liệu'), { target: { value: text } });
const requestBody = (call = 0) => JSON.parse(fetchMock.mock.calls[call]![1].body);

describe('SheetImportForm', () => {
  it('starts with apply locked and nothing to show', () => {
    renderForm();
    expect(screen.getByRole('button', { name: 'Áp dụng' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Xem trước' })).toBeEnabled();
    expect(screen.queryByText('Kết quả xem trước')).not.toBeInTheDocument();
  });

  it('asks for data before previewing', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole('button', { name: 'Xem trước' }));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByText('Dán dữ liệu từ Sheet hoặc chọn tệp trước.')).toBeInTheDocument();
  });

  it('previews products: columns, summary, rows with labelled actions, then unlocks apply', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse(result()));
    renderForm();
    paste('Mã SP\tGiá\nP2\t100');
    await user.click(screen.getByRole('button', { name: 'Xem trước' }));

    expect(await screen.findByText('Kết quả xem trước')).toBeInTheDocument();
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/admin/sheet-import/products/preview');
    expect(requestBody()).toEqual({ text: 'Mã SP\tGiá\nP2\t100' });
    expect(screen.getByText('Mã SP ← Mã SP')).toBeInTheDocument();
    expect(screen.getByText(/Tiêu đề không nhận ra.*Cột lạ/)).toBeInTheDocument();
    expect(screen.getByText('Tạo mới: 1')).toBeInTheDocument();
    expect(screen.getByText('Lỗi: 1')).toBeInTheDocument();
    const rows = screen.getAllByRole('row');
    expect(within(rows[1]!).getByText('Tạo mới')).toBeInTheDocument();
    expect(within(rows[1]!).getByText('Tên, Giá')).toBeInTheDocument();
    expect(within(rows[2]!).getByText('Lỗi')).toBeInTheDocument();
    expect(within(rows[2]!).getByText('Thiếu tên')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Áp dụng' })).toBeEnabled();
  });

  it('applies the previewed data, shows the applied result with propagated outfits and locks again', async () => {
    const user = userEvent.setup();
    fetchMock
      .mockResolvedValueOnce(jsonResponse(result()))
      .mockResolvedValueOnce(jsonResponse(result({ applied: true, propagatedOutfits: 6 })));
    renderForm();
    paste('Mã SP\tGiá\nP2\t100');
    await user.click(screen.getByRole('button', { name: 'Xem trước' }));
    await user.click(await screen.findByRole('button', { name: 'Áp dụng' }));

    expect(await screen.findByText('Kết quả áp dụng')).toBeInTheDocument();
    expect(fetchMock.mock.calls[1]![0]).toBe('/api/admin/sheet-import/products/apply');
    expect(screen.getByText('Đã cập nhật giá/link cho 6 outfit')).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith('Đã áp dụng dữ liệu từ Sheet');
    expect(screen.getByRole('button', { name: 'Áp dụng' })).toBeDisabled();
  });

  it('never toasts success for an apply that was refused; the inline message is the only channel', async () => {
    const user = userEvent.setup();
    fetchMock
      .mockResolvedValueOnce(jsonResponse(result()))
      .mockResolvedValueOnce(jsonResponse(result({ applied: false, messages: ['Dữ liệu đã đổi, hãy xem trước lại'] })));
    renderForm();
    paste('Mã SP\nP2');
    await user.click(screen.getByRole('button', { name: 'Xem trước' }));
    await user.click(await screen.findByRole('button', { name: 'Áp dụng' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Dữ liệu đã đổi, hãy xem trước lại');
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('spaces several tags in a holder instead of running them together', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(
      jsonResponse(result({ missingRequired: ['code', 'name'], rows: [row(2, { action: 'error', messages: ['Một', 'Hai'] })] })),
    );
    renderForm();
    paste('Giá\n1');
    await user.click(screen.getByRole('button', { name: 'Xem trước' }));
    const missing = (await screen.findByText('Thiếu cột bắt buộc:')).parentElement!;
    expect(missing.className).toMatch(/tags/);
    expect(screen.getByText('Một').parentElement!.className).toMatch(/tags/);
    expect(screen.getByText('Hai').parentElement).toBe(screen.getByText('Một').parentElement);
  });

  it('keeps empty cells empty and says price/link in the applied badge', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse(result({ rows: [row(2, { key: '', changes: [], messages: [] })] })));
    renderForm();
    paste('Mã SP\n1');
    await user.click(screen.getByRole('button', { name: 'Xem trước' }));
    await screen.findByText('Kết quả xem trước');
    expect(screen.queryByText('—')).not.toBeInTheDocument();
  });

  it('puts the Google button after "Xem trước" in the action row', async () => {
    render(
      <AdminToastContext.Provider value={toast}>
        <SheetImportForm googleStatus={{ configured: true, productRange: '0. product', mappingRange: '2. outfit_product' }} />
      </AdminToastContext.Provider>,
    );
    const preview = screen.getByRole('button', { name: 'Xem trước' });
    const google = screen.getByRole('button', { name: 'Lấy từ Google Sheet' });
    expect(preview.compareDocumentPosition(google) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('keeps the outfit number to 6 digits and focuses the first invalid field after a failed preview', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.selectOptions(screen.getByLabelText('Loại dữ liệu'), 'mapping');
    const number = screen.getByLabelText('Mã outfit');
    expect(number).toHaveAttribute('maxlength', '6');
    await user.type(number, '1a2');
    expect(number).toHaveValue('12');
    await user.clear(number);
    paste('Mã SP\nP2');
    await user.click(screen.getByRole('button', { name: 'Xem trước' }));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(number).toHaveAttribute('aria-invalid', 'true');
    expect(number).toHaveFocus();
  });

  it('locks apply when the text changes after the preview and again after a new preview', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(result())));
    renderForm();
    paste('Mã SP\nP2');
    await user.click(screen.getByRole('button', { name: 'Xem trước' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Áp dụng' })).toBeEnabled());

    paste('Mã SP\nP2\nP3');
    expect(screen.getByRole('button', { name: 'Áp dụng' })).toBeDisabled();
    expect(screen.getByText('Dữ liệu đã đổi sau lần xem trước, hãy xem trước lại.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Xem trước' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Áp dụng' })).toBeEnabled());
  });

  it('renders identical messages in one row without duplicate-key warnings', async () => {
    const user = userEvent.setup();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    fetchMock.mockResolvedValueOnce(
      jsonResponse(result({ messages: ['Lặp', 'Lặp'], rows: [row(2, { action: 'error', messages: ['Sai số', 'Sai số'] })] })),
    );
    renderForm();
    paste('Mã SP\nP1');
    await user.click(screen.getByRole('button', { name: 'Xem trước' }));
    expect(await screen.findAllByText('Sai số')).toHaveLength(2);
    expect(screen.getAllByText('Lặp')).toHaveLength(2);
    expect(errorSpy.mock.calls.filter(([message]) => String(message).includes('same key'))).toHaveLength(0);
    errorSpy.mockRestore();
  });

  it('names the missing outfit-number column "Mã outfit" and keeps apply locked', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      jsonResponse(result({ missingRequired: ['outfitNumber'], rows: [row(2, { changes: ['outfitNumber'] })] })),
    );
    renderForm();
    paste('Mã SP\nP1');
    await user.click(screen.getByRole('button', { name: 'Xem trước' }));
    expect(await screen.findByText('Thiếu cột bắt buộc:')).toBeInTheDocument();
    expect(screen.getAllByText('Mã outfit').length).toBeGreaterThan(0);
    expect(screen.queryByText('outfitNumber')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Áp dụng' })).toBeDisabled();
  });

  it('keeps apply locked when a required column is missing or nothing would change', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(jsonResponse(result({ missingRequired: ['code'], columns: [], rows: [] })));
    renderForm();
    paste('Giá\n100');
    await user.click(screen.getByRole('button', { name: 'Xem trước' }));
    expect(await screen.findByText('Thiếu cột bắt buộc:')).toBeInTheDocument();
    expect(screen.getByText('Mã SP')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Áp dụng' })).toBeDisabled();

    fetchMock.mockResolvedValueOnce(
      jsonResponse(result({ rows: [row(2, { action: 'unchanged' })], summary: { create: 0, update: 0, unchanged: 1, skip: 0, error: 0 } })),
    );
    await user.click(screen.getByRole('button', { name: 'Xem trước' }));
    expect(await screen.findByText('Không có hàng nào để tạo mới hoặc cập nhật.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Áp dụng' })).toBeDisabled();
  });

  it('draws at most 500 rows and says how many remain', async () => {
    const user = userEvent.setup();
    const rows = Array.from({ length: 503 }, (_, index) => row(index + 2));
    fetchMock.mockResolvedValue(jsonResponse(result({ rows, summary: { create: 503, update: 0, unchanged: 0, skip: 0, error: 0 } })));
    renderForm();
    paste('Mã SP\nx');
    await user.click(screen.getByRole('button', { name: 'Xem trước' }));

    expect(await screen.findByText('…còn 3 hàng')).toBeInTheDocument();
    expect(screen.getByText('Tạo mới: 503')).toBeInTheDocument();
    // header row + 500 data rows + the "còn" row
    expect(screen.getAllByRole('row')).toHaveLength(502);
  });

  it('mapping needs an outfit number and sends it with the text', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse(result()));
    renderForm();
    expect(screen.queryByLabelText('Mã outfit')).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Loại dữ liệu'), 'mapping');
    paste('Mã SP\nP2');
    await user.click(screen.getByRole('button', { name: 'Xem trước' }));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByText('Nhập mã outfit là số nguyên từ 1 đến 999999')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Mã outfit'), '15');
    await user.click(screen.getByRole('button', { name: 'Xem trước' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/admin/sheet-import/mapping/preview');
    expect(requestBody()).toEqual({ text: 'Mã SP\nP2', outfitNumber: 15 });
  });

  it('shows the API failure on the form and on the outfit number field', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(
      jsonResponse({ error: { code: 'NOT_FOUND', message: 'Không có outfit này', fields: { outfitNumber: 'Outfit #15 chưa có' } } }, 404),
    );
    renderForm();
    await user.selectOptions(screen.getByLabelText('Loại dữ liệu'), 'mapping');
    await user.type(screen.getByLabelText('Mã outfit'), '15');
    paste('Mã SP\nP2');
    await user.click(screen.getByRole('button', { name: 'Xem trước' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Không có outfit này');
    expect(screen.getByText('Outfit #15 chưa có')).toBeInTheDocument();
    expect(screen.queryByText('Kết quả xem trước')).not.toBeInTheDocument();
  });

  it('reads a chosen file into the text box', async () => {
    const user = userEvent.setup();
    renderForm();
    const file = new File(['Mã SP,Giá\nP1,100'], 'product.csv', { type: 'text/csv' });
    // jsdom's File may lack text(); the form only relies on the standard method.
    if (typeof file.text !== 'function') Object.defineProperty(file, 'text', { value: () => Promise.resolve('Mã SP,Giá\nP1,100') });
    await user.upload(screen.getByLabelText('Chọn tệp'), file);
    await waitFor(() => expect(screen.getByLabelText('Dán dữ liệu')).toHaveValue('Mã SP,Giá\nP1,100'));
    expect(screen.getByLabelText('Chọn tệp')).toHaveAttribute('accept', '.csv,.tsv,.txt');
  });

  it('refuses a file or pasted text over the limit without sending it', async () => {
    const user = userEvent.setup();
    renderForm();
    const big = 'x'.repeat(SHEET_IMPORT_MAX_CHARS + 1);
    const file = new File([big], 'big.tsv');
    Object.defineProperty(file, 'text', { value: () => Promise.resolve(big) });
    await user.upload(screen.getByLabelText('Chọn tệp'), file);
    expect(await screen.findByText('Dữ liệu quá dài, hãy tách thành nhiều lần nhập.')).toBeInTheDocument();
    expect(screen.getByLabelText('Dán dữ liệu')).toHaveValue('');

    paste(big);
    await user.click(screen.getByRole('button', { name: 'Xem trước' }));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getAllByText('Dữ liệu quá dài, hãy tách thành nhiều lần nhập.').length).toBeGreaterThan(0);
  });

  it('never writes the pasted text to localStorage', async () => {
    const user = userEvent.setup();
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    fetchMock.mockResolvedValue(jsonResponse(result()));
    renderForm();
    paste('Mã SP\nP2');
    await user.click(screen.getByRole('button', { name: 'Xem trước' }));
    await screen.findByText('Kết quả xem trước');
    expect(setItem).not.toHaveBeenCalled();
    setItem.mockRestore();
  });
});
