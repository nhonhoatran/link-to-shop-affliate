import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OPS_GATE_MESSAGES, type OpsSteps, type OutfitOpsDto } from '@under30ss/shared';
import { OpsWorkspace, type OpsWorkspaceProps } from '@/components/admin/ops/ops-workspace';
import { jsonResponse } from '../admin-outfit-fixture';
import { READY_STATUS } from '../ai/ai-job-fixture';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  Object.values(router).forEach((fn) => fn.mockReset());
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const stamp = { doneAt: '2026-11-20T03:00:00.000Z', by: 'admin@under30ss.vn' };
const stepsDone = (...keys: (keyof OpsSteps)[]): OpsSteps => Object.fromEntries(keys.map((key) => [key, stamp]));
const makeOps = (steps: OpsSteps = {}, extra: Partial<OutfitOpsDto> = {}): OutfitOpsDto => ({
  stage: 'new',
  steps,
  content: {},
  ...extra,
});

const outfit = (overrides: Partial<OpsWorkspaceProps['outfit']> = {}): OpsWorkspaceProps['outfit'] => ({
  id: 'o1',
  title: 'Streetwear',
  number: 15,
  status: 'published',
  modelImage: { width: 1080, height: 1920 },
  items: [{ id: 'i1', name: 'Áo thun', affiliateUrl: 'https://shop.test/a', side: 'left', order: 0 }],
  ...overrides,
});

const renderWorkspace = (ops: OutfitOpsDto, outfitOverrides: Partial<OpsWorkspaceProps['outfit']> = {}) =>
  render(
    <OpsWorkspace
      outfit={outfit(outfitOverrides)}
      initialOps={ops}
      siteUrl="https://under30ss.vn"
      timeZone="Asia/Ho_Chi_Minh"
      today="2026-11-30"
      aiStatus={READY_STATUS}
    />,
  );

const rows = () => Array.from(screen.getByRole('region', { name: 'Tiến độ' }).querySelectorAll<HTMLElement>('ol > li'));
const rowOf = (label: string) => rows().find((row) => row.textContent?.includes(label))!;

describe('OpsWorkspace progress', () => {
  it('lists the eight milestones; only the first one can be checked on a new outfit', () => {
    renderWorkspace(makeOps());
    expect(rows()).toHaveLength(8);
    const buttons = within(screen.getByRole('region', { name: 'Tiến độ' })).getAllByRole('button', { name: /^Đánh dấu xong / });
    expect(buttons[0]).toBeEnabled();
    for (const button of buttons.slice(1)) {
      expect(button).toBeDisabled();
      expect(button).toHaveAccessibleDescription(OPS_GATE_MESSAGES.PREVIOUS_STEP);
    }
  });

  it('saves a tick straight away and shows who ticked and when', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse(makeOps(stepsDone('productsChecked'), { stage: 'productsChecked' })));
    renderWorkspace(makeOps());
    await user.click(within(rowOf('Bước 1')).getByRole('button', { name: /^Đánh dấu xong / }));

    await waitFor(() => expect(within(rowOf('Bước 1')).getByText('Đã xong')).toBeInTheDocument());
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/admin/outfits/o1/ops/steps/productsChecked');
    expect(fetchMock.mock.calls[0]![1].method).toBe('PUT');
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body)).toEqual({ done: true });
    expect(within(rowOf('Bước 1')).getByText(/admin@under30ss\.vn/)).toBeInTheDocument();
    expect(within(rowOf('Duyệt 1')).getByRole('button', { name: /^Đánh dấu xong / })).toBeEnabled();
  });

  it('shows the image checklist next to approval 2', () => {
    renderWorkspace(makeOps(stepsDone('productsChecked', 'outfitApproved')));
    expect(within(rowOf('Duyệt 2')).getByText('Màu từng món đúng màu đã chọn')).toBeInTheDocument();
    expect(within(rowOf('Duyệt 2')).getByText('Không có chữ, logo, watermark lạ')).toBeInTheDocument();
  });

  it('locks "posted" until the TikTok link and date are saved, and "URL verified" on a draft', () => {
    const upToApproval3 = stepsDone('productsChecked', 'outfitApproved', 'imagesApproved', 'lookbookChecked', 'contentApproved');
    const { unmount } = renderWorkspace(makeOps(upToApproval3), { status: 'draft' });
    const urlButton = within(rowOf('Đã kiểm URL thật')).getByRole('button', { name: /^Đánh dấu xong / });
    expect(urlButton).toBeDisabled();
    expect(urlButton).toHaveAccessibleDescription(OPS_GATE_MESSAGES.NOT_PUBLISHED);
    unmount();

    renderWorkspace(makeOps({ ...upToApproval3, urlVerified: stamp }));
    const postedButton = within(rowOf('Đã đăng TikTok')).getByRole('button', { name: /^Đánh dấu xong / });
    expect(postedButton).toBeDisabled();
    expect(postedButton).toHaveAccessibleDescription(OPS_GATE_MESSAGES.POST_DETAILS_MISSING);
  });

  it('asks before unchecking a step that has later steps, then saves', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse(makeOps()));
    renderWorkspace(makeOps(stepsDone('productsChecked', 'outfitApproved')));
    await user.click(within(rowOf('Bước 1')).getByRole('button', { name: /^Bỏ đánh dấu / }));

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Duyệt 1 · Chốt outfit');
    expect(fetchMock).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Bỏ đánh dấu' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body)).toEqual({ done: false });
  });

  it('unchecks the last step without a prompt', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse(makeOps()));
    renderWorkspace(makeOps(stepsDone('productsChecked')));
    await user.click(within(rowOf('Bước 1')).getByRole('button', { name: /^Bỏ đánh dấu / }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  });

  it('shows the API message when the server refuses a change', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(
      jsonResponse({ error: { code: 'CONFLICT', message: 'Cần hoàn tất các bước trước đó theo thứ tự' } }, 409),
    );
    renderWorkspace(makeOps());
    await user.click(within(rowOf('Bước 1')).getByRole('button', { name: /^Đánh dấu xong / }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Cần hoàn tất các bước trước đó theo thứ tự');
    expect(within(rowOf('Bước 1')).getByText('Chưa xong')).toBeInTheDocument();
  });

  it('sends the person to login on a 401', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse({ error: { code: 'UNAUTHORIZED', message: 'x' } }, 401));
    renderWorkspace(makeOps());
    await user.click(within(rowOf('Bước 1')).getByRole('button', { name: /^Đánh dấu xong / }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/admin/login'));
  });

  it('shows a network failure as a generic message', async () => {
    const user = userEvent.setup();
    fetchMock.mockRejectedValue(new TypeError('offline'));
    renderWorkspace(makeOps());
    await user.click(within(rowOf('Bước 1')).getByRole('button', { name: /^Đánh dấu xong / }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});

describe('OpsWorkspace summary and notices', () => {
  it('shows the number, short link, status and stage', () => {
    renderWorkspace(makeOps(stepsDone('productsChecked'), { stage: 'productsChecked' }));
    expect(screen.getByText('#15')).toBeInTheDocument();
    expect(screen.getByText('https://under30ss.vn/15')).toBeInTheDocument();
    expect(screen.getAllByText('Đã đăng').length).toBeGreaterThan(0);
    expect(screen.getByText('Đã kiểm sản phẩm')).toBeInTheDocument();
  });

  it('warns when there is no number', () => {
    renderWorkspace(makeOps(), { number: undefined });
    expect(screen.getByText(/\/<số> chưa dùng được/)).toBeInTheDocument();
  });

  it('warns that customers will hit a 404 when posted but draft', () => {
    renderWorkspace(makeOps(stepsDone('posted')), { status: 'draft' });
    expect(screen.getByText(/gặp 404/)).toBeInTheDocument();
  });

  it('warns when the metrics review is due', () => {
    renderWorkspace(makeOps(stepsDone('posted'), { metricsDueOn: '2026-11-29' }));
    expect(screen.getByText(/hạn xem số liệu/)).toBeInTheDocument();
  });
});
