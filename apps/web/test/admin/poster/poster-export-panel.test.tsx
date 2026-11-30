import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PosterExportPanel, type PosterOutfit } from '@/components/admin/poster/poster-export-panel';
import { TAINTED_CANVAS_MESSAGE } from '@/lib/poster/export-poster-png';

const mocks = vi.hoisted(() => ({
  loadPosterAssets: vi.fn(),
  loadPosterFont: vi.fn(),
  drawPoster: vi.fn(),
  downloadBlob: vi.fn(),
}));
vi.mock('@/lib/poster/load-poster-assets', () => ({
  loadPosterAssets: mocks.loadPosterAssets,
  loadPosterFont: mocks.loadPosterFont,
}));
vi.mock('@/lib/poster/draw-poster', () => ({ drawPoster: mocks.drawPoster }));
vi.mock('@/lib/poster/export-poster-png', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  downloadBlob: mocks.downloadBlob,
}));

const image = { source: {} as CanvasImageSource, width: 400, height: 400 };
const okAssets = { model: { ...image, width: 1080, height: 1920 }, images: { i1: image, i2: image }, failed: [] as string[] };

const outfit = (overrides: Partial<PosterOutfit> = {}, itemOverrides: Partial<PosterOutfit['items'][number]> = {}): PosterOutfit => ({
  slug: 'streetwear',
  number: 15,
  status: 'published',
  showArrows: false,
  modelImage: { url: '/media/model.webp', width: 1080, height: 1920 },
  items: [
    {
      id: 'i1',
      name: 'Áo thun',
      subtitle: 'Kem',
      side: 'left',
      order: 0,
      anchor: { x: 50, y: 30 },
      affiliateUrl: 'https://shop.test/a',
      price: 289000,
      image: { url: '/media/a.webp' },
      ...itemOverrides,
    },
    {
      id: 'i2',
      name: 'Quần',
      side: 'right',
      order: 0,
      anchor: { x: 50, y: 60 },
      affiliateUrl: 'https://shop.test/b',
      price: 350000,
      image: { url: '/media/b.webp' },
    },
  ],
  ...overrides,
});

const toBlob = vi.fn();
beforeEach(() => {
  Object.values(mocks).forEach((fn) => fn.mockReset());
  mocks.loadPosterAssets.mockResolvedValue(okAssets);
  mocks.loadPosterFont.mockResolvedValue({ family: 'Be Vietnam Pro, sans-serif', loaded: true });
  toBlob.mockReset().mockImplementation((callback: BlobCallback) => callback(new Blob(['png'], { type: 'image/png' })));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(toBlob);
});
afterEach(() => vi.restoreAllMocks());

const downloadButton = () => screen.getByRole('button', { name: /Tải PNG 1080 × 1920|Đang tạo PNG/ });
const ready = () => screen.findByText('Không có vấn đề nào. Có thể tải PNG.');

describe('PosterExportPanel', () => {
  it('draws a 1080 x 1920 preview from the saved data once assets are loaded', async () => {
    render(<PosterExportPanel outfit={outfit({ showArrows: true })} />);
    await ready();
    const canvas = screen.getByRole('img', { name: 'Xem trước poster 1080 × 1920' }) as HTMLCanvasElement;
    expect(canvas.width).toBe(1080);
    expect(canvas.height).toBe(1920);
    expect(mocks.drawPoster).toHaveBeenCalled();
    const input = mocks.drawPoster.mock.calls.at(-1)![1];
    expect(input.showArrows).toBe(true);
    expect(input.content.i1).toEqual({ name: 'Áo thun', subtitle: 'Kem', price: 289000 });
    expect(input.layout.cards).toHaveLength(2);
  });

  it('downloads the PNG under the outfit number', async () => {
    const user = userEvent.setup();
    render(<PosterExportPanel outfit={outfit()} />);
    await ready();
    await user.click(downloadButton());
    await waitFor(() => expect(mocks.downloadBlob).toHaveBeenCalledTimes(1));
    expect(mocks.downloadBlob.mock.calls[0]![1]).toBe('under30ss-15-1080x1920.png');
    expect(screen.getByText('Đã tải under30ss-15-1080x1920.png')).toBeInTheDocument();
  });

  it('disables the download and explains why while a visible item has no anchor', async () => {
    render(<PosterExportPanel outfit={outfit({}, { anchor: undefined })} />);
    expect(await screen.findByText(/chưa đặt điểm trên người mẫu/)).toBeInTheDocument();
    expect(screen.getByText('Chặn xuất')).toBeInTheDocument();
    expect(downloadButton()).toBeDisabled();
  });

  it('blocks the export when an image did not load', async () => {
    mocks.loadPosterAssets.mockResolvedValue({ ...okAssets, images: { i2: image }, failed: ['i1'] });
    render(<PosterExportPanel outfit={outfit()} />);
    expect(await screen.findByText('Không tải được ảnh của món "Áo thun".')).toBeInTheDocument();
    expect(downloadButton()).toBeDisabled();
  });

  it('only warns about missing price and still allows the download', async () => {
    render(<PosterExportPanel outfit={outfit({ status: 'draft' }, { price: undefined })} />);
    expect(await screen.findByText(/Chưa có giá/)).toBeInTheDocument();
    expect(screen.getAllByText('Cảnh báo')).toHaveLength(2);
    expect(downloadButton()).toBeEnabled();
  });

  it('needs the flash sale confirmation before the download is enabled', async () => {
    const user = userEvent.setup();
    render(<PosterExportPanel outfit={outfit({}, { isFlashSale: true })} />);
    await ready();
    expect(downloadButton()).toBeDisabled();
    await user.click(screen.getByLabelText('Đã báo admin về giá flash sale'));
    expect(downloadButton()).toBeEnabled();
  });

  it('ignores hidden items entirely', async () => {
    render(<PosterExportPanel outfit={outfit({}, { hidden: true, anchor: undefined, isFlashSale: true })} />);
    await ready();
    expect(screen.queryByLabelText('Đã báo admin về giá flash sale')).not.toBeInTheDocument();
    expect(mocks.loadPosterAssets.mock.calls[0]![0].items).toEqual([{ id: 'i2', imageUrl: '/media/b.webp' }]);
  });

  it('shows a clear error when the canvas is tainted', async () => {
    const user = userEvent.setup();
    toBlob.mockImplementation(() => {
      throw new DOMException('tainted', 'SecurityError');
    });
    render(<PosterExportPanel outfit={outfit()} />);
    await ready();
    await user.click(downloadButton());
    expect(await screen.findByRole('alert')).toHaveTextContent(TAINTED_CANVAS_MESSAGE);
    expect(mocks.downloadBlob).not.toHaveBeenCalled();
    expect(downloadButton()).toBeEnabled();
  });

  it('shows an error when no PNG could be encoded', async () => {
    const user = userEvent.setup();
    toBlob.mockImplementation((callback: BlobCallback) => callback(null));
    render(<PosterExportPanel outfit={outfit()} />);
    await ready();
    await user.click(downloadButton());
    expect(await screen.findByRole('alert')).toHaveTextContent('Không tạo được tệp PNG');
  });

  it('tells the person when the web font fell back', async () => {
    mocks.loadPosterFont.mockResolvedValue({ family: 'sans-serif', loaded: false });
    render(<PosterExportPanel outfit={outfit()} />);
    expect(await screen.findByText(/font dự phòng/)).toBeInTheDocument();
  });
});

describe('PosterExportPanel: states and review fixes', () => {
  it('explains a disabled download through aria-describedby', async () => {
    const user = userEvent.setup();
    render(<PosterExportPanel outfit={outfit({}, { isFlashSale: true })} />);
    await ready();
    const button = downloadButton();
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription('Tick xác nhận đã báo admin về giá flash sale trước khi xuất.');
    await user.click(screen.getByLabelText('Đã báo admin về giá flash sale'));
    expect(button).not.toHaveAttribute('aria-describedby');
  });

  it('points a blocked download at the blocking checks', async () => {
    mocks.loadPosterAssets.mockResolvedValue({ ...okAssets, images: { i2: image }, failed: ['i1'] });
    render(<PosterExportPanel outfit={outfit()} />);
    await screen.findByText('Không tải được ảnh của món "Áo thun".');
    expect(downloadButton()).toHaveAccessibleDescription('Còn lỗi chặn xuất, xem danh sách kiểm tra phía trên.');
  });

  it('keeps one loading status line mounted and empties it when ready, with no reason until checks are known', async () => {
    mocks.loadPosterAssets.mockReturnValue(new Promise(() => undefined));
    const { unmount } = render(<PosterExportPanel outfit={outfit()} />);
    expect(screen.getByText('Đang tải ảnh…')).toHaveAttribute('role', 'status');
    expect(downloadButton()).toBeDisabled();
    expect(downloadButton()).not.toHaveAccessibleDescription();
    unmount();

    mocks.loadPosterAssets.mockResolvedValue(okAssets);
    render(<PosterExportPanel outfit={outfit()} />);
    await ready();
    expect(screen.queryByText('Đang tải ảnh…')).not.toBeInTheDocument();
    expect(screen.getAllByRole('status').length).toBeGreaterThanOrEqual(2);
  });

  it('crops the model photo by the decoded size, not the stored one', async () => {
    mocks.loadPosterAssets.mockResolvedValue({ ...okAssets, model: { ...image, width: 1080, height: 1080 } });
    render(<PosterExportPanel outfit={outfit()} />);
    await waitFor(() => expect(mocks.drawPoster).toHaveBeenCalled());
    const layout = mocks.drawPoster.mock.calls.at(-1)![1].layout;
    expect(layout.modelCrop.width).toBeLessThan(1080);
    expect(layout.modelCrop.height).toBe(1080);
  });

  it('puts the download button in the right-aligned action row', async () => {
    render(<PosterExportPanel outfit={outfit()} />);
    await ready();
    expect(downloadButton().parentElement?.className).toMatch(/formActions/);
  });
});
