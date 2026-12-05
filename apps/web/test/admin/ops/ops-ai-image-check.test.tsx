import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IMAGE_CHECK_KEYS, type AiJobDto } from '@under30ss/shared';
import { OpsWorkspace, type OpsWorkspaceProps } from '@/components/admin/ops/ops-workspace';
import { jsonResponse } from '../admin-outfit-fixture';
import { makeJob, READY_STATUS } from '../ai/ai-job-fixture';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  URL.createObjectURL = vi.fn(() => 'blob:photo');
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => vi.unstubAllGlobals());

const items: OpsWorkspaceProps['outfit']['items'] = [
  { id: 'i1', name: 'Áo blazer', variant: 'Kem', productCode: 'P1', affiliateUrl: 'https://s.test/1', side: 'left', order: 0 },
  { id: 'i2', name: 'Giày sneaker', variant: 'Trắng xám', productCode: 'P2', affiliateUrl: 'https://s.test/2', side: 'right', order: 0 },
];

const checkJob = (verdict: 'pass' | 'doubt', patch: Partial<AiJobDto> = {}) =>
  makeJob({
    feature: 'imageCheck',
    status: 'done',
    queuePosition: null,
    finishedAt: '2026-12-05T03:05:00.000Z',
    result: {
      checks: IMAGE_CHECK_KEYS.map((key) => ({
        key,
        verdict: key === 'item-color' ? verdict : 'pass',
        note: key === 'item-color' && verdict === 'doubt' ? 'Giày trắng hơn ảnh shop' : '',
        itemIds: key === 'item-color' ? ['i2'] : [],
      })),
      summary: verdict === 'doubt' ? 'Xem lại màu giày.' : 'Không thấy gì lệch.',
    },
    ...patch,
  });

const renderWorkspace = (initialImageCheck: AiJobDto | null, aiStatus = READY_STATUS) =>
  render(
    <OpsWorkspace
      outfit={{ id: 'o1', title: 'Streetwear', number: 15, status: 'published', modelImage: { width: 1080, height: 1920 }, items }}
      initialOps={{ stage: 'new', steps: {}, content: {} }}
      siteUrl="https://under30ss.vn"
      timeZone="Asia/Ho_Chi_Minh"
      today="2026-11-30"
      aiStatus={aiStatus}
      initialImageCheck={initialImageCheck}
    />,
  );

const resultTable = () => within(screen.getByRole('table', { name: 'Gợi ý của AI theo từng mục kiểm ảnh' }));
const png = (name: string) => new File(['x'], name, { type: 'image/png' });
const uploadInput = () => screen.getByLabelText('Ảnh cần kiểm (không bắt buộc)');

describe('AI image check on the approval 2 step', () => {
  it('shows the last finished check from the server without calling the API', () => {
    renderWorkspace(checkJob('doubt', { warnings: ['Chỉ gửi ảnh của 1 món đầu'] }));

    expect(screen.getByText('AI chỉ gợi ý. Duyệt 2 vẫn do người tick sau khi tự so ảnh.')).toBeInTheDocument();
    expect(screen.getByText(/ảnh người mẫu lúc chạy kiểm/)).toBeInTheDocument();
    expect(screen.getByText(/staff@example\.test ·/)).toBeInTheDocument();
    expect(screen.getByText('Xem lại màu giày.')).toBeInTheDocument();
    expect(screen.getByText('Chỉ gửi ảnh của 1 món đầu')).toBeInTheDocument();
    const colorRow = resultTable().getByText('Màu từng món đúng màu đã chọn').closest('tr')!;
    expect(within(colorRow).getByText('Nghi ngờ')).toBeInTheDocument();
    expect(within(colorRow).getByText('Giày trắng hơn ảnh shop')).toBeInTheDocument();
    expect(within(colorRow).getByText('Giày sneaker (Trắng xám)')).toBeInTheDocument();
    expect(resultTable().getAllByText('Cả bộ')).toHaveLength(IMAGE_CHECK_KEYS.length - 1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('uploads up to the limit, runs on those photos, replaces the table and never ticks the step', async () => {
    const user = userEvent.setup();
    let uploaded = 0;
    fetchMock.mockImplementation(async (url: string) => {
      if (url === '/api/admin/ai/attachments') {
        uploaded += 1;
        return jsonResponse({ id: `64b7f0c2a1b2c3d4e5f6070${uploaded}`, width: 100, height: 200 }, 201);
      }
      if (url === '/api/admin/ai/jobs') return jsonResponse({ job: checkJob('pass', { id: '64b7f0c2a1b2c3d4e5f60099', attachmentCount: 3 }) }, 201);
      throw new Error(`unexpected ${url}`);
    });
    renderWorkspace(checkJob('doubt'));

    // READY_STATUS allows 4 images per job: 3 photos to check plus at least one shop photo.
    await user.upload(uploadInput(), ['a.png', 'b.png', 'c.png', 'd.png'].map(png));
    await waitFor(() => expect(screen.getAllByRole('button', { name: /^Bỏ ảnh \d/ })).toHaveLength(3));
    expect(screen.getByText('Chỉ nhận thêm 3 ảnh, đã bỏ qua 1 ảnh')).toBeInTheDocument();
    expect(uploadInput()).toBeDisabled();
    expect(uploadInput()).not.toHaveAttribute('aria-invalid');

    await user.click(screen.getByRole('button', { name: 'Bỏ ảnh 2' }));
    expect(screen.getAllByRole('button', { name: /^Bỏ ảnh \d/ })).toHaveLength(2);
    expect(uploadInput()).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'AI kiểm ảnh' }));
    await waitFor(() => expect(screen.getByText('Không thấy gì lệch.')).toBeInTheDocument());
    expect(screen.queryByText('Xem lại màu giày.')).not.toBeInTheDocument();
    expect(screen.getByText(/3 ảnh tải lên/)).toBeInTheDocument();
    expect(screen.getByText('AI đã kiểm xong, xem bảng bên dưới')).toBeInTheDocument();

    const jobCall = fetchMock.mock.calls.find(([url]) => url === '/api/admin/ai/jobs')!;
    expect(JSON.parse(jobCall[1].body)).toEqual({
      outfitId: 'o1',
      attachmentIds: ['64b7f0c2a1b2c3d4e5f60701', '64b7f0c2a1b2c3d4e5f60703'],
      feature: 'imageCheck',
    });
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/ops'))).toBe(false);
  });

  it('holds the run button while a photo is still uploading', async () => {
    const user = userEvent.setup();
    let finish: (response: Response) => void = () => undefined;
    fetchMock.mockImplementationOnce(() => new Promise<Response>((resolve) => (finish = resolve)));
    renderWorkspace(null);

    await user.upload(uploadInput(), png('a.png'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'AI kiểm ảnh' })).toBeDisabled());
    expect(screen.getByText('Đợi ảnh tải lên xong rồi bấm kiểm')).toBeInTheDocument();

    finish(jsonResponse({ id: '64b7f0c2a1b2c3d4e5f60701', width: 100, height: 200 }, 201));
    await waitFor(() => expect(screen.getByRole('button', { name: 'AI kiểm ảnh' })).toBeEnabled());
    expect(screen.getByRole('button', { name: 'Bỏ ảnh 1' })).toBeInTheDocument();
  });

  it('checks the model photo when nothing is picked, and says when no check has run yet', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(jsonResponse({ job: checkJob('pass') }, 201));
    renderWorkspace(null);
    expect(screen.getByText('Chưa chạy AI kiểm ảnh.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'AI kiểm ảnh' }));
    await waitFor(() => expect(screen.getByText('Không thấy gì lệch.')).toBeInTheDocument());
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body)).toEqual({ outfitId: 'o1', feature: 'imageCheck' });
  });

  it('hides the photo box and explains why when the feature is off', () => {
    renderWorkspace(null, { ...READY_STATUS, features: { ...READY_STATUS.features, imageCheck: false } });
    expect(screen.queryByLabelText('Ảnh cần kiểm (không bắt buộc)')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'AI kiểm ảnh' })).toBeDisabled();
    expect(screen.getByText(/Tính năng này đang tắt/)).toBeInTheDocument();
  });
});
