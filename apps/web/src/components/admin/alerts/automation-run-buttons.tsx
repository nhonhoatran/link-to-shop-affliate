'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useState } from 'react';
import { API_PATHS, type StartedRunResponse } from '@under30ss/shared';
import { useRedirectOnUnauthorized } from '@/hooks/admin/use-redirect-on-unauthorized';
import { apiFetch } from '@/lib/api-client-browser';
import styles from '../admin.module.css';
import { describeApiFailure } from '../describe-api-failure';
import { FormError } from '../field-error';
import { StatusMessage } from '../save-status-text';
import { useAdminToast } from '../shell/use-admin-toast';
import { DAILY_RUN_LABEL, DAILY_RUN_NOTE, DRY_RUN_LABEL, RUN_NOW_LABEL, RUN_STARTED_MESSAGE, RUNNING_LABEL } from './alerts-copy';
import alertStyles from './alerts.module.css';
import type { RunAction } from './running-action';

/** Technical refresh pace while a run holds the lease; the page shows the run's outcome once it ends. */
export const RUN_STATUS_POLL_MS = 4000;

const request = (action: RunAction): Promise<StartedRunResponse> =>
  action === 'daily'
    ? apiFetch<StartedRunResponse>(API_PATHS.admin.automationDailyRuns, { method: 'POST', json: {} })
    : apiFetch<StartedRunResponse>(API_PATHS.admin.automationSyncRuns, { method: 'POST', json: { apply: action === 'apply' } });

interface AutomationRunButtonsProps {
  running: boolean;
  /** Button whose job is running (see runningActionOf); null = a run holds the lease but its kind is unknown. */
  runningAction?: RunAction | null;
}

/**
 * POSTs a manual run (202 at once), then re-renders the server page every few seconds while `running` is true.
 * Polling pauses while the browser tab is hidden and refreshes once when it is shown again.
 */
export function AutomationRunButtons({ running, runningAction = null }: AutomationRunButtonsProps) {
  const router = useRouter();
  const toast = useAdminToast();
  const redirectToLogin = useRedirectOnUnauthorized();
  const [pending, setPending] = useState<RunAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const noteId = useId();

  useEffect(() => {
    if (!running) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const stop = () => {
      clearInterval(timer);
      timer = undefined;
    };
    const startPolling = () => {
      if (timer === undefined) timer = setInterval(() => router.refresh(), RUN_STATUS_POLL_MS);
    };
    const onVisibilityChange = () => {
      if (document.hidden) return stop();
      router.refresh();
      startPolling();
    };
    if (!document.hidden) startPolling();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [running, router]);

  const start = async (action: RunAction) => {
    setPending(action);
    setError(null);
    try {
      await request(action);
      toast.success(RUN_STARTED_MESSAGE);
    } catch (failure) {
      if (redirectToLogin(failure)) return;
      setError(describeApiFailure(failure).message);
    } finally {
      setPending(null);
    }
    // A 409 also means a run is going: refreshing shows it and starts the polling.
    router.refresh();
  };

  const busy = running || pending !== null;
  const label = (action: RunAction, idle: string) => (pending === action || (running && runningAction === action) ? RUNNING_LABEL : idle);
  return (
    <div>
      <div className={styles.btnGroup}>
        <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} disabled={busy} onClick={() => void start('apply')}>
          {label('apply', RUN_NOW_LABEL)}
        </button>
        <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} disabled={busy} onClick={() => void start('dry')}>
          {label('dry', DRY_RUN_LABEL)}
        </button>
        <button
          type="button"
          className={`${styles.btn} ${styles.btnSecondary}`}
          disabled={busy}
          aria-describedby={noteId}
          onClick={() => void start('daily')}
        >
          {label('daily', DAILY_RUN_LABEL)}
        </button>
      </div>
      <p id={noteId} className={`${styles.hint} ${alertStyles.note}`}>
        {DAILY_RUN_NOTE}
      </p>
      <FormError message={error} />
      <StatusMessage>{running ? RUNNING_LABEL : ''}</StatusMessage>
    </div>
  );
}
