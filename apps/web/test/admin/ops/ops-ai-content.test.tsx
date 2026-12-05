import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OutfitOpsDto } from '@under30ss/shared';
import { OpsWorkspace } from '@/components/admin/ops/ops-workspace';
import { jsonResponse } from '../admin-outfit-fixture';
import { makeJob, READY_STATUS } from '../ai/ai-job-fixture';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const draft = {
  caption: 'Đi làm gọn gàng',
  hashtags: '#ootd #congso',
  pinnedComment: 'Xem từng món: {{link}}',
  reviewReasons: ['Chưa rõ chất liệu áo'],
};

const renderWorkspace = (content: OutfitOpsDto['content'] = {}, number: number | null = 15, aiStatus: typeof READY_STATUS | null = READY_STATUS) =>
  render(
    <OpsWorkspace
      outfit={{ id: 'o1', title: 'Streetwear', number: number ?? undefined, status: 'published', modelImage: { width: 1080, height: 1920 }, items: [] }}
      initialOps={{ stage: 'new', steps: {}, content }}
      siteUrl="https://under30ss.vn"
      timeZone="Asia/Ho_Chi_Minh"
      today="2026-11-30"
      aiStatus={aiStatus}
    />,
  );

const form = () => within(screen.getByRole('region', { name: 'Bộ nội dung đăng' }));
let jobSeq = 0;
const answerDone = (warnings: string[] = [], result: unknown = draft) => {
  jobSeq += 1;
  const id = `64b7f0c2a1b2c3d4e5f6${String(jobSeq).padStart(4, '0')}`;
  fetchMock.mockResolvedValueOnce(jsonResponse({ job: makeJob({ id, status: 'done', queuePosition: null, outfitId: 'o1', result, warnings }) }, 201));
};

describe('AI content draft on the operations page', () => {
  it('fills empty fields straight away, sends only the outfit id and saves nothing', async () => {
    const user = userEvent.setup();
    answerDone();
    renderWorkspace();
    await user.click(form().getByRole('button', { name: 'Viết nháp bằng AI' }));

    await waitFor(() => expect(screen.getByLabelText('Caption (có hook)')).toHaveValue('Đi làm gọn gàng'));
    expect(screen.getByLabelText('Hashtag')).toHaveValue('#ootd #congso');
    expect(screen.getByLabelText('Comment ghim')).toHaveValue('Xem từng món: https://under30ss.vn/15');
    expect(form().getByText('AI đã điền nháp, kiểm tra rồi bấm Lưu')).toBeInTheDocument();
    expect(form().getByText('AI nhắc kiểm tra: Chưa rõ chất liệu áo')).toBeInTheDocument();
    expect(form().getByText('Có thay đổi chưa lưu')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/admin/ai/jobs');
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body)).toEqual({ outfitId: 'o1', feature: 'content' });
  });

  it('asks before replacing text and leaves the form alone on "Giữ lại"', async () => {
    const user = userEvent.setup();
    answerDone();
    renderWorkspace({ caption: 'Caption tự viết', tiktokUrl: 'https://www.tiktok.com/@u/video/1' });
    await user.click(form().getByRole('button', { name: 'Viết nháp bằng AI' }));

    const dialog = await screen.findByRole('dialog', { name: 'Thay nội dung đang có?' });
    await user.click(within(dialog).getByRole('button', { name: 'Giữ lại' }));
    expect(screen.getByLabelText('Caption (có hook)')).toHaveValue('Caption tự viết');
    expect(screen.getByLabelText('Hashtag')).toHaveValue('');
    expect(form().getByText('Đã giữ nội dung hiện tại')).toBeInTheDocument();
    expect(form().queryByText(/AI nhắc kiểm tra/)).not.toBeInTheDocument();
  });

  it('replaces the three fields after "Thay" and keeps the TikTok link', async () => {
    const user = userEvent.setup();
    answerDone(['Đã bỏ đường dẫn lạ do AI tự viết']);
    renderWorkspace({ caption: 'Caption tự viết', tiktokUrl: 'https://www.tiktok.com/@u/video/1', postedAt: '2026-11-29' });
    await user.click(form().getByRole('button', { name: 'Viết nháp bằng AI' }));

    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Thay' }));
    expect(screen.getByLabelText('Caption (có hook)')).toHaveValue('Đi làm gọn gàng');
    expect(screen.getByLabelText('Link TikTok')).toHaveValue('https://www.tiktok.com/@u/video/1');
    expect(screen.getByLabelText('Ngày đăng')).toHaveValue('2026-11-29');
    expect(form().getByText('Đã bỏ đường dẫn lạ do AI tự viết')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('drops the link and says why when the outfit has no number', async () => {
    const user = userEvent.setup();
    answerDone();
    renderWorkspace({}, null);
    await user.click(form().getByRole('button', { name: 'Viết nháp bằng AI' }));

    await waitFor(() => expect(screen.getByLabelText('Comment ghim')).toHaveValue('Xem từng món:'));
    expect(form().getByText('Comment ghim chưa có link vì outfit chưa có số')).toBeInTheDocument();
  });

  it('is disabled with the reason when the feature is switched off', () => {
    renderWorkspace({}, 15, { ...READY_STATUS, features: { ...READY_STATUS.features, content: false } });
    expect(form().getByRole('button', { name: 'Viết nháp bằng AI' })).toBeDisabled();
    expect(form().getByText(/Tính năng này đang tắt/)).toBeInTheDocument();
  });

  it('is disabled with a reason when the AI status could not be read', () => {
    renderWorkspace({}, 15, null);
    expect(form().getByRole('button', { name: 'Viết nháp bằng AI' })).toBeDisabled();
    expect(form().getByText(/Chưa đọc được trạng thái AI/)).toBeInTheDocument();
    expect(form().queryByRole('link', { name: 'Mở Cài đặt › AI' })).not.toBeInTheDocument();
  });

  it('never blanks a field the AI left empty and flags a pinned comment over the limit', async () => {
    const user = userEvent.setup();
    answerDone([], { ...draft, hashtags: '', pinnedComment: `${'x'.repeat(490)} {{link}}` });
    renderWorkspace({ hashtags: '#giu-lai' });
    await user.click(form().getByRole('button', { name: 'Viết nháp bằng AI' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Thay' }));

    expect(screen.getByLabelText('Hashtag')).toHaveValue('#giu-lai');
    expect(form().getByText('Comment ghim dài quá 500 ký tự, hãy rút gọn trước khi Lưu')).toBeInTheDocument();
  });

  it('shows a clear error for a result it cannot read and clears old notes on the next run', async () => {
    const user = userEvent.setup();
    answerDone();
    answerDone([], { unexpected: true });
    renderWorkspace();
    await user.click(form().getByRole('button', { name: 'Viết nháp bằng AI' }));
    expect(await form().findByText('AI nhắc kiểm tra: Chưa rõ chất liệu áo')).toBeInTheDocument();

    await user.click(form().getByRole('button', { name: 'Viết nháp bằng AI' }));
    expect(await form().findByText('Kết quả AI không đọc được, hãy chạy lại')).toBeInTheDocument();
    expect(form().queryByText(/AI nhắc kiểm tra/)).not.toBeInTheDocument();
  });
});
