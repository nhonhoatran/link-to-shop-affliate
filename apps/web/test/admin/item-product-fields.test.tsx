import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ItemEditForm } from '@/components/admin/item-edit-form';
import { fromAdminOutfit, type EditorItem, type ItemPatch } from '@/hooks/admin/editor-state';
import { jsonResponse, makeAdminOutfit } from './admin-outfit-fixture';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/admin' }));

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const product = {
  id: 'p1',
  code: 'P23',
  name: 'Áo blazer kem',
  affiliateUrl: 'https://shop.example.test/p23',
  imageUrl: 'https://cdn.example.test/p23.jpg',
  price: 289000,
  isFlashSale: true,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
};

let latest: EditorItem;
function Harness({ start }: { start: EditorItem }) {
  const [item, setItem] = useState(start);
  latest = item;
  return (
    <ItemEditForm
      item={item}
      errors={{}}
      onChange={(patch: ItemPatch) => setItem((current) => ({ ...current, ...patch }))}
      onDelete={vi.fn()}
    />
  );
}
const startItem = (patch: Partial<EditorItem> = {}): EditorItem => ({
  ...fromAdminOutfit(makeAdminOutfit()).items[0]!,
  ...patch,
});

describe('ItemEditForm: product fields', () => {
  it('upper-cases the product code as typed', async () => {
    const user = userEvent.setup();
    render(<Harness start={startItem({ productCode: '' })} />);
    await user.type(screen.getByLabelText('Mã SP'), 'p2');
    expect(latest.productCode).toBe('P2');
  });

  it('asks for a code before calling the catalogue', async () => {
    const user = userEvent.setup();
    render(<Harness start={startItem({ productCode: '' })} />);
    await user.click(screen.getByRole('button', { name: 'Điền từ danh mục' }));
    expect(screen.getByText('Nhập mã SP trước khi điền từ danh mục')).toBeInTheDocument();
    expect(screen.getByLabelText('Mã SP')).toHaveAttribute('aria-invalid', 'true');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('fills link, price, flash sale and a default name from the catalogue, then offers the shop image', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(jsonResponse(product));
    render(<Harness start={startItem({ productCode: 'p23', name: 'Món 3', price: '', isFlashSale: false })} />);
    await user.click(screen.getByRole('button', { name: 'Điền từ danh mục' }));

    await waitFor(() => expect(latest.price).toBe('289000'));
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/admin/products/by-code/P23');
    expect(latest).toMatchObject({
      productCode: 'P23',
      affiliateUrl: product.affiliateUrl,
      isFlashSale: true,
      name: product.name,
    });
    expect(await screen.findByRole('button', { name: 'Dùng ảnh shop' })).toBeInTheDocument();
  });

  it('clears the item price when the catalogue has none, mirrors the flash flag and keeps the link when the catalogue has none', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(jsonResponse({ ...product, price: undefined, isFlashSale: undefined, affiliateUrl: '' }));
    render(<Harness start={startItem({ productCode: 'P23', price: '199000', isFlashSale: true, affiliateUrl: 'https://own.example.test/x' })} />);
    await user.click(screen.getByRole('button', { name: 'Điền từ danh mục' }));
    await waitFor(() => expect(latest.price).toBe(''));
    expect(latest.isFlashSale).toBe(false);
    expect(latest.affiliateUrl).toBe('https://own.example.test/x');
  });

  it('puts the two fill buttons in one spaced group', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(jsonResponse(product));
    render(<Harness start={startItem({ productCode: 'P23' })} />);
    await user.click(screen.getByRole('button', { name: 'Điền từ danh mục' }));
    const shopImage = await screen.findByRole('button', { name: 'Dùng ảnh shop' });
    expect(shopImage.parentElement).toBe(screen.getByRole('button', { name: 'Điền từ danh mục' }).parentElement);
    expect(screen.getByText(/Ví dụ: P23/)).toBeInTheDocument();
  });

  it('keeps a name the operator typed', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(jsonResponse(product));
    render(<Harness start={startItem({ productCode: 'P23', name: 'Blazer của tôi' })} />);
    await user.click(screen.getByRole('button', { name: 'Điền từ danh mục' }));
    await waitFor(() => expect(latest.price).toBe('289000'));
    expect(latest.name).toBe('Blazer của tôi');
  });

  it('says so when the code is not in the catalogue', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: { code: 'NOT_FOUND', message: 'Not found' } }, 404));
    render(<Harness start={startItem({ productCode: 'ZZ9' })} />);
    await user.click(screen.getByRole('button', { name: 'Điền từ danh mục' }));
    expect(await screen.findByText('Chưa có mã này trong danh mục')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Dùng ảnh shop' })).not.toBeInTheDocument();
  });

  it('shows a network failure instead of throwing', async () => {
    const user = userEvent.setup();
    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    render(<Harness start={startItem({ productCode: 'P23' })} />);
    await user.click(screen.getByRole('button', { name: 'Điền từ danh mục' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('replaces the item image with the shop image and shows a busy label meanwhile', async () => {
    const user = userEvent.setup();
    const stored = { key: 'item-new.webp', width: 600, height: 800, url: 'https://media.example.test/item-new.webp' };
    let finish: (response: Response) => void = () => undefined;
    fetchMock.mockResolvedValueOnce(jsonResponse(product));
    render(<Harness start={startItem({ productCode: 'P23' })} />);
    await user.click(screen.getByRole('button', { name: 'Điền từ danh mục' }));
    fetchMock.mockReturnValueOnce(new Promise<Response>((resolve) => (finish = resolve)));
    await user.click(await screen.findByRole('button', { name: 'Dùng ảnh shop' }));

    expect(screen.getByRole('button', { name: 'Đang tải ảnh…' })).toBeDisabled();
    const [path, init] = fetchMock.mock.calls[1]!;
    expect(path).toBe('/api/admin/media/from-url');
    expect(JSON.parse(init.body)).toEqual({ url: product.imageUrl, kind: 'item' });

    finish(jsonResponse(stored, 201));
    await waitFor(() => expect(latest.image.key).toBe(stored.key));
    expect(screen.getByRole('button', { name: 'Dùng ảnh shop' })).toBeEnabled();
  });

  it('reports a failed shop image download on the form', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(jsonResponse(product));
    render(<Harness start={startItem({ productCode: 'P23' })} />);
    await user.click(screen.getByRole('button', { name: 'Điền từ danh mục' }));
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: { code: 'BAD_REQUEST', message: 'Không tải được ảnh từ link này' } }, 400));
    await user.click(await screen.findByRole('button', { name: 'Dùng ảnh shop' }));
    expect(await screen.findByText('Không tải được ảnh từ link này')).toBeInTheDocument();
  });

  it('edits variant, price, flags and prompt hint', async () => {
    const user = userEvent.setup();
    render(<Harness start={startItem({ price: '', variant: '', promptHint: '' })} />);
    await user.type(screen.getByLabelText('Biến thể'), 'Kem');
    await user.type(screen.getByLabelText('Giá (đồng)'), '99000');
    await user.click(screen.getByLabelText('Giá flash sale'));
    await user.click(screen.getByLabelText('Ẩn khỏi lookbook (giữ trong mapping)'));
    await user.type(screen.getByLabelText('Mô tả cho prompt (tiếng Anh)'), 'cream blazer');
    expect(latest).toMatchObject({
      variant: 'Kem',
      price: '99000',
      isFlashSale: true,
      hidden: true,
      promptHint: 'cream blazer',
    });
  });
});
