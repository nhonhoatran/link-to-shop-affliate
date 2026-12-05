import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AutomationRunButtons, RUN_STATUS_POLL_MS } from '@/components/admin/alerts/automation-run-buttons';
import { runningActionOf } from '@/components/admin/alerts/running-action';
import { automationStatus, syncRun } from './alerts-fixtures';
import { jsonResponse } from './admin-outfit-fixture';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  router.refresh.mockReset();
  router.replace.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const body = (call: unknown[]) => JSON.parse((call[1] as RequestInit).body as string) as unknown;

describe('AutomationRunButtons', () => {
  it('starts a real run, a dry run and the daily job, then refreshes the page', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(async () => jsonResponse({ runId: 'r1' }, 202));
    render(<AutomationRunButtons running={false} />);
    await user.click(screen.getByRole('button', { name: 'Chạy ngay' }));
    await user.click(screen.getByRole('button', { name: 'Chạy thử (không ghi)' }));
    await user.click(screen.getByRole('button', { name: 'Chạy báo cáo ngày ngay' }));
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(3));
    expect(fetchMock.mock.calls.map((call) => call[0])).toEqual([
      '/api/admin/automation/sync-runs',
      '/api/admin/automation/sync-runs',
      '/api/admin/automation/daily-runs',
    ]);
    expect(body(fetchMock.mock.calls[0]!)).toEqual({ apply: true });
    expect(body(fetchMock.mock.calls[1]!)).toEqual({ apply: false });
  });

  it('explains that a manual daily run counts as today and skips the scheduled one', () => {
    render(<AutomationRunButtons running={false} />);
    expect(screen.getByRole('button', { name: 'Chạy báo cáo ngày ngay' })).toHaveAccessibleDescription(
      'Chạy báo cáo ngày bây giờ sẽ tính là báo cáo của hôm nay; lượt tự động theo giờ của hôm nay sẽ bỏ qua.',
    );
  });

  it('shows the busy answer from the API and still refreshes to pick up the running state', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse({ error: { code: 'CONFLICT', message: 'Đang có lượt chạy' } }, 409));
    render(<AutomationRunButtons running={false} />);
    await user.click(screen.getByRole('button', { name: 'Chạy ngay' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Đang có lượt chạy');
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it('sends the person to login on 401', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(jsonResponse({ error: { code: 'UNAUTHORIZED', message: 'x' } }, 401));
    render(<AutomationRunButtons running={false} />);
    await user.click(screen.getByRole('button', { name: 'Chạy ngay' }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/admin/login'));
  });

  it('locks every button and refreshes on a timer while a run is going', () => {
    vi.useFakeTimers();
    const { unmount } = render(<AutomationRunButtons running runningAction="apply" />);
    for (const button of screen.getAllByRole('button')) expect(button).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Đang chạy…' })).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(RUN_STATUS_POLL_MS * 2));
    expect(router.refresh).toHaveBeenCalledTimes(2);
    unmount();
    act(() => vi.advanceTimersByTime(RUN_STATUS_POLL_MS * 2));
    expect(router.refresh).toHaveBeenCalledTimes(2);
  });

  it('pauses the refresh while the browser tab is hidden and refreshes once when it is shown again', () => {
    vi.useFakeTimers();
    let hidden = false;
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
    render(<AutomationRunButtons running runningAction="daily" />);
    expect(screen.getByRole('button', { name: 'Đang chạy…' })).toHaveAccessibleDescription(/báo cáo ngày/);
    hidden = true;
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
      vi.advanceTimersByTime(RUN_STATUS_POLL_MS * 3);
    });
    expect(router.refresh).not.toHaveBeenCalled();
    hidden = false;
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(router.refresh).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(RUN_STATUS_POLL_MS));
    expect(router.refresh).toHaveBeenCalledTimes(2);
    vi.restoreAllMocks();
  });

  it('does not poll when no run is going', () => {
    vi.useFakeTimers();
    render(<AutomationRunButtons running={false} />);
    act(() => vi.advanceTimersByTime(RUN_STATUS_POLL_MS * 3));
    expect(router.refresh).not.toHaveBeenCalled();
  });
});

describe('runningActionOf', () => {
  it('maps the running record to its button', () => {
    expect(runningActionOf(null)).toBeNull();
    expect(runningActionOf(automationStatus())).toBeNull();
    expect(runningActionOf(automationStatus({ running: true, lastSync: syncRun({ status: 'running', apply: false }) }))).toBe('dry');
    expect(runningActionOf(automationStatus({ running: true, lastSync: syncRun({ status: 'running' }) }))).toBe('apply');
    expect(runningActionOf(automationStatus({ running: true, lastDaily: syncRun({ kind: 'daily', status: 'running' }) }))).toBe('daily');
    expect(runningActionOf(automationStatus({ running: true }))).toBeNull();
  });
});
