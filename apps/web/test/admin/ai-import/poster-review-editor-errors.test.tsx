import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PosterReviewEditor } from '@/components/admin/ai-import/poster-review-editor';
import { jsonResponse } from '../admin-outfit-fixture';
import { DONE_RECEIPT, JOB_ID, makeDetail, makeReview, type makeDraft } from './poster-review-fixture';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  router.push.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});
afterEach(() => vi.unstubAllGlobals());

const DRAFT_URL = `/api/admin/ai/poster-imports/${JOB_ID}/draft`;
const APPLY_URL = `/api/admin/ai/poster-imports/${JOB_ID}/apply`;

const renderEditor = (detail = makeDetail()) => render(<PosterReviewEditor detail={detail} filename="poster-1.png" />);
const failure = (status: number, code: string, message: string, fields?: Record<string, string>) =>
  jsonResponse({ error: { code, message, ...(fields ? { fields } : {}) } }, status);
const ctrlS = (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Control>}s{/Control}');

describe('poster review editor: errors, shortcut and leaving', () => {
  it('maps a save error rooted at the request body (draft.*) onto the matching input', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(failure(400, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ', { 'draft.collection.slug': 'Slug không hợp lệ' }));
    renderEditor();
    await user.type(screen.getByLabelText('Tên outfit'), 'x');
    await user.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));

    const slug = await screen.findByLabelText('Đường dẫn bộ sưu tập (slug)');
    await waitFor(() => expect(slug).toHaveAttribute('aria-invalid', 'true'));
    expect(screen.getByText('Slug không hợp lệ')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tải lại trang' })).not.toBeInTheDocument();
  });

  it('keeps an item error on its item when the list is reordered afterwards', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(failure(400, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ', { 'draft.items.1.name': 'Tên món trùng' }));
    renderEditor();
    await user.type(screen.getByLabelText('Tên outfit'), 'x');
    await user.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
    expect(await screen.findByText('Tên món trùng')).toBeInTheDocument();

    // Moving the second item to the left column puts it first in the array.
    await user.selectOptions(screen.getByLabelText('Cột sản phẩm'), 'left');

    expect(within(screen.getByRole('button', { name: /Giày sneaker/ })).getByText('Cần sửa')).toBeInTheDocument();
    expect(within(screen.getByRole('button', { name: /Áo blazer/ })).queryByText('Cần sửa')).not.toBeInTheDocument();
    expect(screen.getByText('Tên món trùng')).toBeInTheDocument();
  });

  it('saves with Ctrl+S and only confirms when there is nothing to save', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { revision: number; draft: ReturnType<typeof makeDraft> };
      return jsonResponse({ review: makeReview({ revision: body.revision + 1, draft: body.draft }) });
    });
    renderEditor();
    await ctrlS(user);
    expect(await screen.findByText('Đã lưu')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Tên outfit'), ' 2');
    await ctrlS(user);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByText('Đã lưu')).toBeInTheDocument());
    expect(fetchMock.mock.calls[0]![0]).toBe(DRAFT_URL);

    await ctrlS(user);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps the revision warning and the reload button when Ctrl+S finds nothing to save', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(failure(409, 'CONFLICT', 'Bản nháp đã thay đổi ở nơi khác; tải lại trang trước khi tiếp tục'));
    renderEditor();
    await user.click(screen.getByRole('button', { name: 'Tạo nháp trên website' }));
    expect(await screen.findByRole('button', { name: 'Tải lại trang' })).toBeInTheDocument();
    expect(fetchMock.mock.calls[0]![0]).toBe(APPLY_URL);

    await ctrlS(user);
    expect(screen.getByRole('button', { name: 'Tải lại trang' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Bản nháp đã thay đổi ở nơi khác');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('asks before leaving with unsaved edits and navigates only after the confirm', async () => {
    const user = userEvent.setup();
    renderEditor();
    await user.type(screen.getByLabelText('Tên outfit'), 'x');
    await user.click(screen.getByRole('link', { name: 'Về danh sách poster' }));

    const dialog = screen.getByRole('dialog', { name: 'Rời trang khi chưa lưu?' });
    expect(router.push).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Ở lại' }));
    expect(router.push).not.toHaveBeenCalled();

    await user.click(screen.getByRole('link', { name: 'Về danh sách poster' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Rời trang khi chưa lưu?' })).getByRole('button', { name: 'Rời trang' }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/admin/ai-import'));
  });

  it('locks the inputs while the website draft is being created', async () => {
    const user = userEvent.setup();
    let release: () => void = () => undefined;
    fetchMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = () => resolve(jsonResponse({ review: makeReview({ locked: true }) }, 200));
        }),
    );
    renderEditor();
    await user.click(screen.getByRole('button', { name: 'Tạo nháp trên website' }));
    await waitFor(() => expect(screen.getByLabelText('Tên outfit')).toBeDisabled());
    release();
  });

  it('shows the error of a failed create after the page is reloaded', () => {
    const receipt = { ...DONE_RECEIPT, status: 'failed' as const, retryOnly: false, error: 'Website từ chối tạo outfit', outfitId: null, collectionId: null, adminOutfitPath: null, adminCollectionPath: null };
    renderEditor(makeDetail({ review: makeReview({ receipt }) }));
    expect(screen.getByText('Website từ chối tạo outfit')).toBeInTheDocument();
    expect(screen.getByLabelText('Tên outfit')).toBeEnabled();
  });

  it('does not tell the person to upload the poster again once the drafts were created', () => {
    renderEditor(makeDetail({ source: null, review: makeReview({ locked: true, receipt: DONE_RECEIPT }) }));
    expect(screen.queryByText(/Tải lại poster/)).not.toBeInTheDocument();
    expect(screen.getByText('Ảnh gốc đã được dọn sau khi tạo nháp.')).toBeInTheDocument();
  });

  it('draws the crop preview as an image shifted and scaled by the crop rectangle', () => {
    renderEditor();
    const preview = screen.getByAltText('Ảnh món sau crop');
    expect(preview.tagName).toBe('IMG');
    const style = (preview as HTMLElement).style;
    expect(parseFloat(style.width)).toBeCloseTo(333.33, 1);
    expect(parseFloat(style.left)).toBeCloseTo(-33.33, 1);
    expect(parseFloat(style.top)).toBeCloseTo(-33.33, 1);
  });

  it('follows the title with the slug until the slug is edited by hand', async () => {
    const user = userEvent.setup();
    renderEditor();
    const title = screen.getByLabelText('Tên outfit');
    await user.clear(title);
    await user.type(title, 'Áo mới');
    expect(screen.getByLabelText('Đường dẫn (slug)')).toHaveValue('ao-moi');

    await user.type(screen.getByLabelText('Đường dẫn (slug)'), '-v2');
    await user.type(title, ' nữa');
    expect(screen.getByLabelText('Đường dẫn (slug)')).toHaveValue('ao-moi-v2');
  });
});
