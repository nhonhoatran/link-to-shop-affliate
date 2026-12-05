import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveAiSettings, type PosterImportListItemDto } from '@under30ss/shared';
import AdminAiImportPage from '@/app/admin/(protected)/ai-import/page';
import { PosterImportFilters } from '@/components/admin/ai-import/poster-import-filters';
import { buildPosterImportHref, parsePosterImportQuery } from '@/components/admin/ai-import/poster-import-query';
import { PosterJobTable } from '@/components/admin/ai-import/poster-job-table';
import { PosterUploadPanel } from '@/components/admin/ai-import/poster-upload-panel';
import { AI_JOB_STATUS_LABEL } from '@/components/admin/ai/ai-copy';
import { jsonResponse } from '../admin-outfit-fixture';
import { READY_STATUS } from '../ai/ai-job-fixture';
import { COLLECTION_ID, OUTFIT_ID } from './poster-review-fixture';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
const redirect = vi.hoisted(() => vi.fn((href: string) => { throw new Error(`NEXT_REDIRECT ${href}`); }));
vi.mock('next/navigation', () => ({ useRouter: () => router, unstable_rethrow: vi.fn(), redirect }));
const api = vi.hoisted(() => ({ list: vi.fn(), switches: vi.fn(), settings: vi.fn() }));
vi.mock('@/app/admin/_lib/admin-ai-poster-api', () => ({ getAdminPosterImports: api.list }));
vi.mock('@/app/admin/_lib/admin-ai-api', () => ({ getAdminAiSwitches: api.switches }));
vi.mock('@/app/admin/_lib/admin-api', () => ({ getAdminSettings: api.settings }));
vi.mock('@/lib/web-env', () => ({ getWebEnv: () => ({ ADMIN_TIME_ZONE: 'Asia/Ho_Chi_Minh' }) }));

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  router.refresh.mockReset();
  Object.values(api).forEach((mock) => mock.mockReset());
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const row = (patch: Partial<PosterImportListItemDto>): PosterImportListItemDto => ({
  jobId: '64b7f0c2a1b2c3d4e5f60301',
  status: 'review',
  filename: 'poster-1.png',
  thumbnailPath: '/api/admin/ai/poster-imports/64b7f0c2a1b2c3d4e5f60301/thumbnail',
  itemCount: 4,
  reviewReasonCount: 2,
  warnings: [],
  error: null,
  createdAt: '2026-12-05T03:00:00.000Z',
  finishedAt: null,
  adminOutfitPath: null,
  adminCollectionPath: null,
  ...patch,
});

const png = (name: string) => new File(['x'], name, { type: 'image/png' });

describe('poster import query', () => {
  it('ignores unknown statuses and keeps the filter in page links', () => {
    expect(parsePosterImportQuery({ status: 'bogus', page: '0' })).toEqual({ status: undefined, page: 1 });
    const query = parsePosterImportQuery({ status: 'review', page: '3' });
    expect(buildPosterImportHref(query, 2)).toBe('/admin/ai-import?status=review&page=2');
    expect(buildPosterImportHref(query, 1)).toBe('/admin/ai-import?status=review');
  });

  it('renders a GET search form with the status selected and Vietnamese labels', () => {
    render(<PosterImportFilters query={{ status: 'created', page: 1 }} />);
    expect(screen.getByRole('search')).toHaveAttribute('method', 'get');
    expect(screen.getByLabelText('Trạng thái')).toHaveValue('created');
    expect(within(screen.getByLabelText('Trạng thái')).getByRole('option', { name: 'Cần duyệt' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tìm' })).toHaveAttribute('type', 'submit');
  });

  it('words the waiting and running states like the AI history page', () => {
    render(<PosterImportFilters query={{ status: undefined, page: 1 }} />);
    const options = within(screen.getByLabelText('Trạng thái'));
    expect(options.getByRole('option', { name: AI_JOB_STATUS_LABEL.pending })).toBeInTheDocument();
    expect(options.getByRole('option', { name: AI_JOB_STATUS_LABEL.running })).toBeInTheDocument();
  });
});

describe('PosterJobTable', () => {
  const items = [
    row({ status: 'review', jobId: '64b7f0c2a1b2c3d4e5f60311' }),
    row({ status: 'created', jobId: '64b7f0c2a1b2c3d4e5f60312', filename: 'poster-2.png', adminOutfitPath: `/admin/outfits/${OUTFIT_ID}`, adminCollectionPath: `/admin/collections/${COLLECTION_ID}` }),
    row({ status: 'failed', jobId: '64b7f0c2a1b2c3d4e5f60313', filename: 'poster-3.png', itemCount: null, reviewReasonCount: 0, error: 'Worker hết giờ' }),
    row({ status: 'running', jobId: '64b7f0c2a1b2c3d4e5f60314', filename: 'poster-4.png', itemCount: null, reviewReasonCount: 0, thumbnailPath: null, warnings: ['Ảnh lớn'] }),
  ];

  it('shows the status, result and the action each row needs', () => {
    render(<PosterJobTable items={items} filtered={false} timeZone="Asia/Ho_Chi_Minh" />);
    const rows = screen.getAllByRole('row');
    expect(rows).toHaveLength(5);
    expect(within(rows[1]!).getByText('Cần duyệt')).toBeInTheDocument();
    expect(within(rows[1]!).getByText('4 món · 2 điểm cần kiểm tra')).toBeInTheDocument();
    expect(within(rows[1]!).getByRole('link', { name: 'Duyệt: poster-1.png' })).toHaveAttribute('href', '/admin/ai-import/64b7f0c2a1b2c3d4e5f60311');
    expect(within(rows[1]!).getByRole('link', { name: 'poster-1.png' })).toHaveAttribute('href', '/admin/ai-import/64b7f0c2a1b2c3d4e5f60311');
    expect(within(rows[3]!).queryByRole('link', { name: 'poster-3.png' })).not.toBeInTheDocument();
    expect(within(rows[2]!).getByText('Đã tạo nháp')).toBeInTheDocument();
    expect(within(rows[2]!).getByRole('link', { name: 'Mở outfit nháp: poster-2.png' })).toHaveAttribute('href', `/admin/outfits/${OUTFIT_ID}`);
    expect(within(rows[2]!).getByRole('link', { name: 'Mở bộ sưu tập nháp: poster-2.png' })).toHaveAttribute('href', `/admin/collections/${COLLECTION_ID}`);
    expect(within(rows[3]!).getByText('Lỗi')).toBeInTheDocument();
    expect(within(rows[3]!).getByText('Worker hết giờ')).toBeInTheDocument();
    expect(within(rows[3]!).getByRole('button', { name: /^Chạy lại: / })).toBeInTheDocument();
    expect(within(rows[4]!).getByText(AI_JOB_STATUS_LABEL.running)).toBeInTheDocument();
    expect(within(rows[4]!).getByText('Ảnh đã hết hạn lưu')).toBeInTheDocument();
    expect(within(rows[4]!).getByText('Ảnh lớn')).toBeInTheDocument();
    expect(within(rows[4]!).getByRole('button', { name: /^Huỷ: / })).toBeInTheDocument();
  });

  it('uses the right empty sentence', () => {
    const { rerender } = render(<PosterJobTable items={[]} filtered={false} timeZone="Asia/Ho_Chi_Minh" />);
    expect(screen.getByText(/Chưa có poster nào/)).toBeInTheDocument();
    rerender(<PosterJobTable items={[]} filtered timeZone="Asia/Ho_Chi_Minh" />);
    expect(screen.getByText('Không có poster nào khớp bộ lọc.')).toBeInTheDocument();
  });
});

describe('PosterUploadPanel', () => {
  it('stops a pick over the batch limit in place and starts one job per accepted poster', async () => {
    const user = userEvent.setup();
    let attachments = 0;
    fetchMock.mockImplementation(async (url: string) => {
      if (url === '/api/admin/ai/attachments') {
        attachments += 1;
        return jsonResponse({ id: `64b7f0c2a1b2c3d4e5f6070${attachments}`, width: 100, height: 200 }, 201);
      }
      if (url === '/api/admin/ai/jobs') return jsonResponse({ job: { id: 'j' } }, 201);
      throw new Error(`unexpected ${url}`);
    });
    render(<PosterUploadPanel aiStatus={READY_STATUS} batchMax={2} />);
    expect(screen.getByText(/Mỗi lần chọn tối đa 2 poster/)).toBeInTheDocument();

    await user.upload(screen.getByLabelText('Chọn poster'), [png('a.png'), png('b.png'), png('c.png')]);

    expect(await screen.findByText('Chỉ nhận thêm 2 ảnh, đã bỏ qua 1 ảnh')).toBeInTheDocument();
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(2));
    expect(attachments).toBe(2);
    const jobCalls = fetchMock.mock.calls.filter((call) => call[0] === '/api/admin/ai/jobs');
    expect(jobCalls).toHaveLength(2);
    expect(JSON.parse(String((jobCalls[0]![1] as RequestInit).body))).toEqual({
      feature: 'posterImport',
      attachmentIds: ['64b7f0c2a1b2c3d4e5f60701'],
    });
  });

  it('names the file that failed and keeps uploading the others', async () => {
    const user = userEvent.setup();
    let attachments = 0;
    fetchMock.mockImplementation(async (url: string) => {
      if (url === '/api/admin/ai/attachments') {
        attachments += 1;
        if (attachments === 2) return jsonResponse({ error: { code: 'VALIDATION_ERROR', message: 'Ảnh quá lớn' } }, 400);
        return jsonResponse({ id: `64b7f0c2a1b2c3d4e5f6070${attachments}`, width: 100, height: 200 }, 201);
      }
      if (url === '/api/admin/ai/jobs') return jsonResponse({ job: { id: 'j' } }, 201);
      throw new Error(`unexpected ${url}`);
    });
    render(<PosterUploadPanel aiStatus={READY_STATUS} batchMax={5} />);
    await user.upload(screen.getByLabelText('Chọn poster'), [png('a.png'), png('b.png'), png('c.png')]);

    expect(await screen.findByText('b.png: Ảnh quá lớn')).toBeInTheDocument();
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(2));
    expect(attachments).toBe(3);
  });

  it('stops sending files once the queue is full and lists what was not sent', async () => {
    const user = userEvent.setup();
    let attachments = 0;
    let jobs = 0;
    fetchMock.mockImplementation(async (url: string) => {
      if (url === '/api/admin/ai/attachments') {
        attachments += 1;
        return jsonResponse({ id: `64b7f0c2a1b2c3d4e5f6070${attachments}`, width: 100, height: 200 }, 201);
      }
      if (url === '/api/admin/ai/jobs') {
        jobs += 1;
        if (jobs === 2) return jsonResponse({ error: { code: 'RATE_LIMITED', message: 'Hàng chờ AI đang đầy, vui lòng thử lại sau' } }, 429);
        return jsonResponse({ job: { id: 'j' } }, 201);
      }
      throw new Error(`unexpected ${url}`);
    });
    render(<PosterUploadPanel aiStatus={READY_STATUS} batchMax={5} />);
    await user.upload(screen.getByLabelText('Chọn poster'), [png('a.png'), png('b.png'), png('c.png'), png('d.png')]);

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('b.png: Hàng chờ AI đang đầy, vui lòng thử lại sau · Đã dừng tải. Chưa gửi: c.png, d.png'),
    );
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(attachments).toBe(2);
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it('explains why uploading is off instead of showing the box', () => {
    render(<PosterUploadPanel aiStatus={{ ...READY_STATUS, features: { ...READY_STATUS.features, posterImport: false } }} batchMax={10} />);
    expect(screen.getByText(/Tính năng này đang tắt/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mở Cài đặt › AI' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Chọn poster')).not.toBeInTheDocument();
  });
});

describe('AdminAiImportPage', () => {
  const list = (activeCount: number) => ({ items: [row({})], total: 1, page: 1, pageSize: 20, activeCount });

  it('reads the batch limit from the AI settings and keeps refreshing while posters are still running', async () => {
    api.list.mockResolvedValue(list(1));
    api.switches.mockResolvedValue(READY_STATUS);
    api.settings.mockResolvedValue({ ai: { limits: { posterBatchMax: 7 } } });
    vi.useFakeTimers();
    try {
      render(await AdminAiImportPage({ searchParams: Promise.resolve({ status: 'review' }) }));
      expect(api.list).toHaveBeenCalledWith({ status: 'review', page: 1 });
      expect(screen.getByText(/Mỗi lần chọn tối đa 7 poster/)).toBeInTheDocument();
      vi.advanceTimersByTime(5000);
      expect(router.refresh).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('falls back to the default batch limit when the settings cannot be read', async () => {
    api.list.mockResolvedValue(list(0));
    api.switches.mockResolvedValue(READY_STATUS);
    api.settings.mockRejectedValue(new Error('settings down'));
    render(await AdminAiImportPage({ searchParams: Promise.resolve({}) }));
    const fallback = resolveAiSettings(undefined).limits.posterBatchMax;
    expect(screen.getByText(new RegExp(`Mỗi lần chọn tối đa ${fallback} poster`))).toBeInTheDocument();
  });

  it('sends a page past the last one back to the last page', async () => {
    api.list.mockResolvedValue({ items: [], total: 41, page: 9, pageSize: 20, activeCount: 0 });
    api.switches.mockResolvedValue(READY_STATUS);
    api.settings.mockResolvedValue({});
    await expect(AdminAiImportPage({ searchParams: Promise.resolve({ status: 'review', page: '9' }) })).rejects.toThrow('NEXT_REDIRECT');
    expect(redirect).toHaveBeenCalledWith('/admin/ai-import?status=review&page=3');
  });

  it('does not poll when nothing is running', async () => {
    api.list.mockResolvedValue(list(0));
    api.switches.mockResolvedValue(null);
    api.settings.mockResolvedValue({});
    vi.useFakeTimers();
    try {
      render(await AdminAiImportPage({ searchParams: Promise.resolve({}) }));
      vi.advanceTimersByTime(15000);
      expect(router.refresh).not.toHaveBeenCalled();
      expect(screen.getByText(/Chưa đọc được trạng thái AI/)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
