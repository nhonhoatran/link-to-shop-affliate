import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsAiConnectionTest } from '@/components/admin/settings/settings-ai-connection-test';
import { jsonResponse } from '../admin-outfit-fixture';
import { makeJob, READY_STATUS } from './ai-job-fixture';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const answer = (job: ReturnType<typeof makeJob>) => (url: string) =>
  Promise.resolve(url.endsWith('/status') ? jsonResponse(READY_STATUS) : jsonResponse({ job }, 201));

describe('SettingsAiConnectionTest', () => {
  it('reminds that only saved settings are tested and calls nothing until clicked', () => {
    render(<SettingsAiConnectionTest />);
    expect(screen.getByText(/Chỉ kiểm tra cài đặt đã lưu/)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('runs a connection test job and reports model, duration and worker version', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(answer(makeJob({ feature: 'connectionTest', outfitId: null, status: 'done', queuePosition: null, durationMs: 12_000, result: { ok: true, echo: 'ok' } })));
    render(<SettingsAiConnectionTest />);
    await user.click(screen.getByRole('button', { name: 'Kiểm tra kết nối' }));
    expect(await screen.findByText('Kết nối được: model gpt-test, 12 giây')).toBeInTheDocument();
    expect(screen.getByText(/phiên bản 0\.9\.1/)).toBeInTheDocument();
    const posted = fetchMock.mock.calls.find((call) => call[0] === '/api/admin/ai/jobs')!;
    expect(JSON.parse(posted[1].body)).toEqual({ feature: 'connectionTest' });
  });

  it('shows the redacted error of a failed test', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(answer(makeJob({ feature: 'connectionTest', outfitId: null, status: 'failed', queuePosition: null, error: 'Key bị từ chối (401)' })));
    render(<SettingsAiConnectionTest />);
    await user.click(screen.getByRole('button', { name: 'Kiểm tra kết nối' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Key bị từ chối (401)');
  });

  it('says so when the worker is not configured', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('/status') ? jsonResponse({ ...READY_STATUS, workerConfigured: false, worker: null }) : jsonResponse({ error: { code: 'AI_NOT_READY', message: 'Chưa cấu hình máy chạy AI' } }, 409),
    );
    render(<SettingsAiConnectionTest />);
    await user.click(screen.getByRole('button', { name: 'Kiểm tra kết nối' }));
    expect(await screen.findByText('Chưa cấu hình máy chạy AI.')).toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa cấu hình máy chạy AI');
  });

  it('shows a status-fetch error as an alert and the queue progress of the job', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('/status')
        ? jsonResponse({ error: { code: 'INTERNAL', message: 'Không đọc được trạng thái' } }, 500)
        : jsonResponse({ job: makeJob({ feature: 'connectionTest', outfitId: null, waitReason: 'busy' }) }, 201),
    );
    render(<SettingsAiConnectionTest />);
    await user.click(screen.getByRole('button', { name: 'Kiểm tra kết nối' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Không đọc được trạng thái');
    expect(await screen.findByRole('button', { name: 'Đang chờ (thứ 2 trong hàng)…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Huỷ' })).toBeEnabled();
    expect(screen.getAllByRole('status').some((node) => /đang bận/.test(node.textContent ?? ''))).toBe(true);
  });
});
