import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ItemListPanel } from '@/components/admin/item-list-panel';
import { OutfitCreateForm } from '@/components/admin/outfit-create-form';
import { OutfitEditor } from '@/components/admin/outfit-editor';
import { OutfitListFilters } from '@/components/admin/outfit-list-filters';
import { buildListHref, parseOutfitListQuery } from '@/components/admin/outfit-list-query';
import { fromAdminOutfit, type EditorItem } from '@/hooks/admin/editor-state';
import { jsonResponse, makeAdminOutfit } from './admin-outfit-fixture';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/admin/outfits/outfit-1' }));

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  router.push.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const baseItem = fromAdminOutfit(makeAdminOutfit()).items[0]!;
const variant = (patch: Partial<EditorItem>, id: string): EditorItem => ({ ...baseItem, ...patch, id });

describe('ItemListPanel: row labels and poster warning', () => {
  const renderPanel = (items: EditorItem[]) =>
    render(<ItemListPanel items={items} selectedId={null} errors={{}} onSelect={vi.fn()} onMove={vi.fn()} />);

  it('labels hidden, flash sale and unpriced items; a hidden item needs no anchor', () => {
    renderPanel([
      variant({ hidden: true, anchor: undefined, price: '', side: 'left' }, 'a'),
      variant({ isFlashSale: true, price: '199000', side: 'right' }, 'b'),
    ]);
    expect(screen.getByText('Ẩn khỏi lookbook')).toBeInTheDocument();
    expect(screen.getByText('Giá flash sale')).toBeInTheDocument();
    // A hidden item never reaches the lookbook, so it gets neither the anchor nor the price tag.
    expect(screen.queryByText('Chưa có giá')).not.toBeInTheDocument();
    expect(screen.queryByText('Chưa đặt điểm')).not.toBeInTheDocument();
  });

  it('warns when one side shows more than 3 cards, ignoring hidden items', () => {
    const four = [1, 2, 3, 4].map((n) => variant({ side: 'left', order: n, price: '1000' }, `l${n}`));
    const { unmount } = renderPanel(four);
    const warning = screen.getByText('Bên trái có 4 món hiển thị; poster chỉ chứa tối đa 3');
    expect(warning).toHaveAttribute('role', 'status');
    unmount();

    renderPanel(four.map((item, index) => (index === 0 ? { ...item, hidden: true } : item)));
    expect(screen.queryByText(/món hiển thị/)).not.toBeInTheDocument();
  });
});

describe('OutfitCreateForm: outfit number', () => {
  it('has an optional number field that does not block the form by itself', async () => {
    const user = userEvent.setup();
    render(<OutfitCreateForm />);
    await user.type(screen.getByLabelText('Mã outfit'), '15');
    await user.click(screen.getByRole('button', { name: 'Tạo outfit' }));
    // The missing model image stops the request; the number itself is valid.
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Mã outfit')).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('flags a number that is not a whole number', async () => {
    const user = userEvent.setup();
    render(<OutfitCreateForm />);
    await user.type(screen.getByLabelText('Mã outfit'), 'abc');
    await user.click(screen.getByRole('button', { name: 'Tạo outfit' }));
    expect(screen.getByLabelText('Mã outfit')).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('OutfitEditor: number, short link and toolbar', () => {
  const outfit = (number?: number, status: 'draft' | 'published' = 'published') =>
    makeAdminOutfit((o) => {
      o.status = status;
      if (number) o.number = number;
    });

  it('shows the short link with a copy button for a saved number and the draft note', () => {
    render(<OutfitEditor siteUrl="https://site.test" initial={outfit(15, 'draft')} />);
    expect(screen.getByText('https://site.test/15')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sao chép link' })).toBeInTheDocument();
    expect(screen.getByText(/Link chỉ mở được khi outfit đã đăng/)).toBeInTheDocument();
  });

  it('shows no short link without a number', () => {
    render(<OutfitEditor siteUrl="https://site.test" initial={outfit()} />);
    expect(screen.queryByRole('button', { name: 'Sao chép link' })).not.toBeInTheDocument();
  });

  it('links to the operations and poster pages', () => {
    render(<OutfitEditor siteUrl="https://site.test" initial={outfit(15)} />);
    expect(screen.getByRole('link', { name: 'Vận hành' })).toHaveAttribute('href', '/admin/outfits/outfit-1/ops');
    expect(screen.getByRole('link', { name: 'Xuất PNG' })).toHaveAttribute('href', '/admin/outfits/outfit-1/poster');
  });

  it('sends number null when the stored number is cleared', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse({}));
    render(<OutfitEditor siteUrl="https://site.test" initial={outfit(15)} />);
    await user.clear(screen.getByLabelText('Mã outfit'));
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body).number).toBeNull();
  });

  it('sends the changed number and shows a taken-number error on the field', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(
      jsonResponse(
        { error: { code: 'CONFLICT', message: 'Số outfit đã được dùng', fields: { number: 'Số outfit đã được dùng' } } },
        409,
      ),
    );
    render(<OutfitEditor siteUrl="https://site.test" initial={outfit(15)} />);
    const field = screen.getByLabelText('Mã outfit');
    await user.clear(field);
    await user.type(field, '16');
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body).number).toBe(16);
    await waitFor(() => expect(field).toHaveAttribute('aria-invalid', 'true'));
  });

  it('does not send number when none was ever set', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse({}));
    render(<OutfitEditor siteUrl="https://site.test" initial={outfit()} />);
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect('number' in JSON.parse(fetchMock.mock.calls[0]![1].body)).toBe(false);
  });
});

describe('outfit list stage filter', () => {
  it('parses a valid stage and ignores an unknown one', () => {
    expect(parseOutfitListQuery({ stage: 'posted' }).stage).toBe('posted');
    expect(parseOutfitListQuery({ stage: 'nope' }).stage).toBeUndefined();
  });

  it('keeps the stage in pagination links', () => {
    expect(buildListHref({ q: '', status: undefined, stage: 'posted', page: 1 }, 2)).toBe(
      '/admin/outfits?stage=posted&page=2',
    );
  });

  it('renders a stage select with every stage and the search hint', () => {
    render(<OutfitListFilters query={{ q: '', status: undefined, stage: 'imagesApproved', page: 1 }} />);
    const select = screen.getByRole('combobox', { name: 'Tiến độ' });
    expect(select).toHaveValue('imagesApproved');
    expect(within(select).getByRole('option', { name: 'Mới' })).toBeInTheDocument();
    expect(within(select).getAllByRole('option')).toHaveLength(10);
    expect(screen.getByRole('searchbox', { name: 'Tìm theo tên, slug hoặc #số' })).toBeInTheDocument();
    expect(screen.queryByText('Tên, slug hoặc #số')).not.toBeInTheDocument();
  });
});
