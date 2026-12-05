'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { AiFeature, AiJobDto, AiJobStatus, CreateAiJobInput } from '@under30ss/shared';
import { describeApiFailure } from '@/components/admin/describe-api-failure';
import { useRedirectOnUnauthorized } from '@/hooks/admin/use-redirect-on-unauthorized';
import { apiFetch } from '@/lib/api-client-browser';
import { aiApiUrl } from './ai-api-urls';

const POLL_INTERVAL_MS = 2000;
const ELAPSED_TICK_MS = 1000;
const MAX_POLL_BACKOFF_MS = 10_000;

export type AiJobStartBody = Omit<CreateAiJobInput, 'feature' | 'retryOf'>;
export type AiJobViewStatus = 'idle' | AiJobStatus;

const isActive = (status: AiJobStatus | undefined): boolean => status === 'pending' || status === 'running';

interface Tracked {
  job: AiJobDto;
  receivedAt: number;
}

/** Starts one AI job, polls it until it ends and exposes what a button needs to show. Polling stops on unmount. */
export function useAiJob(feature: AiFeature, options: { onDone?: (job: AiJobDto) => void } = {}) {
  const redirectToLogin = useRedirectOnUnauthorized();
  const [tracked, setTracked] = useState<Tracked | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [requesting, setRequesting] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const onDoneRef = useRef(options.onDone);
  onDoneRef.current = options.onDone;
  const reportedRef = useRef<string | null>(null);

  const job = tracked?.job ?? null;
  const jobId = job?.id;
  const active = isActive(job?.status);

  const accept = useCallback((next: AiJobDto) => {
    setTracked({ job: next, receivedAt: Date.now() });
    setNow(Date.now());
  }, []);

  useEffect(() => {
    if (!jobId || !active) return;
    let stopped = false;
    let failures = 0;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const next = await apiFetch<AiJobDto>(aiApiUrl.job(jobId));
        if (stopped) return;
        failures = 0;
        setError(null);
        accept(next);
        if (!isActive(next.status)) return;
      } catch (failure) {
        if (stopped || redirectToLogin(failure)) return;
        failures += 1;
        setError(describeApiFailure(failure).message);
      }
      // 2 s, then doubling per failed poll up to the cap; back to 2 s after one success.
      const delay = Math.min(POLL_INTERVAL_MS * 2 ** failures, MAX_POLL_BACKOFF_MS);
      timer = setTimeout(() => void poll(), failures === 0 ? POLL_INTERVAL_MS : delay);
    };
    timer = setTimeout(() => void poll(), POLL_INTERVAL_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [jobId, active, accept, redirectToLogin]);

  const running = job?.status === 'running';
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), ELAPSED_TICK_MS);
    return () => clearInterval(timer);
  }, [running]);

  useEffect(() => {
    if (job?.status !== 'done' || reportedRef.current === job.id) return;
    reportedRef.current = job.id;
    onDoneRef.current?.(job);
  }, [job]);

  const request = useCallback(
    async (run: () => Promise<AiJobDto>) => {
      setRequesting(true);
      setError(null);
      try {
        accept(await run());
      } catch (failure) {
        if (!redirectToLogin(failure)) setError(describeApiFailure(failure).message);
      } finally {
        setRequesting(false);
      }
    },
    [accept, redirectToLogin],
  );

  const start = useCallback(
    (body: AiJobStartBody = {}) =>
      request(async () => (await apiFetch<{ job: AiJobDto }>(aiApiUrl.jobs, { method: 'POST', json: { ...body, feature } })).job),
    [feature, request],
  );
  const cancel = useCallback(
    () => (job ? request(() => apiFetch<AiJobDto>(aiApiUrl.cancel(job.id), { method: 'POST', json: {} })) : Promise.resolve()),
    [job, request],
  );
  const retry = useCallback(
    () => (job ? request(() => apiFetch<AiJobDto>(aiApiUrl.retry(job.id), { method: 'POST', json: {} })) : Promise.resolve()),
    [job, request],
  );

  const elapsedMs = running && tracked ? (job?.elapsedMs ?? 0) + Math.max(0, now - tracked.receivedAt) : (job?.elapsedMs ?? null);
  const status: AiJobViewStatus = job?.status ?? 'idle';
  return {
    job,
    status,
    queuePosition: job?.queuePosition ?? null,
    waitReason: job?.waitReason ?? null,
    elapsedMs,
    result: job?.result ?? null,
    error: error ?? (job?.status === 'failed' ? (job.error ?? null) : null),
    requesting,
    start,
    cancel,
    retry,
  };
}

export type AiJobState = ReturnType<typeof useAiJob>;
