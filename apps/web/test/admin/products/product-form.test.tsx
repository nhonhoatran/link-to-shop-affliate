import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProductDto } from '@under30ss/shared';
import { ProductDeleteAction } from '@/components/admin/products/product-delete-action';
import { ProductForm } from '@/components/admin/products/product-form';
import { toProductInput, emptyProductValues } from '@/components/admin/products/product-form-state';
import { AdminToastContext } from '@/components/admin/shell/use-admin-toast';
import { jsonResponse } from '../admin-outfit-fixture';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/admin/products' }));

const fetchMock = vi.fn();
const toast = { success: vi.fn(), error: vi.fn() };

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
});

beforeEach(() => {
  fetchMock.mockReset();
  toast.success.mockReset();
  Object.values(router).forEach((fn) => fn.mockReset());
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const existing: ProductDto = {
  id: 'p1',
  code: 'P01',
  name: 'Áo blazer',
  affiliateUrl: 'https://shope.ee/abc',
  price: 289000,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
};

const withToast = (node: React.ReactNode) => <AdminToastContext.Provider value={toast}>{node}</AdminToastContext.Provider>;
const sentBody = () => JSON.parse(fetchMock.mock.calls[0]![1].body);

describe('toProductInput', () => {
  it('upper-cases the code, parses numbers and leaves empty optional fields out', () => {
    const body = toProductInput({ ...emptyProductValues, code: ' p01 ', name: 'A', price: '289000', commissionValue: '7,5', commissionUnit: 'percent' });
    expect(body).toEqual({ code: 'P01', name: 'A', affiliateUrl: '', price: 289000, commissionValue: 7.5, commissionUnit: 'percent' });
  });
});

describe('ProductForm (create)', () => {
  it('uppercases the code, sends numbers and opens the edit page', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse({ product: { ...existing, id: 'new-id' }, propagatedOutfits: 0 }, 201));
    render(withToast(<ProductForm />));
    await user.type(screen.getByLabelText('Mã SP'), 'p02');
    expect(screen.getByLabelText('Mã SP')).toHaveValue('P02');
    await user.type(screen.getByLabelText('Tên sản phẩm'), 'Quần ống rộng');
    await user.type(screen.getByLabelText('Link affiliate'), 'https://shope.ee/xyz');
    await user.type(screen.getByLabelText('Giá (đồng)'), '350000');
    await user.click(screen.getByLabelText('Giá flash sale'));
    await user.type(screen.getByLabelText('Hoa hồng'), '15000');
    await user.selectOptions(screen.getByLabelText('Đơn vị hoa hồng'), 'vnd');
    await user.click(screen.getByRole('button', { name: 'Lưu' }));

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/admin/products/new-id'));
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/admin/products');
    expect(fetchMock.mock.calls[0]![1].method).toBe('POST');
    expect(sentBody()).toEqual({
      code: 'P02',
      name: 'Quần ống rộng',
      affiliateUrl: 'https://shope.ee/xyz',
      price: 350000,
      isFlashSale: true,
      commissionValue: 15000,
      commissionUnit: 'vnd',
    });
    expect(toast.success).toHaveBeenCalledWith('Đã tạo sản phẩm');
  });

  it('reports invalid input on the fields without calling the API', async () => {
    const user = userEvent.setup();
    render(withToast(<ProductForm />));
    await user.type(screen.getByLabelText('Giá (đồng)'), 'abc');
    await user.type(screen.getByLabelText('Link affiliate'), 'http://insecure.test');
    await user.click(screen.getByRole('button', { name: 'Lưu' }));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(await screen.findByText('Nhập giá là số nguyên lớn hơn 0 (đồng)')).toBeInTheDocument();
    expect(screen.getByText('Link phải là địa chỉ https:// hợp lệ')).toBeInTheDocument();
    expect(screen.getByLabelText('Mã SP')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Mã SP')).toHaveFocus();
  });

  it('shows 409 duplicate code and link errors on their own fields', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(
      jsonResponse(
        {
          error: {
            code: 'CONFLICT',
            message: 'Sản phẩm bị trùng',
            fields: { code: 'Mã SP P01 đã có', affiliateUrl: 'Link đã dùng cho mã P09' },
          },
        },
        409,
      ),
    );
    render(withToast(<ProductForm />));
    await user.type(screen.getByLabelText('Mã SP'), 'P01');
    await user.type(screen.getByLabelText('Tên sản phẩm'), 'Áo');
    await user.type(screen.getByLabelText('Link affiliate'), 'https://shope.ee/abc');
    await user.click(screen.getByRole('button', { name: 'Lưu' }));

    expect(await screen.findByText('Mã SP P01 đã có')).toBeInTheDocument();
    expect(screen.getByText('Link đã dùng cho mã P09')).toBeInTheDocument();
    expect(screen.getByLabelText('Link affiliate')).toHaveAttribute('aria-invalid', 'true');
    expect(router.replace).not.toHaveBeenCalled();
  });
});

describe('ProductForm (edit)', () => {
  it('replaces the product, tells how many outfits got the new price and refreshes', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse({ product: existing, propagatedOutfits: 4 }));
    render(withToast(<ProductForm initial={existing} />));
    await user.clear(screen.getByLabelText('Giá (đồng)'));
    await user.type(screen.getByLabelText('Giá (đồng)'), '259000');
    expect(screen.getByText('Có thay đổi chưa lưu')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Lưu' }));

    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/admin/products/p1');
    expect(fetchMock.mock.calls[0]![1].method).toBe('PUT');
    expect(sentBody().price).toBe(259000);
    expect(toast.success).toHaveBeenCalledWith('Đã lưu sản phẩm, đã cập nhật giá/link cho 4 outfit');
    expect(await screen.findByText('Đã lưu')).toBeInTheDocument();
  });

  it('sends a cleared optional field as missing so the server removes it', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse({ product: existing, propagatedOutfits: 0 }));
    render(withToast(<ProductForm initial={existing} />));
    await user.clear(screen.getByLabelText('Giá (đồng)'));
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(sentBody()).not.toHaveProperty('price');
  });
});

describe('ProductDeleteAction', () => {
  it('confirms, deletes, toasts and returns to the list', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    render(withToast(<ProductDeleteAction id="p1" name="Áo thun" usageCount={2} />));
    await user.click(screen.getByRole('button', { name: 'Xoá sản phẩm' }));
    expect(screen.getByText(/Xoá sản phẩm "Áo thun"\?/)).toBeInTheDocument();
    expect(screen.getByText(/Đang có 2 outfit dùng mã này.*giữ dữ liệu đã chép/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Xoá' }));

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/admin/products'));
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/admin/products/p1');
    expect(fetchMock.mock.calls[0]![1].method).toBe('DELETE');
    expect(toast.success).toHaveBeenCalledWith('Đã xoá sản phẩm');
  });

  it('shows the API message and stays on the page when the delete fails', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse({ error: { code: 'INTERNAL', message: 'Máy chủ gặp lỗi' } }, 500));
    render(withToast(<ProductDeleteAction id="p1" name="Áo thun" usageCount={0} />));
    await user.click(screen.getByRole('button', { name: 'Xoá sản phẩm' }));
    await user.click(screen.getByRole('button', { name: 'Xoá' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Máy chủ gặp lỗi');
    expect(router.replace).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Xoá sản phẩm' })).toBeEnabled();
  });
});

describe('ProductForm (code on edit)', () => {
  it('locks the code with a hint on the edit page and leaves it editable on create', () => {
    const { unmount } = render(withToast(<ProductForm initial={existing} />));
    expect(screen.getByLabelText('Mã SP')).toHaveAttribute('readonly');
    expect(screen.getByText('Mã SP không đổi được sau khi tạo')).toBeInTheDocument();
    unmount();
    render(withToast(<ProductForm />));
    expect(screen.getByLabelText('Mã SP')).toBeEnabled();
  });

  it('still sends the unchanged code on save', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse({ product: existing, propagatedOutfits: 0 }));
    render(withToast(<ProductForm initial={existing} />));
    await user.clear(screen.getByLabelText('Giá (đồng)'));
    await user.type(screen.getByLabelText('Giá (đồng)'), '259.000');
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(sentBody()).toMatchObject({ code: 'P01', price: 259000 });
  });
});
