import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAiJob } from '@/lib/ai/use-ai-job';
import { jsonResponse } from '../admin-outfit-fixture';
import { makeJob, OUTFIT_ID } from './ai-job-fixture';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  router.replace.mockReset();
  vi.useFakeTimers();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const urls = () => fetchMock.mock.calls.map((call) => `${call[1]?.method ?? 'GET'} ${call[0]}`);

describe('useAiJob', () => {
  it('posts the job, polls every 2 seconds and stops when the job is done', async () => {
    const onDone = vi.fn();
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ job: makeJob() }, 201))
      .mockResolvedValueOnce(jsonResponse(makeJob({ status: 'running', queuePosition: null, elapsedMs: 1000 })))
      .mockResolvedValueOnce(jsonResponse(makeJob({ status: 'done', queuePosition: null, result: { ok: true } })));
    const { result } = renderHook(() => useAiJob('content', { onDone }));

    await act(() => result.current.start({ outfitId: OUTFIT_ID }));
    expect(result.current.status).toBe('pending');
    expect(result.current.queuePosition).toBe(2);
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body)).toEqual({ outfitId: OUTFIT_ID, feature: 'content' });

    await advance(1900);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await advance(200);
    expect(result.current.status).toBe('running');
    await advance(2000);
    expect(result.current.status).toBe('done');
    expect(result.current.result).toEqual({ ok: true });
    expect(onDone).toHaveBeenCalledTimes(1);

    await advance(10_000);
    expect(urls()).toEqual([
      'POST /api/admin/ai/jobs',
      'GET /api/admin/ai/jobs/64b7f0c2a1b2c3d4e5f60001',
      'GET /api/admin/ai/jobs/64b7f0c2a1b2c3d4e5f60001',
    ]);
  });

  it('keeps counting elapsed time between polls', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ job: makeJob({ status: 'running', queuePosition: null, elapsedMs: 35_000 }) }, 201));
    const { result } = renderHook(() => useAiJob('content'));
    await act(() => result.current.start({ outfitId: OUTFIT_ID }));
    expect(result.current.elapsedMs).toBe(35_000);
    fetchMock.mockResolvedValue(jsonResponse(makeJob({ status: 'running', queuePosition: null, elapsedMs: 35_000 })));
    await advance(1000);
    expect(result.current.elapsedMs).toBeGreaterThanOrEqual(36_000);
  });

  it('stops polling on unmount', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ job: makeJob() }, 201));
    const { result, unmount } = renderHook(() => useAiJob('content'));
    await act(() => result.current.start({ outfitId: OUTFIT_ID }));
    unmount();
    await advance(10_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('shows the API message when starting fails (queue full)', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: { code: 'AI_QUEUE_FULL', message: 'Hàng chờ AI đang đầy' } }, 429));
    const { result } = renderHook(() => useAiJob('content'));
    await act(() => result.current.start({ outfitId: OUTFIT_ID }));
    expect(result.current.error).toBe('Hàng chờ AI đang đầy');
    expect(result.current.status).toBe('idle');
  });

  it('cancels the running job and stops polling', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ job: makeJob() }, 201))
      .mockResolvedValueOnce(jsonResponse(makeJob({ status: 'cancelled', queuePosition: null })));
    const { result } = renderHook(() => useAiJob('content'));
    await act(() => result.current.start({ outfitId: OUTFIT_ID }));
    await act(() => result.current.cancel());
    expect(result.current.status).toBe('cancelled');
    expect(urls()[1]).toBe('POST /api/admin/ai/jobs/64b7f0c2a1b2c3d4e5f60001/cancel');
    await advance(10_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('exposes the failure and retries into a new job that is polled again', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ job: makeJob({ status: 'failed', queuePosition: null, error: 'AI hết thời gian' }) }, 201))
      .mockResolvedValueOnce(jsonResponse(makeJob({ id: '64b7f0c2a1b2c3d4e5f60002' })))
      .mockResolvedValueOnce(jsonResponse(makeJob({ id: '64b7f0c2a1b2c3d4e5f60002', status: 'done', queuePosition: null })));
    const { result } = renderHook(() => useAiJob('content'));
    await act(() => result.current.start({ outfitId: OUTFIT_ID }));
    expect(result.current.error).toBe('AI hết thời gian');
    await act(() => result.current.retry());
    expect(result.current.status).toBe('pending');
    expect(result.current.error).toBeNull();
    await advance(2100);
    expect(result.current.status).toBe('done');
    expect(urls()[2]).toBe('GET /api/admin/ai/jobs/64b7f0c2a1b2c3d4e5f60002');
  });

  it('keeps polling with backoff after errors and resumes the normal pace when a poll succeeds', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ job: makeJob() }, 201));
    fetchMock
      .mockImplementationOnce(async () => jsonResponse({ error: { code: 'INTERNAL', message: 'Máy chủ lỗi' } }, 500))
      .mockImplementationOnce(async () => jsonResponse({ error: { code: 'INTERNAL', message: 'Máy chủ lỗi' } }, 500))
      .mockImplementationOnce(async () => jsonResponse(makeJob({ status: 'running', queuePosition: null, elapsedMs: 0 })))
      .mockImplementationOnce(async () => jsonResponse(makeJob({ status: 'done', queuePosition: null })));
    const { result } = renderHook(() => useAiJob('content'));
    await act(() => result.current.start({ outfitId: OUTFIT_ID }));
    await advance(2100);
    expect(result.current.error).toBe('Máy chủ lỗi');
    await advance(3000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await advance(1100);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    await advance(8000);
    expect(result.current.status).toBe('running');
    expect(result.current.error).toBeNull();
    await advance(2100);
    expect(result.current.status).toBe('done');
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it('caps the backoff at 10 seconds', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ job: makeJob() }, 201));
    fetchMock.mockImplementation(async () => jsonResponse({ error: { code: 'INTERNAL', message: 'x' } }, 500));
    const { result } = renderHook(() => useAiJob('content'));
    await act(() => result.current.start({ outfitId: OUTFIT_ID }));
    await advance(2000 + 4000 + 8000 + 10_000);
    const before = fetchMock.mock.calls.length;
    await advance(10_100);
    expect(fetchMock.mock.calls.length).toBe(before + 1);
  });
});
