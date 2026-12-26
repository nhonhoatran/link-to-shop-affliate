import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PRODUCT_IMAGE_API_PATHS, type AdminProductListItemDto, type DriveConnectionDto, type ProductDto, type ProductUsageItemDto } from '@under30ss/shared';
import AdminProductListPage from '@/app/admin/(protected)/products/page';
import AdminProductEditPage from '@/app/admin/(protected)/products/[id]/page';

const { adminGet } = vi.hoisted(() => ({ adminGet: vi.fn() }));
vi.mock('@/app/admin/_lib/admin-api', () => ({ adminGet }));
vi.mock('@/lib/web-env', () => ({ getWebEnv: () => ({ ADMIN_TIME_ZONE: 'Asia/Ho_Chi_Minh' }) }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

beforeAll(() => {
  // jsdom lacks showModal/close on <dialog>.
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
});

beforeEach(() => {
  adminGet.mockReset();
});

const searchParams = (params: Record<string, string | string[] | undefined> = {}) => Promise.resolve(params);

const product = (overrides: Partial<AdminProductListItemDto> = {}): AdminProductListItemDto => ({
  id: 'p1',
  code: 'P01',
  name: 'Áo blazer',
  affiliateUrl: 'https://shope.ee/abc',
  price: 289000,
  isFlashSale: true,
  stock: 1200,
  soldCount: 35,
  commissionValue: 10,
  commissionUnit: 'percent',
  usageCount: 3,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
  ...overrides,
});

const connection: DriveConnectionDto = {
  clientId: null,
  hasClientSecret: false,
  pendingClientId: null,
  connected: false,
  needsReconnect: false,
  folder: null,
  redirectUri: 'https://shop.example.test/callback',
};
const serveList = (list: { items: AdminProductListItemDto[]; total: number; page: number; size: number }) =>
  adminGet.mockImplementation(async (path: string) => {
    if (path === PRODUCT_IMAGE_API_PATHS.drive) return connection;
    return path === PRODUCT_IMAGE_API_PATHS.latestRun ? { run: null } : list;
  });

describe('admin product list page', () => {
  it('passes q, flashSale and page to the API and renders the rows', async () => {
    serveList({ items: [product()], total: 45, page: 2, size: 20 });
    render(await AdminProductListPage({ searchParams: searchParams({ q: ' blazer ', flashSale: 'true', page: '2' }) }));

    expect(adminGet).toHaveBeenCalledWith('/api/admin/products?page=2&q=blazer&flashSale=true');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.queryByRole('link', { name: 'Thêm sản phẩm' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Nhập từ Sheet' })).toBeNull();
    expect(screen.getByRole('search')).toBeInTheDocument();
    expect(screen.getByRole('searchbox')).toHaveValue('blazer');
    expect(screen.getByRole('combobox', { name: 'Giá flash sale' })).toHaveValue('true');

    expect(screen.getByRole('link', { name: 'P01' })).toHaveAttribute('href', '/admin/products/p1');
    const row = screen.getByRole('link', { name: 'P01' }).closest('tr')!;
    expect(within(row).getByText('289.000đ')).toBeInTheDocument();
    expect(within(row).getByText('Giá flash sale')).toBeInTheDocument();
    expect(within(row).getByText('10%')).toBeInTheDocument();
    expect(within(row).getByText('3')).toBeInTheDocument();
    const shop = within(row).getByRole('link', { name: 'Mở trang bán: Áo blazer' });
    expect(shop.className).toMatch(/titleLink/);
    expect(within(row).getByText('Giá flash sale').className).toMatch(/tagWarning/);
    expect(shop).toHaveAttribute('href', 'https://shope.ee/abc');
    expect(shop).toHaveAttribute('target', '_blank');
    expect(shop).toHaveAttribute('rel', 'noopener noreferrer');

    expect(screen.getByText('Trang 2 / 3')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sau' })).toHaveAttribute('href', '/admin/products?q=blazer&flashSale=true&page=3');
  });

  it('shows the commission without a unit as unverified and VND amounts formatted', async () => {
    serveList({
      items: [
        product({ id: 'a', code: 'A', commissionUnit: undefined, commissionValue: 8 }),
        product({ id: 'b', code: 'B', commissionUnit: 'vnd', commissionValue: 15000 }),
        product({ id: 'c', code: 'C', commissionValue: undefined, commissionUnit: undefined }),
      ],
      total: 3,
      page: 1,
      size: 20,
    });
    render(await AdminProductListPage({ searchParams: searchParams() }));
    expect(screen.getByText('8 (chưa rõ đơn vị)')).toBeInTheDocument();
    expect(screen.getByText('15.000đ')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Phân trang' })).not.toBeInTheDocument();
  });

  it('leaves missing values as empty cells', async () => {
    serveList({
      items: [product({ price: undefined, stock: undefined, soldCount: undefined, commissionValue: undefined, commissionUnit: undefined, isFlashSale: false })],
      total: 1,
      page: 1,
      size: 20,
    });
    render(await AdminProductListPage({ searchParams: searchParams() }));
    expect(screen.queryByText('—')).not.toBeInTheDocument();
  });

  it('tells apart an empty catalogue from a filter with no match', async () => {
    serveList({ items: [], total: 0, page: 1, size: 20 });
    const { unmount } = render(await AdminProductListPage({ searchParams: searchParams() }));
    expect(screen.getByText('Chưa có sản phẩm nào.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Kết nối Google Drive' })).toBeInTheDocument();
    unmount();
    render(await AdminProductListPage({ searchParams: searchParams({ q: 'zzz' }) }));
    expect(screen.getByText('Chưa có sản phẩm nào khớp.')).toBeInTheDocument();
  });
});

describe('admin product edit page', () => {
  const dto: ProductDto = { ...product(), imageUrl: 'https://cdn.shop.test/p01.jpg' };
  const usage: ProductUsageItemDto[] = [
    { outfitId: 'o1', number: 15, slug: 'o15', title: 'Đi làm', status: 'published', itemNames: ['Blazer kem'] },
  ];

  it('loads product and usage, links outfits, and offers delete with the usage count', async () => {
    adminGet.mockImplementation((path: string) => Promise.resolve(path.endsWith('/usage') ? { items: usage } : dto));
    const user = userEvent.setup();
    render(await AdminProductEditPage({ params: Promise.resolve({ id: 'p1' }) }));

    expect(adminGet).toHaveBeenCalledWith('/api/admin/products/p1');
    expect(adminGet).toHaveBeenCalledWith('/api/admin/products/p1/usage');
    expect(screen.getByRole('heading', { level: 1, name: 'Áo blazer' })).toBeInTheDocument();
    expect(screen.getByLabelText('Mã SP')).toHaveAttribute('readonly');
    expect(screen.getByRole('table', { name: 'Outfit đang dùng mã này' })).toBeInTheDocument();
    expect(screen.getByLabelText('Mã SP')).toHaveValue('P01');
    expect(screen.getByLabelText('Giá (đồng)')).toHaveValue('289000');
    expect(screen.getByLabelText('Đơn vị hoa hồng')).toHaveValue('percent');
    expect(screen.getByLabelText('Giá flash sale')).toBeChecked();
    expect(screen.getByAltText('Ảnh shop của sản phẩm')).toHaveAttribute('src', 'https://cdn.shop.test/p01.jpg');
    expect(screen.getByRole('link', { name: 'Mở ảnh' })).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByRole('link', { name: '#15 Đi làm' })).toHaveAttribute('href', '/admin/outfits/o1');

    await user.click(screen.getByRole('button', { name: 'Xoá sản phẩm' }));
    expect(screen.getByText(/Đang có 1 outfit dùng mã này/)).toBeInTheDocument();
  });
});
