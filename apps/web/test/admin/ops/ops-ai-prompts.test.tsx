import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OpsWorkspace, type OpsWorkspaceProps } from '@/components/admin/ops/ops-workspace';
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

const items: OpsWorkspaceProps['outfit']['items'] = [
  { id: 'i1', name: 'Áo blazer', variant: 'Kem', promptHint: 'light cream blazer, worn open', productCode: 'P1', affiliateUrl: 'https://s.test/1', side: 'left', order: 0 },
  { id: 'i2', name: 'Giày sneaker', variant: 'Trắng xám', productCode: 'P2', affiliateUrl: 'https://s.test/2', side: 'right', order: 0 },
];

const draft = {
  items: [
    { itemId: 'i2', line: 'white and grey leather sneakers' },
    { itemId: 'gone', line: 'item removed from the page' },
  ],
  scene: 'quiet cafe street, soft morning light',
  halfBodyDetails: 'blazer lapels',
  shoesFocus: '',
  reviewReasons: ['Màu giày trong ảnh hơi tối'],
};

const renderWorkspace = (aiStatus = READY_STATUS) =>
  render(
    <OpsWorkspace
      outfit={{ id: 'o1', title: 'Streetwear', number: 15, status: 'published', modelImage: { width: 1080, height: 1920 }, items }}
      initialOps={{ stage: 'new', steps: {}, content: {} }}
      siteUrl="https://under30ss.vn"
      timeZone="Asia/Ho_Chi_Minh"
      today="2026-11-30"
      aiStatus={aiStatus}
    />,
  );

const panel = () => within(screen.getByRole('region', { name: 'Prompt tạo ảnh' }));
const fullPrompt = () => (document.getElementById('ops-prompt-full-prompt') as HTMLTextAreaElement).value;
const answerDone = () =>
  fetchMock.mockResolvedValueOnce(jsonResponse({ job: makeJob({ feature: 'imagePrompts', status: 'done', queuePosition: null, result: draft }) }, 201));

describe('AI image prompts on the operations page', () => {
  it('fills empty inputs and item lines, and every prompt uses the AI line until it is reset', async () => {
    const user = userEvent.setup();
    answerDone();
    renderWorkspace();
    expect(panel().queryByText('Mô tả món (tiếng Anh)')).not.toBeInTheDocument();
    await user.click(panel().getByRole('button', { name: 'Điền prompt bằng AI' }));

    await waitFor(() => expect(screen.getByLabelText('Bối cảnh (Scene, tiếng Anh)')).toHaveValue('quiet cafe street, soft morning light'));
    expect(screen.getByLabelText('Chi tiết cần nét (tiếng Anh)')).toHaveValue('blazer lapels');
    expect(screen.getByLabelText('Tiêu điểm (tiếng Anh)')).toHaveValue('');
    expect(fullPrompt()).toContain('- light cream blazer, worn open\n- white and grey leather sneakers');
    expect(screen.queryByDisplayValue('item removed from the page')).not.toBeInTheDocument();
    expect(panel().getByText('AI nhắc kiểm tra: Màu giày trong ảnh hơi tối')).toBeInTheDocument();
    expect(panel().getByText('AI đã điền, kiểm tra rồi sao chép prompt')).toBeInTheDocument();
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body)).toEqual({ outfitId: 'o1', feature: 'imagePrompts' });

    const line = screen.getByLabelText('Giày sneaker (Trắng xám)');
    expect(line).toHaveValue('white and grey leather sneakers');
    expect(screen.getByLabelText('Áo blazer (Kem)')).toHaveAttribute('placeholder', 'light cream blazer, worn open');
    await user.clear(line);
    await user.type(line, 'grey suede sneakers');
    expect(fullPrompt()).toContain('- grey suede sneakers');

    await user.click(panel().getByRole('button', { name: 'Dùng mô tả gốc Giày sneaker (Trắng xám)' }));
    expect(fullPrompt()).toContain('- Giày sneaker, Trắng xám');
    expect(panel().getByRole('button', { name: 'Dùng mô tả gốc Giày sneaker (Trắng xám)' })).toBeDisabled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('asks before replacing a scene typed by hand and keeps it on "Giữ lại"', async () => {
    const user = userEvent.setup();
    answerDone();
    renderWorkspace();
    await user.type(screen.getByLabelText('Bối cảnh (Scene, tiếng Anh)'), 'rooftop at dusk');
    await user.click(panel().getByRole('button', { name: 'Điền prompt bằng AI' }));

    const dialog = await screen.findByRole('dialog', { name: 'Thay nội dung đang có?' });
    await user.click(within(dialog).getByRole('button', { name: 'Giữ lại' }));
    expect(screen.getByLabelText('Bối cảnh (Scene, tiếng Anh)')).toHaveValue('rooftop at dusk');
    expect(fullPrompt()).not.toContain('white and grey leather sneakers');
    expect(panel().getByText('Đã giữ nội dung hiện tại')).toBeInTheDocument();
  });

  it('is disabled with the reason when the feature is switched off', () => {
    renderWorkspace({ ...READY_STATUS, features: { ...READY_STATUS.features, imagePrompts: false } });
    expect(panel().getByRole('button', { name: 'Điền prompt bằng AI' })).toBeDisabled();
    expect(panel().getByText(/Tính năng này đang tắt/)).toBeInTheDocument();
  });
});
