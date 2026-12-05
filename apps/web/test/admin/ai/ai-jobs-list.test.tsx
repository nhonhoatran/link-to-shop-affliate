import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildAiJobsHref, parseAiJobsQuery } from '@/components/admin/ai/ai-jobs-query';
import { AiJobRowActions } from '@/components/admin/ai/ai-job-row-actions';
import { AiJobsFilters } from '@/components/admin/ai/ai-jobs-filters';
import { AiJobsTable } from '@/components/admin/ai/ai-jobs-table';
import AdminAiJobsPage from '@/app/admin/(protected)/ai-jobs/page';
import { jsonResponse } from '../admin-outfit-fixture';
import { makeJob, OUTFIT_ID } from './ai-job-fixture';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));
const { getJobs } = vi.hoisted(() => ({ getJobs: vi.fn() }));
vi.mock('@/app/admin/_lib/admin-ai-api', () => ({ getAdminAiJobs: getJobs }));
vi.mock('@/lib/web-env', () => ({ getWebEnv: () => ({ ADMIN_TIME_ZONE: 'Asia/Ho_Chi_Minh' }) }));

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  router.refresh.mockReset();
  getJobs.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const dialogButton = async (name: string) => within(await screen.findByRole('dialog')).findByRole('button', { name });

describe('AI jobs query', () => {
  it('ignores unknown values and builds hrefs that keep the filters', () => {
    expect(parseAiJobsQuery({ feature: 'bogus', status: ['failed'], page: '0' })).toEqual({ feature: undefined, status: 'failed', page: 1 });
    const query = parseAiJobsQuery({ feature: 'content', status: 'done', page: '3' });
    expect(buildAiJobsHref(query, 2)).toBe('/admin/ai-jobs?feature=content&status=done&page=2');
    expect(buildAiJobsHref(query, 1)).toBe('/admin/ai-jobs?feature=content&status=done');
    expect(buildAiJobsHref({ feature: undefined, status: undefined, page: 1 }, 1)).toBe('/admin/ai-jobs');
  });
});

describe('AiJobsFilters', () => {
  it('is a GET search form with the current filters selected', () => {
    render(<AiJobsFilters query={{ feature: 'imageCheck', status: 'failed', page: 1 }} />);
    expect(screen.getByRole('search')).toHaveAttribute('method', 'get');
    expect(screen.getByLabelText('Tính năng')).toHaveValue('imageCheck');
    expect(screen.getByLabelText('Trạng thái')).toHaveValue('failed');
    expect(within(screen.getByLabelText('Tính năng')).getByRole('option', { name: 'Kiểm tra kết nối' })).toBeInTheDocument();
  });
});

describe('AiJobsTable', () => {
  const items = [
    makeJob({ id: '64b7f0c2a1b2c3d4e5f60011', status: 'done', durationMs: 12_400, queuePosition: null }),
    makeJob({ id: '64b7f0c2a1b2c3d4e5f60012', status: 'failed', queuePosition: null, error: 'x'.repeat(300), outfitId: null, outfitTitle: null, feature: 'posterImport', attachmentCount: 3 }),
    makeJob({ id: '64b7f0c2a1b2c3d4e5f60013', status: 'done', queuePosition: null, outfitTitle: null }),
  ];

  it('renders rows with feature names, the outfit title as a link, duration and a shortened error', () => {
    render(<AiJobsTable items={items} filtered={false} timeZone="Asia/Ho_Chi_Minh" />);
    const rows = screen.getAllByRole('row');
    expect(rows).toHaveLength(4);
    expect(within(rows[1]!).getByText('Viết nội dung outfit')).toBeInTheDocument();
    expect(within(rows[1]!).getByRole('link', { name: 'Áo khoác đi làm' })).toHaveAttribute('href', `/admin/outfits/${OUTFIT_ID}`);
    expect(within(rows[1]!).getByText('12 giây')).toBeInTheDocument();
    expect(within(rows[2]!).getByText('3 ảnh')).toBeInTheDocument();
    expect(within(rows[2]!).getByText(`${'x'.repeat(120)}…`)).toBeInTheDocument();
    expect(within(rows[2]!).getByRole('button', { name: /^Chạy lại: Nhập từ poster lúc / })).toBeInTheDocument();
    expect(within(rows[1]!).queryByRole('button')).not.toBeInTheDocument();
    expect(within(rows[3]!).getByText('Outfit đã xoá')).toBeInTheDocument();
    expect(within(rows[3]!).queryByRole('link')).not.toBeInTheDocument();
  });

  it('shows the empty and no-match sentences', () => {
    const { rerender } = render(<AiJobsTable items={[]} filtered={false} timeZone="UTC" />);
    expect(screen.getByText('Chưa có lần chạy AI nào.')).toBeInTheDocument();
    rerender(<AiJobsTable items={[]} filtered timeZone="UTC" />);
    expect(screen.getByText('Không có lần chạy AI nào khớp bộ lọc.')).toBeInTheDocument();
  });
});

const when = { createdAt: '2026-12-05T07:30:00.000Z', timeZone: 'Asia/Ho_Chi_Minh' };

describe('AiJobRowActions', () => {
  it('cancels a waiting job after confirmation and refreshes', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse(makeJob({ status: 'cancelled' })));
    render(<AiJobRowActions id="j1" feature="content" status="pending" {...when} />);
    await user.click(screen.getByRole('button', { name: /^Huỷ: Viết nội dung outfit lúc / }));
    expect(fetchMock).not.toHaveBeenCalled();
    await user.click(await dialogButton('Huỷ lần chạy'));
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1));
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/admin/ai/jobs/j1/cancel');
    expect(fetchMock.mock.calls[0]![1].method).toBe('POST');
  });

  it('retries a failed job and shows the API error inline when it fails', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: { code: 'AI_QUEUE_FULL', message: 'Hàng chờ AI đang đầy' } }, 429));
    render(<AiJobRowActions id="j2" feature="imageCheck" status="failed" {...when} />);
    await user.click(screen.getByRole('button', { name: /^Chạy lại: Kiểm tra ảnh lúc / }));
    await user.click(await dialogButton('Chạy lại'));
    expect(await screen.findByText('Hàng chờ AI đang đầy')).toBeInTheDocument();
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/admin/ai/jobs/j2/retry');
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it('closes the dialog with a notice, not the other action, when a refresh changes the status', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<AiJobRowActions id="j4" feature="content" status="running" {...when} />);
    await user.click(screen.getByRole('button', { name: /^Huỷ: / }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    rerender(<AiJobRowActions id="j4" feature="content" status="failed" {...when} />);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByText('Lần chạy này vừa đổi trạng thái, không cần huỷ nữa')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps a notice instead of vanishing when the job finishes under an open dialog', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<AiJobRowActions id="j5" feature="content" status="pending" {...when} />);
    await user.click(screen.getByRole('button', { name: /^Huỷ: / }));
    rerender(<AiJobRowActions id="j5" feature="content" status="done" {...when} />);
    expect(await screen.findByText('Lần chạy này vừa đổi trạng thái, không cần huỷ nữa')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('does not claim success when the server says the job already finished', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse(makeJob({ status: 'done', queuePosition: null })));
    render(<AiJobRowActions id="j6" feature="content" status="running" {...when} />);
    await user.click(screen.getByRole('button', { name: /^Huỷ: / }));
    await user.click(await dialogButton('Huỷ lần chạy'));
    expect(await screen.findByText('Lần chạy này vừa đổi trạng thái, không cần huỷ nữa')).toBeInTheDocument();
    expect(screen.queryByText('Đã huỷ lần chạy AI')).not.toBeInTheDocument();
  });

  it('renders nothing for finished jobs', () => {
    const { container } = render(<AiJobRowActions id="j3" feature="content" status="done" {...when} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('AdminAiJobsPage', () => {
  const page = async (search: Record<string, string>) => render(await AdminAiJobsPage({ searchParams: Promise.resolve(search) }));

  it('queries the API with the URL filters and links to the next page', async () => {
    getJobs.mockResolvedValue({ items: [makeJob({ status: 'done', queuePosition: null })], total: 45, page: 2, pageSize: 20 });
    await page({ feature: 'content', status: 'done', page: '2' });
    expect(getJobs).toHaveBeenCalledWith({ feature: 'content', status: 'done', page: 2 });
    expect(screen.getByRole('heading', { name: 'Lịch sử AI' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Trước' })).toHaveAttribute('href', '/admin/ai-jobs?feature=content&status=done');
    expect(screen.getByRole('link', { name: 'Sau' })).toHaveAttribute('href', '/admin/ai-jobs?feature=content&status=done&page=3');
  });

  it('auto refreshes only while a job is waiting or running', async () => {
    vi.useFakeTimers();
    try {
      getJobs.mockResolvedValue({ items: [makeJob({ status: 'running', queuePosition: null })], total: 1, page: 1, pageSize: 20 });
      await page({});
      vi.advanceTimersByTime(5100);
      expect(router.refresh).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not auto refresh when every job is finished', async () => {
    vi.useFakeTimers();
    try {
      getJobs.mockResolvedValue({ items: [makeJob({ status: 'done', queuePosition: null })], total: 1, page: 1, pageSize: 20 });
      await page({});
      vi.advanceTimersByTime(20_000);
      expect(router.refresh).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
