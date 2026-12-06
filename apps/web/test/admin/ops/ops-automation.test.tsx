import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OutfitOpsDto } from '@under30ss/shared';
import { OpsWorkspace, type OpsWorkspaceProps } from '@/components/admin/ops/ops-workspace';
import { jsonResponse } from '../admin-outfit-fixture';
import { READY_STATUS } from '../ai/ai-job-fixture';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const items: OpsWorkspaceProps['outfit']['items'] = [
  { id: 'i1', name: 'Áo blazer', variant: 'Kem', productCode: 'P1', price: 450000, affiliateUrl: 'https://s.test/1', side: 'left', order: 0, anchor: { x: 50.3, y: 20 } },
  { id: 'i2', name: 'Giày', productCode: 'P2', affiliateUrl: 'https://s.test/2', side: 'right', order: 0, anchor: { x: 40, y: 90 } },
  { id: 'i3', name: 'Món ẩn', productCode: 'P23', affiliateUrl: '', hidden: true, side: 'left', order: 1 },
];

const renderWorkspace = (ops: Partial<OutfitOpsDto> = {}) =>
  render(
    <OpsWorkspace
      outfit={{ id: 'o1', title: 'Streetwear', number: 15, status: 'published', modelImage: { width: 1080, height: 1920 }, items }}
      initialOps={{ stage: 'new', steps: {}, content: {}, ...ops }}
      siteUrl="https://under30ss.vn"
      timeZone="Asia/Ho_Chi_Minh"
      today="2026-11-30"
      aiStatus={READY_STATUS}
    />,
  );

const rowOf = (label: string) =>
  Array.from(screen.getByRole('region', { name: 'Tiến độ' }).querySelectorAll<HTMLElement>('ol > li')).find((row) =>
    row.textContent?.includes(label),
  )!;

describe('automatic "Tự kiểm" lines', () => {
  it('computes facts from the outfit data under each milestone', () => {
    renderWorkspace({ metricsDueOn: '2026-12-03' });
    expect(within(rowOf('Bước 1')).getByText('2/2 món hiển thị có mã SP; 1 chưa có giá.')).toBeInTheDocument();
    expect(within(rowOf('Duyệt 1')).getByText('Thẻ hiển thị: cột trái 1, cột phải 1.')).toBeInTheDocument();
    expect(within(rowOf('Duyệt 1')).getByText('Món ẩn (1): P23.')).toBeInTheDocument();
    expect(within(rowOf('Bước 4')).getByText(/Kiểm tra poster: \d+ lỗi chặn xuất, \d+ cảnh báo/)).toBeInTheDocument();
    expect(within(rowOf('Duyệt 3')).getByText('Caption thiếu; hashtag thiếu; comment ghim thiếu.')).toBeInTheDocument();
    expect(within(rowOf('Đã đăng TikTok')).getByText('Link TikTok thiếu; ngày đăng thiếu.')).toBeInTheDocument();
    expect(within(rowOf('Bước 6')).getByText('Hạn xem số liệu: 3/12/26.')).toBeInTheDocument();
    expect(within(rowOf('Duyệt 2')).queryByText('Tự kiểm')).not.toBeInTheDocument();
  });

  it('keeps the tick gates: facts do not unlock a milestone', () => {
    renderWorkspace();
    expect(within(rowOf('Duyệt 1')).getByRole('button', { name: /^Đánh dấu xong / })).toBeDisabled();
  });

  it('has no second poster link under the lookbook milestone; the mapping copy button stands alone', () => {
    renderWorkspace();
    const row = rowOf('Bước 4');
    expect(within(row).queryByRole('link')).not.toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Sao chép mapping cho Sheet' })).toBeInTheDocument();
  });

  it('gives the eight milestone buttons distinct names that include the step', () => {
    renderWorkspace();
    const names = within(screen.getByRole('region', { name: 'Tiến độ' }))
      .getAllByRole('button', { name: /^Đánh dấu xong / })
      .map((button) => button.getAttribute('aria-label'));
    expect(names).toHaveLength(8);
    expect(new Set(names).size).toBe(8);
    expect(names[0]).toBe('Đánh dấu xong Bước 1 · Nhập và kiểm tra sản phẩm');
  });
});

describe('copy mapping for the Sheet', () => {
  it('copies the TSV with 0-1 coordinates', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    renderWorkspace();
    await user.click(within(rowOf('Bước 4')).getByRole('button', { name: 'Sao chép mapping cho Sheet' }));
    const tsv = writeText.mock.calls[0]![0] as string;
    const lines = tsv.split('\n');
    expect(lines[0]).toBe('Mã outfit\tMã SP\tBiến thể\tThứ tự\tTên hiển thị\tCó trên lookbook\tBên\tX\tY');
    expect(lines).toHaveLength(4);
    expect(lines[1]).toBe('15\tP1\tKem\t1\tÁo blazer\tCó\ttrái\t0.503\t0.2');
    // "Thứ tự" counts across both columns in reading order: the right-column item comes third.
    expect(lines[3]).toBe('15\tP2\t\t3\tGiày\tCó\tphải\t0.4\t0.9');
    expect(lines[2]).toMatch(/\tKhông\t(trái|phải)\t\t$/);
    Reflect.deleteProperty(navigator, 'clipboard');
  });
});

describe('destination check', () => {
  const linkCheck: NonNullable<OutfitOpsDto['linkCheck']> = {
    checkedAt: '2026-11-30T03:00:00.000Z',
    page: { status: 'ok', path: '/15', httpStatus: 200 },
    items: [
      { itemId: 'i1', name: 'Áo blazer', status: 'ok', httpStatus: 200, finalHost: 'shop.test' },
      { itemId: 'i2', name: 'Giày', status: 'unverified', httpStatus: 403, finalHost: 'shop.test', message: 'Shop chặn máy kiểm tra' },
    ],
  };

  it('says nothing was checked yet and offers the action', () => {
    renderWorkspace();
    expect(within(rowOf('Đã kiểm URL thật')).getByText('Chưa chạy kiểm tra đích đến.')).toBeInTheDocument();
    expect(within(rowOf('Đã kiểm URL thật')).getByRole('button', { name: 'Chạy kiểm tra đích đến' })).toBeEnabled();
  });

  it('shows the last run: summary line and an accessible results table', () => {
    renderWorkspace({ linkCheck });
    const row = rowOf('Đã kiểm URL thật');
    expect(within(row).getByText(/trang khách mở được \(200\); món: 1 mở được, 0 lỗi, 1 chưa xác minh\./)).toBeInTheDocument();
    const table = within(row).getByRole('table', { name: 'Kết quả kiểm tra đích đến của từng món' });
    expect(within(table).getAllByRole('columnheader')).toHaveLength(4);
    expect(within(table).getByText('Mở được')).toBeInTheDocument();
    expect(within(table).getByText('Chưa xác minh')).toBeInTheDocument();
    expect(within(table).getByText('Shop chặn máy kiểm tra')).toBeInTheDocument();
    expect(within(row).getByText(/cần người mở link/)).toBeInTheDocument();
  });

  it('runs the check, shows the pending label, then the fresh results without ticking anything', async () => {
    const user = userEvent.setup();
    let resolve: (response: Response) => void = () => undefined;
    fetchMock.mockReturnValue(new Promise<Response>((done) => (resolve = done)));
    renderWorkspace();
    await user.click(within(rowOf('Đã kiểm URL thật')).getByRole('button', { name: 'Chạy kiểm tra đích đến' }));
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/admin/outfits/o1/link-check');
    expect(fetchMock.mock.calls[0]![1].method).toBe('POST');
    expect(within(rowOf('Đã kiểm URL thật')).getByRole('button', { name: 'Đang kiểm tra…' })).toBeDisabled();

    resolve(jsonResponse({ stage: 'new', steps: {}, content: {}, linkCheck }));
    await waitFor(() => expect(within(rowOf('Đã kiểm URL thật')).getByText('Giày')).toBeInTheDocument());
    expect(within(rowOf('Đã kiểm URL thật')).getByRole('button', { name: 'Chạy kiểm tra đích đến' })).toBeEnabled();
    expect(within(rowOf('Đã kiểm URL thật')).getByRole('button', { name: /^Đánh dấu xong / })).toBeDisabled();
  });

  it('shows the API failure message and keeps the button usable', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse({ error: { code: 'INTERNAL', message: 'Máy chủ lỗi' } }, 500));
    renderWorkspace();
    await user.click(within(rowOf('Đã kiểm URL thật')).getByRole('button', { name: 'Chạy kiểm tra đích đến' }));
    await waitFor(() => expect(within(rowOf('Đã kiểm URL thật')).getByRole('button', { name: 'Chạy kiểm tra đích đến' })).toBeEnabled());
    expect(within(rowOf('Đã kiểm URL thật')).queryByRole('table')).not.toBeInTheDocument();
    expect(within(rowOf('Đã kiểm URL thật')).getByRole('alert')).toBeInTheDocument();
  });
});

describe('post date autofill', () => {
  it('fills today when the TikTok link is first entered, and the date stays editable', async () => {
    const user = userEvent.setup();
    renderWorkspace();
    const date = screen.getByLabelText('Ngày đăng');
    await user.type(screen.getByLabelText('Link TikTok'), 'https://www.tiktok.com/@u/video/1');
    expect(date).toHaveValue('2026-11-30');
    await user.clear(date);
    await user.type(screen.getByLabelText('Link TikTok'), '2');
    expect(date).toHaveValue('');
  });

  it('does not overwrite a date that is already set', async () => {
    const user = userEvent.setup();
    renderWorkspace({ content: { postedAt: '2026-11-01' } });
    await user.type(screen.getByLabelText('Link TikTok'), 'https://www.tiktok.com/@u/video/1');
    expect(screen.getByLabelText('Ngày đăng')).toHaveValue('2026-11-01');
  });
});
