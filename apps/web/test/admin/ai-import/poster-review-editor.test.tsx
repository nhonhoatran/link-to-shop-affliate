import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PosterReviewEditor } from '@/components/admin/ai-import/poster-review-editor';
import { jsonResponse } from '../admin-outfit-fixture';
import { COLLECTION_ID, DONE_RECEIPT, JOB_ID, OUTFIT_ID, makeDetail, makeReview, type makeDraft } from './poster-review-fixture';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  // Wide layout: every panel is visible, as on a desktop screen.
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});
afterEach(() => vi.unstubAllGlobals());

const DRAFT_URL = `/api/admin/ai/poster-imports/${JOB_ID}/draft`;
const APPLY_URL = `/api/admin/ai/poster-imports/${JOB_ID}/apply`;

const renderEditor = (detail = makeDetail()) => render(<PosterReviewEditor detail={detail} filename="poster-1.png" />);
const bodyOf = (call: unknown[]) => JSON.parse(String((call[1] as RequestInit).body)) as { revision?: number; draft?: { title: string } };
const applied = (revision: number) => ({
  outfitId: OUTFIT_ID,
  collectionId: COLLECTION_ID,
  adminOutfitPath: DONE_RECEIPT.adminOutfitPath,
  adminCollectionPath: DONE_RECEIPT.adminCollectionPath,
  review: makeReview({ revision, locked: true, receipt: DONE_RECEIPT }),
});

describe('poster review editor', () => {
  it('shows the AI notes, the poster with its overlays and the draft fields', () => {
    renderEditor();
    expect(screen.getByText('Kiểm tra màu giày')).toBeInTheDocument();
    expect(screen.getByAltText('Poster gốc đã xoay đúng chiều')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Điểm nối Áo blazer' })).toBeInTheDocument();
    expect(screen.getByLabelText('Tên outfit')).toHaveValue('Street look');
    expect(screen.getByRole('button', { name: 'Trái 1 · Áo blazer' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Tên món')).toHaveValue('Áo blazer');
  });

  it('saves edits with the revision, then uses the new revision for the next save', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(async (url: string, init: RequestInit) => {
      if (url !== DRAFT_URL) throw new Error(`unexpected ${url}`);
      const body = JSON.parse(String(init.body)) as { revision: number; draft: ReturnType<typeof makeDraft> };
      return jsonResponse({ review: makeReview({ revision: body.revision + 1, draft: body.draft }) });
    });
    renderEditor();
    const save = screen.getByRole('button', { name: 'Lưu bản nháp' });
    expect(save).toBeEnabled();
    await user.click(save);
    expect(fetchMock).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Tên outfit'), ' 2');
    expect(screen.getByText('Có thay đổi chưa lưu')).toBeInTheDocument();
    await user.click(save);
    await waitFor(() => expect(screen.getByText('Đã lưu')).toBeInTheDocument());
    expect(bodyOf(fetchMock.mock.calls[0]!)).toMatchObject({ revision: 1, draft: { title: 'Street look 2' } });

    await user.type(screen.getByLabelText('Tên outfit'), '3');
    await user.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(bodyOf(fetchMock.mock.calls[1]!).revision).toBe(2);
  });

  it('says the draft changed elsewhere on a 409 and offers a reload', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse({ error: { code: 'CONFLICT', message: 'Bản nháp đã thay đổi ở nơi khác; tải lại trang trước khi tiếp tục' } }, 409));
    renderEditor();
    await user.type(screen.getByLabelText('Tên outfit'), 'x');
    await user.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Bản nháp đã thay đổi ở nơi khác');
    expect(screen.getByRole('button', { name: 'Tải lại trang' })).toBeInTheDocument();
  });

  it('saves the pending edit, applies once, then locks the editor and links to the new drafts', async () => {
    const user = userEvent.setup();
    let applyCalls = 0;
    fetchMock.mockImplementation(async (url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { revision: number; draft?: ReturnType<typeof makeDraft> };
      if (url === DRAFT_URL) return jsonResponse({ review: makeReview({ revision: body.revision + 1, draft: body.draft! }) });
      if (url === APPLY_URL) {
        applyCalls += 1;
        await new Promise((resolve) => setTimeout(resolve, 20));
        return jsonResponse(applied(body.revision));
      }
      throw new Error(`unexpected ${url}`);
    });
    renderEditor();
    await user.type(screen.getByLabelText('Tên outfit'), '!');
    const apply = screen.getByRole('button', { name: 'Tạo nháp trên website' });
    await user.dblClick(apply);

    const outfit = await screen.findByRole('link', { name: 'Mở outfit nháp' });
    expect(outfit).toHaveAttribute('href', `/admin/outfits/${OUTFIT_ID}`);
    expect(screen.getByRole('link', { name: 'Mở bộ sưu tập nháp' })).toHaveAttribute('href', `/admin/collections/${COLLECTION_ID}`);
    expect(applyCalls).toBe(1);
    expect(fetchMock.mock.calls.map((call) => call[0])).toEqual([DRAFT_URL, APPLY_URL]);
    expect(bodyOf(fetchMock.mock.calls[1]!)).toEqual({ revision: 2 });
    expect(screen.queryByRole('button', { name: 'Lưu bản nháp' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Tên outfit')).toBeDisabled();
  });

  it('marks and focuses the right input when the draft is not valid, without calling the API', async () => {
    const user = userEvent.setup();
    renderEditor();
    await user.click(screen.getByRole('button', { name: /Phải 1/ }));
    await user.clear(screen.getByLabelText('Tên món'));
    await user.click(screen.getByRole('button', { name: 'Trái 1 · Áo blazer' }));
    await user.click(screen.getByRole('button', { name: 'Tạo nháp trên website' }));

    expect(fetchMock).not.toHaveBeenCalled();
    const name = await screen.findByLabelText('Tên món');
    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(name).toHaveFocus();
    expect(screen.getByText('Cần tên món')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Phải 1/ })).toHaveAttribute('aria-pressed', 'true');
    expect(within(screen.getByRole('button', { name: /Phải 1/ })).getByText('Cần sửa')).toBeInTheDocument();
  });

  it('marks the collection slug input when the website reports a duplicate slug', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(
      jsonResponse({ error: { code: 'CONFLICT', message: 'Slug đã tồn tại', fields: { 'collection.slug': 'Slug bộ sưu tập đã có' } } }, 409),
    );
    renderEditor();
    await user.click(screen.getByRole('button', { name: 'Tạo nháp trên website' }));

    const slug = await screen.findByLabelText('Đường dẫn bộ sưu tập (slug)');
    await waitFor(() => expect(slug).toHaveAttribute('aria-invalid', 'true'));
    expect(slug).toHaveFocus();
    expect(screen.getByText('Slug bộ sưu tập đã có')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tạo nháp trên website' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Tải lại trang' })).not.toBeInTheDocument();
  });

  it('blocks the create when the poster image is gone and says why', () => {
    renderEditor(makeDetail({ source: null }));
    const apply = screen.getByRole('button', { name: 'Tạo nháp trên website' });
    expect(apply).toBeDisabled();
    expect(apply).toHaveAccessibleDescription(/Ảnh gốc đã hết hạn lưu/);
  });

  it('stops the create on a 410 from the API', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse({ error: { code: 'GONE', message: 'Ảnh gốc đã hết hạn lưu, tải lại poster' } }, 410));
    renderEditor();
    await user.click(screen.getByRole('button', { name: 'Tạo nháp trên website' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Ảnh gốc đã hết hạn lưu, tải lại poster');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Tạo nháp trên website' })).toBeDisabled());
  });

  it('keeps a half-finished create locked but lets it be finished with the same revision', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse(applied(3)));
    const receipt = { ...DONE_RECEIPT, status: 'processing' as const, retryOnly: true, outfitId: null, collectionId: null, adminOutfitPath: null, adminCollectionPath: null };
    renderEditor(makeDetail({ review: makeReview({ revision: 3, locked: true, receipt }) }));

    expect(screen.queryByRole('button', { name: 'Lưu bản nháp' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Tên outfit')).toBeDisabled();
    expect(screen.getByText(/Lần tạo nháp trước chưa xong/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tạo lại để hoàn tất' }));

    expect(await screen.findByRole('link', { name: 'Mở outfit nháp' })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]![0]).toBe(APPLY_URL);
    expect(bodyOf(fetchMock.mock.calls[0]!)).toEqual({ revision: 3 });
  });
});
