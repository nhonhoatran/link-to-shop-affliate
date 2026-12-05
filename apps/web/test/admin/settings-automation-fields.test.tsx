import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SHEET_SYNC_SETTINGS, sheetSyncSettingsInputSchema, type SyncStatusValueDto } from '@under30ss/shared';
import { SettingsForm } from '@/components/admin/settings-form';
import { SHEET_SYNC_MAX_WORDS } from '@/components/admin/settings/settings-automation-copy';
import { tabOfSettingsErrorKey } from '@/components/admin/settings/settings-tabs';
import { jsonResponse } from './admin-outfit-fixture';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/admin' }));

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const base = { siteName: 'Shop', seoTitle: 'Shop title', seoDescription: '', sheetSync: DEFAULT_SHEET_SYNC_SETTINGS };
const INTERVAL = 'Đồng bộ lại sau mỗi (phút)';
const VIRTUAL_STOCK = 'Tồn kho được coi là số ảo (sản phẩm trở lên)';
const DELAY = 'Nghỉ giữa 2 lần kiểm (mili giây)';

const typeInto = async (user: ReturnType<typeof userEvent.setup>, label: string, text: string) => {
  await user.clear(screen.getByLabelText(label));
  await user.type(screen.getByLabelText(label), text);
};

const sentSheetSync = () => JSON.parse(fetchMock.mock.calls[0]![1].body as string).sheetSync as Record<string, unknown>;

const statusValue = (value: string, count: number): SyncStatusValueDto => ({ tab: 'outfit', value, count, published: false });

describe('Settings › Tự động & cảnh báo', () => {
  it('shows each saved value with its unit and default, and saves a changed interval', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse({ ...base, sheetSync: { ...DEFAULT_SHEET_SYNC_SETTINGS, syncIntervalMinutes: 15 } }));
    render(<SettingsForm initial={base} initialTab="automation" />);

    const interval = screen.getByLabelText(INTERVAL);
    expect(interval).toHaveValue('30');
    expect(screen.getByText(/mặc định của hệ thống \(30 phút\)\. Cho phép từ 5 đến 1\.440\./)).toBeInTheDocument();
    expect(screen.getByLabelText('Ảnh tải lỗi thì thử lại sau (giờ)')).toHaveValue('6');
    expect(screen.getByLabelText('Tự động đồng bộ từ Sheet')).not.toBeChecked();

    await user.clear(interval);
    await user.type(interval, '15');
    await user.click(screen.getByLabelText('Tự động đồng bộ từ Sheet'));
    await user.selectOptions(screen.getByLabelText('Khi một dòng bị xoá khỏi Sheet'), 'keep');
    await user.click(screen.getByRole('button', { name: 'Lưu' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sentSheetSync()).toEqual({ ...DEFAULT_SHEET_SYNC_SETTINGS, syncIntervalMinutes: 15, autoSyncEnabled: true, removedRowAction: 'keep' });
    await waitFor(() => expect(screen.getByLabelText(INTERVAL)).toHaveValue('15'));
  });

  it('turns the daily report on from its panel, separately from the auto sync', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse(base));
    render(<SettingsForm initial={base} initialTab="automation" />);

    const daily = within(screen.getByRole('region', { name: 'Báo cáo hằng ngày' })).getByLabelText('Bật báo cáo & cảnh báo hằng ngày');
    expect(daily).not.toBeChecked();
    await user.click(daily);
    await user.click(screen.getByRole('button', { name: 'Lưu' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sentSheetSync()).toEqual({ ...DEFAULT_SHEET_SYNC_SETTINGS, dailyReportEnabled: true });
  });

  it('says the snapshot retention also covers the daily reports', () => {
    render(<SettingsForm initial={base} initialTab="automation" />);
    expect(screen.getByText(/cả số liệu sản phẩm lẫn báo cáo hằng ngày/)).toBeInTheDocument();
  });

  it('leaves a blank number out so the server uses its default', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse(base));
    render(<SettingsForm initial={base} initialTab="automation" />);

    await user.clear(screen.getByLabelText('Tải ảnh tối đa mỗi lượt (ảnh)'));
    await user.click(screen.getByRole('button', { name: 'Lưu' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sentSheetSync()).not.toHaveProperty('maxImageFetchesPerRun');
    await waitFor(() => expect(screen.getByLabelText('Tải ảnh tối đa mỗi lượt (ảnh)')).toHaveValue('20'));
  });

  it('reads numbers typed with dot thousands separators or spaces', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse(base));
    render(<SettingsForm initial={base} initialTab="automation" />);
    expect(screen.getByLabelText(VIRTUAL_STOCK)).toHaveValue('1.000.000');

    await typeInto(user, VIRTUAL_STOCK, '2.000.000');
    await typeInto(user, DELAY, '1.500');
    await typeInto(user, INTERVAL, ' 30 ');
    await user.click(screen.getByRole('button', { name: 'Lưu' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sentSheetSync()).toMatchObject({ virtualStockThreshold: 2_000_000, healthCheckDelayMs: 1500, syncIntervalMinutes: 30 });
  });

  it.each(['abc', '1,5'])('blocks the save and marks the field when %j is not a whole number', async (typed) => {
    const user = userEvent.setup();
    render(<SettingsForm initial={base} initialTab="automation" />);

    await typeInto(user, INTERVAL, typed);
    await user.click(screen.getByRole('button', { name: 'Lưu' }));

    await waitFor(() => expect(screen.getByLabelText(INTERVAL)).toHaveAttribute('aria-invalid', 'true'));
    expect(screen.getByText('Nhập số nguyên từ 5 đến 1.440')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('marks an out-of-range value at its field, reopens the tab and does not save', async () => {
    const user = userEvent.setup();
    render(<SettingsForm initial={base} initialTab="automation" />);

    await user.clear(screen.getByLabelText(INTERVAL));
    await user.type(screen.getByLabelText(INTERVAL), '2');
    await user.click(screen.getByRole('tab', { name: 'Chung' }));
    await user.click(screen.getByRole('button', { name: 'Lưu' }));

    const tab = await screen.findByRole('tab', { name: /Tự động & cảnh báo/ });
    await waitFor(() => expect(tab).toHaveAttribute('aria-selected', 'true'));
    expect(tab).toHaveTextContent('(có lỗi)');
    const input = screen.getByLabelText(INTERVAL);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(input).toHaveFocus());
    expect(screen.getByText('Nhập số nguyên từ 5 đến 1.440')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('previews how each Sheet status is read with the words being typed, before saving', async () => {
    const user = userEvent.setup();
    const sheetValues = [statusValue('Chưa làm HTML, chưa đăng', 4), statusValue('Đang làm', 2), { ...statusValue('ĐÃ ĐĂNG', 1), tab: 'collection' as const }];
    render(<SettingsForm initial={base} initialTab="automation" sheetStatusValues={sheetValues} />);
    const preview = () => within(screen.getByRole('list', { name: 'Giá trị đang có trong Sheet' }));
    const reading = (value: string) => preview().getByText(new RegExp(`“${value}”`)).closest('li');

    expect(screen.getByLabelText('Chữ đã đăng 1')).toHaveValue('Đã đăng');
    expect(reading('Chưa làm HTML, chưa đăng')).toHaveTextContent('→ Bản nháp');
    expect(reading('ĐÃ ĐĂNG')).toHaveTextContent('→ Đã đăng');
    expect(reading('Đang làm')).toHaveTextContent('→ Bản nháp');

    await user.click(screen.getByRole('button', { name: 'Thêm chữ đã đăng' }));
    await user.type(screen.getByLabelText('Chữ đã đăng 2'), 'dang lam');
    expect(reading('Đang làm')).toHaveTextContent('→ Đã đăng');
    expect(reading('Chưa làm HTML, chưa đăng')).toHaveTextContent('→ Bản nháp');
  });

  it('hides the preview when no sync has reported its status values', () => {
    render(<SettingsForm initial={base} initialTab="automation" />);
    expect(screen.queryByRole('list', { name: 'Giá trị đang có trong Sheet' })).not.toBeInTheDocument();
  });

  it('keeps one status word, and explains blank and duplicate words at the list', async () => {
    const user = userEvent.setup();
    render(<SettingsForm initial={base} initialTab="automation" />);
    expect(screen.getByRole('button', { name: 'Xoá chữ đã đăng 1' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Thêm chữ đã đăng' }));
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    expect(await screen.findByText('Dòng trống — nhập chữ hoặc xoá dòng')).toBeInTheDocument();
    expect(screen.getByLabelText('Chữ đã đăng 2')).toHaveAttribute('aria-invalid', 'true');

    await user.type(screen.getByLabelText('Chữ đã đăng 2'), 'đã  ĐĂNG');
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    expect(await screen.findByText(/Các dòng đang trùng nhau/)).toBeInTheDocument();
    expect(screen.getByLabelText('Chữ đã đăng 1')).toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(screen.getByLabelText('Chữ đã đăng 1')).toHaveFocus());
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not call blank rows duplicates of each other', async () => {
    const user = userEvent.setup();
    render(<SettingsForm initial={base} initialTab="automation" />);

    await user.click(screen.getByRole('button', { name: 'Thêm chữ đã đăng' }));
    await user.click(screen.getByRole('button', { name: 'Thêm chữ đã đăng' }));
    await user.click(screen.getByRole('button', { name: 'Lưu' }));

    expect(await screen.findAllByText('Dòng trống — nhập chữ hoặc xoá dòng')).toHaveLength(2);
    expect(screen.queryByText(/Các dòng đang trùng nhau/)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Chữ đã đăng 1')).not.toHaveAttribute('aria-invalid');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('stops adding words at the cap the API accepts', async () => {
    const user = userEvent.setup();
    const cap = sheetSyncSettingsInputSchema.shape.publishStatusWords;
    const words = (count: number) => Array.from({ length: count }, (_, i) => `Chữ ${i}`);
    expect(cap.safeParse(words(SHEET_SYNC_MAX_WORDS)).success).toBe(true);
    expect(cap.safeParse(words(SHEET_SYNC_MAX_WORDS + 1)).success).toBe(false);

    render(<SettingsForm initial={base} initialTab="automation" />);
    for (let i = 1; i < SHEET_SYNC_MAX_WORDS; i += 1) await user.click(screen.getByRole('button', { name: 'Thêm chữ đã đăng' }));
    expect(screen.getByRole('button', { name: 'Thêm chữ đã đăng' })).toBeDisabled();
    expect(screen.getByText(`Tối đa ${SHEET_SYNC_MAX_WORDS} dòng`)).toBeInTheDocument();
  });

  it('sends the virtual-stock words, which may be an empty list', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse(base));
    render(<SettingsForm initial={base} initialTab="automation" />);

    await user.click(screen.getByRole('button', { name: 'Xoá chữ trong ghi chú 1' }));
    await user.click(screen.getByRole('button', { name: 'Lưu' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sentSheetSync().virtualStockKeywords).toEqual([]);
  });

  it('maps sheetSync error keys to the automation tab', () => {
    expect(tabOfSettingsErrorKey('sheetSync.syncIntervalMinutes')).toBe('automation');
    expect(tabOfSettingsErrorKey('sheetSync.publishStatusWords.1')).toBe('automation');
  });
});
