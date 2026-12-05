import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiRunButton } from '@/components/admin/ai/ai-run-button';
import { jsonResponse } from '../admin-outfit-fixture';
import { makeJob, OUTFIT_ID, READY_STATUS } from './ai-job-fixture';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const renderButton = (status = READY_STATUS) =>
  render(<AiRunButton feature="content" label="Viết nội dung" aiStatus={status} body={{ outfitId: OUTFIT_ID }} />);

describe('AiRunButton', () => {
  it.each([
    ['no key', { ...READY_STATUS, hasApiKey: false }, /Chưa nhập API key/],
    ['no worker', { ...READY_STATUS, workerConfigured: false }, /Chưa cấu hình máy chạy AI/],
    ['feature off', { ...READY_STATUS, features: { ...READY_STATUS.features, content: false } }, /đang tắt/],
  ])('is disabled with the reason and a settings link (%s)', (_name, status, reason) => {
    renderButton(status);
    const button = screen.getByRole('button', { name: 'Viết nội dung' });
    expect(button).toBeDisabled();
    expect(screen.getByText(reason)).toBeInTheDocument();
    expect(button).toHaveAccessibleDescription(reason);
    expect(screen.getByRole('link', { name: 'Mở Cài đặt › AI' })).toHaveAttribute('href', '/admin/settings?tab=ai');
  });

  it('shows the queue place and the wait reason, and can cancel', async () => {
    const user = userEvent.setup();
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ job: makeJob({ waitReason: 'low_memory' }) }, 201))
      .mockResolvedValueOnce(jsonResponse(makeJob({ status: 'cancelled', queuePosition: null })));
    renderButton();
    await user.click(screen.getByRole('button', { name: 'Viết nội dung' }));
    expect(await screen.findByRole('button', { name: 'Đang chờ (thứ 2 trong hàng)…' })).toBeDisabled();
    expect(screen.getByText('Máy chủ đang thiếu RAM, sẽ tự chạy lại')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Huỷ' }));
    expect(await screen.findByText('Đã huỷ lần chạy AI')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Viết nội dung' })).toBeEnabled();
  });

  it('shows elapsed time while running', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(jsonResponse({ job: makeJob({ status: 'running', queuePosition: null, elapsedMs: 35_000 }) }, 201));
    renderButton();
    await user.click(screen.getByRole('button', { name: 'Viết nội dung' }));
    expect(await screen.findByRole('button', { name: 'AI đang làm… 0:35' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Huỷ' })).toBeEnabled();
  });

  it('shows the failure with a retry button that starts a new job', async () => {
    const user = userEvent.setup();
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ job: makeJob({ status: 'failed', queuePosition: null, error: 'AI hết thời gian' }) }, 201))
      .mockResolvedValueOnce(jsonResponse(makeJob({ id: '64b7f0c2a1b2c3d4e5f60002' })));
    renderButton();
    await user.click(screen.getByRole('button', { name: 'Viết nội dung' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('AI hết thời gian');
    await user.click(screen.getByRole('button', { name: 'Chạy lại' }));
    expect(await screen.findByRole('button', { name: /Đang chờ/ })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(fetchMock.mock.calls[1]![0]).toBe('/api/admin/ai/jobs/64b7f0c2a1b2c3d4e5f60001/retry');
  });

  it('shows the API message when the queue is full and stays usable', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: { code: 'AI_QUEUE_FULL', message: 'Hàng chờ AI đang đầy' } }, 429));
    renderButton();
    await user.click(screen.getByRole('button', { name: 'Viết nội dung' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Hàng chờ AI đang đầy');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Viết nội dung' })).toBeEnabled());
  });

  it('reports the finished job to onDone', async () => {
    const user = userEvent.setup();
    const onDone = vi.fn();
    fetchMock.mockResolvedValueOnce(jsonResponse({ job: makeJob({ status: 'done', queuePosition: null, result: { ok: 1 } }) }, 201));
    render(<AiRunButton feature="content" label="Viết nội dung" aiStatus={READY_STATUS} onDone={onDone} />);
    await user.click(screen.getByRole('button', { name: 'Viết nội dung' }));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ status: 'done' })));
    expect(screen.getByText('AI đã chạy xong')).toBeInTheDocument();
  });
});
