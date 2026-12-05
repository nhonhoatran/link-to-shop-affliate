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
  Object.values(router).forEach((fn) => fn.mockReset());
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const items: OpsWorkspaceProps['outfit']['items'] = [
  { id: 'i1', name: 'Áo blazer', variant: 'Kem', promptHint: 'light cream blazer, worn open', productCode: 'P1', affiliateUrl: 'https://s.test/1', side: 'left', order: 0 },
  { id: 'i2', name: 'Giày sneaker', variant: 'Trắng xám', productCode: 'P2', affiliateUrl: 'https://s.test/2', side: 'right', order: 0 },
  { id: 'i3', name: 'Món ẩn', affiliateUrl: '', hidden: true, side: 'left', order: 1 },
];

const renderWorkspace = (number: number | null = 15, content: OutfitOpsDto['content'] = {}) =>
  render(
    <OpsWorkspace
      outfit={{ id: 'o1', title: 'Streetwear', number: number ?? undefined, status: 'published', modelImage: { width: 1080, height: 1920 }, items }}
      initialOps={{ stage: 'new', steps: {}, content }}
      siteUrl="https://under30ss.vn"
      timeZone="Asia/Ho_Chi_Minh"
      today="2026-11-30"
      aiStatus={READY_STATUS}
    />,
  );

const form = () => screen.getByRole('region', { name: 'Bộ nội dung đăng' });
const sentBody = () => JSON.parse(fetchMock.mock.calls[0]![1].body);

describe('content bundle form', () => {
  it('saves every field with one PUT and shows the saved state', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(async (_url: string, init: RequestInit) =>
      jsonResponse({ stage: 'new', steps: {}, content: JSON.parse(init.body as string) }),
    );
    renderWorkspace(15, { caption: 'Cũ' });
    await user.clear(screen.getByLabelText('Caption (có hook)'));
    await user.type(screen.getByLabelText('Caption (có hook)'), 'Hook mới');
    await user.type(screen.getByLabelText('Hashtag'), '#under30ss');
    await user.type(screen.getByLabelText('Link TikTok'), 'https://www.tiktok.com/@u/video/1');
    expect(screen.getByLabelText('Ngày đăng')).toHaveValue('2026-11-30');
    await user.clear(screen.getByLabelText('Ngày đăng'));
    await user.type(screen.getByLabelText('Ngày đăng'), '2026-11-28');
    await user.click(within(form()).getByRole('button', { name: 'Lưu' }));

    await waitFor(() => expect(within(form()).getByText('Đã lưu')).toBeInTheDocument());
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/admin/outfits/o1/ops/content');
    expect(fetchMock.mock.calls[0]![1].method).toBe('PUT');
    expect(sentBody()).toEqual({
      caption: 'Hook mới',
      hashtags: '#under30ss',
      pinnedComment: '',
      tiktokUrl: 'https://www.tiktok.com/@u/video/1',
      postedAt: '2026-11-28',
      handoffNote: '',
    });
  });

  it('fills the pinned comment suggestion from the outfit number', async () => {
    const user = userEvent.setup();
    renderWorkspace(15);
    await user.click(within(form()).getByRole('button', { name: 'Gợi ý' }));
    expect(screen.getByLabelText('Comment ghim')).toHaveValue('Link từng món: https://under30ss.vn/15');
  });

  it('disables the suggestion without a number', () => {
    renderWorkspace(null);
    expect(within(form()).getByRole('button', { name: 'Gợi ý' })).toBeDisabled();
  });

  it('suggests a hand-over note frame', async () => {
    const user = userEvent.setup();
    renderWorkspace(15);
    await user.click(within(form()).getByRole('button', { name: 'Gợi ý khung ghi chú' }));
    const note = screen.getByLabelText('Ghi chú bàn giao') as HTMLTextAreaElement;
    expect(note.value).toContain('Outfit #15 · Streetwear');
    expect(note.value).toContain('Bước kế tiếp: Bước 1 · Nhập và kiểm tra sản phẩm');
  });

  it('shows an invalid link on the field without calling the API', async () => {
    const user = userEvent.setup();
    renderWorkspace();
    await user.type(screen.getByLabelText('Link TikTok'), 'https://example.com/x');
    await user.click(within(form()).getByRole('button', { name: 'Lưu' }));
    expect(screen.getByLabelText('Link TikTok')).toHaveAttribute('aria-invalid', 'true');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('puts an API field error (409) on the field and keeps the text', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(
      jsonResponse(
        { error: { code: 'CONFLICT', message: 'Không lưu được', fields: { tiktokUrl: 'Link này đã dùng cho outfit khác' } } },
        409,
      ),
    );
    renderWorkspace();
    await user.type(screen.getByLabelText('Caption (có hook)'), 'Giữ lại');
    await user.click(within(form()).getByRole('button', { name: 'Lưu' }));

    expect(await screen.findByText('Link này đã dùng cho outfit khác')).toBeInTheDocument();
    expect(screen.getByLabelText('Link TikTok')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Caption (có hook)')).toHaveValue('Giữ lại');
    expect(within(form()).getByText('Chưa lưu được')).toBeInTheDocument();
  });
});

describe('image prompts', () => {
  const prompts = () => screen.getByRole('region', { name: 'Prompt tạo ảnh' });

  it('fills prompt 1 from the visible items and the scene, leaving hidden items out', async () => {
    const user = userEvent.setup();
    renderWorkspace();
    await user.type(within(prompts()).getByLabelText('Bối cảnh (Scene, tiếng Anh)'), 'a quiet street');
    const text = (within(prompts()).getAllByLabelText('Prompt')[0] as HTMLTextAreaElement).value;
    expect(text).toContain('- light cream blazer, worn open\n- Giày sneaker, Trắng xám');
    expect(text).toContain('Scene: a quiet street.');
    expect(text).not.toContain('Món ẩn');
  });

  it('builds the fix-one-item prompt from the chosen item and description', async () => {
    const user = userEvent.setup();
    renderWorkspace();
    await user.selectOptions(within(prompts()).getByLabelText('Món cần sửa'), 'i2');
    await user.type(within(prompts()).getByLabelText('Màu, chất liệu, kiểu dáng đúng (tiếng Anh)'), 'white mesh');
    const fix = within(prompts()).getAllByLabelText('Prompt')[3] as HTMLTextAreaElement;
    expect(fix.value).toContain('Change ONLY the Giày sneaker, Trắng xám to match the attached product photo exactly: white mesh.');
    expect(fix).toHaveAttribute('readonly');
  });

  it('names the five copy buttons after their prompt', () => {
    renderWorkspace();
    const labels = within(prompts()).getAllByRole('button', { name: /^Sao chép prompt / }).map((button) => button.getAttribute('aria-label'));
    expect(new Set(labels).size).toBe(5);
  });

  it('copies a prompt and confirms it', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(writeText);
    renderWorkspace();
    await user.click(within(prompts()).getByRole('button', { name: 'Sao chép prompt Prompt 1 · Toàn thân' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(writeText.mock.calls[0]![0]).toContain('Image 1 is the model');
    expect(await within(prompts()).findByText('Đã sao chép prompt 1 · toàn thân')).toBeInTheDocument();
  });

  it('lists what to always attach, with product codes and variants', () => {
    renderWorkspace();
    expect(within(prompts()).getByText('Ảnh người mẫu gốc: nguoi-mau-goc.png')).toBeInTheDocument();
    expect(within(prompts()).getByText(/Ảnh shop của Áo blazer \(P1, Kem\)/)).toBeInTheDocument();
    expect(within(prompts()).queryByText(/Món ẩn/)).not.toBeInTheDocument();
  });
});
