import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OutfitOpsDto } from '@under30ss/shared';
import { OpsWorkspace, type OpsWorkspaceProps } from '@/components/admin/ops/ops-workspace';
import { AdminToastContext } from '@/components/admin/shell/use-admin-toast';
import { jsonResponse } from '../admin-outfit-fixture';
import { READY_STATUS } from '../ai/ai-job-fixture';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }) }));

const fetchMock = vi.fn();
const toast = { success: vi.fn(), error: vi.fn() };
beforeEach(() => {
  fetchMock.mockReset();
  toast.success.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const items: OpsWorkspaceProps['outfit']['items'] = [
  { id: 'i1', name: 'Áo blazer', productCode: 'P1', affiliateUrl: 'https://s.test/1', side: 'left', order: 0 },
];

const renderWorkspace = (number: number | null = 15, ops: OutfitOpsDto = { stage: 'new', steps: {}, content: {} }) =>
  render(
    <AdminToastContext.Provider value={toast}>
      <OpsWorkspace
        outfit={{ id: 'o1', title: 'Streetwear', number: number ?? undefined, status: 'published', modelImage: { width: 1080, height: 1920 }, items }}
        initialOps={ops}
        siteUrl="https://under30ss.vn/"
        timeZone="Asia/Ho_Chi_Minh"
        today="2026-11-30"
        aiStatus={READY_STATUS}
      />
    </AdminToastContext.Provider>,
  );

describe('ops page review fixes', () => {
  it('shows the short link from SITE_URL with the shared copy button, under "Thông tin outfit"', () => {
    renderWorkspace();
    const summary = screen.getByRole('region', { name: 'Thông tin outfit' });
    expect(within(summary).getByText('https://under30ss.vn/15')).toBeInTheDocument();
    expect(within(summary).getByText(/Link ngắn:/)).toBeInTheDocument();
    expect(within(summary).getByRole('button', { name: 'Sao chép link' })).toBeInTheDocument();
  });

  it('shows no short link without a number', () => {
    renderWorkspace(null);
    expect(screen.queryByRole('button', { name: 'Sao chép link' })).not.toBeInTheDocument();
  });

  it('marks the stage badge ok once the metrics are reviewed, like the outfit list', () => {
    const { unmount } = renderWorkspace(15, { stage: 'metricsReviewed', steps: {}, content: {} });
    expect(screen.getAllByText('Đã xem số liệu')[0]!.className).toMatch(/badgeOk/);
    unmount();
    renderWorkspace(15, { stage: 'posted', steps: {}, content: {} });
    expect(screen.getAllByText('Đã đăng TikTok')[0]!.className).not.toMatch(/badgeOk/);
  });

  it('writes the due notice without a hard-coded day range and shows the due day like other admin dates', () => {
    renderWorkspace(15, {
      stage: 'posted',
      steps: { posted: { doneAt: '2026-11-20T00:00:00.000Z', by: 'a' } },
      content: {},
      metricsDueOn: '2026-11-25',
    });
    expect(screen.getByText('Đã đến hạn xem số liệu bài đăng.')).toBeInTheDocument();
    expect(screen.queryByText(/3–5/)).not.toBeInTheDocument();
    expect(screen.getByText('Hạn xem số liệu: 25/11/26.')).toBeInTheDocument();
  });

  it('shows a success toast when the content bundle is saved', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(async (_url: string, init: RequestInit) =>
      jsonResponse({ stage: 'new', steps: {}, content: JSON.parse(init.body as string) }),
    );
    renderWorkspace();
    await user.type(screen.getByLabelText('Caption (có hook)'), 'Hook');
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Đã lưu bộ nội dung đăng'));
  });

  it('ties the disabled "Gợi ý" button to its reason', () => {
    renderWorkspace(null);
    const button = screen.getByRole('button', { name: 'Gợi ý' });
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription('Đặt mã outfit để có gợi ý link');
  });

  it('uses the shared styles for prompt titles and the prompt box', () => {
    renderWorkspace();
    const prompts = screen.getByRole('region', { name: 'Prompt tạo ảnh' });
    const title = within(prompts).getByRole('heading', { level: 3, name: 'Prompt 1 · Toàn thân' });
    expect(title.className).toMatch(/panelTitle/);
    const box = within(prompts).getAllByLabelText('Prompt')[0]!;
    expect(box).toHaveAttribute('readonly');
    expect(box.className).not.toMatch(/promptText/);
  });

  it('writes the two captioned lists with one caption style; the attachments are a heading like the prompt groups', () => {
    renderWorkspace();
    const prompts = screen.getByRole('region', { name: 'Prompt tạo ảnh' });
    const captions = [
      screen.getAllByText('Tự kiểm')[0]!,
      screen.getByText('So ảnh với hàng thật trước khi duyệt'),
    ];
    for (const caption of captions) expect(caption.className).toMatch(/listCaption/);
    expect(within(prompts).getByRole('heading', { level: 3, name: 'Luôn đính kèm' }).className).toMatch(/panelTitle/);
  });
});
