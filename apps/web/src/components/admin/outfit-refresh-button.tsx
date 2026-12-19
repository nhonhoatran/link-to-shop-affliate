'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useTransition } from 'react';
import { API_PATHS, apiUrl, type StartedRunResponse, type SyncRunDto } from '@under30ss/shared';
import { useRedirectOnUnauthorized } from '@/hooks/admin/use-redirect-on-unauthorized';
import { apiFetch } from '@/lib/api-client-browser';
import styles from './admin.module.css';
import { describeApiFailure } from './describe-api-failure';
import { useAdminToast } from './shell/use-admin-toast';

const POLL_MS = 2000;
const WAIT_LIMIT_MS = 300000;

export function OutfitRefreshButton() {
  const router = useRouter();
  const toast = useAdminToast();
  const redirectUnauthorized = useRedirectOnUnauthorized();
  const [pending, startTransition] = useTransition();
  const active = useRef<AbortController | null>(null);

  useEffect(() => () => active.current?.abort(), []);

  function refresh() {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    startTransition(async () => {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(WAIT_LIMIT_MS)]);
      try {
        const { runId } = await apiFetch<StartedRunResponse>(API_PATHS.admin.automationSyncRuns, {
          method: 'POST',
          json: { apply: true },
          signal,
        });
        while (!signal.aborted) {
          const run = await apiFetch<SyncRunDto>(apiUrl.adminSyncRun(runId), { signal });
          if (run.status === 'running') {
            await new Promise((resolve) => setTimeout(resolve, POLL_MS));
            continue;
          }
          if (controller.signal.aborted) return;
          router.refresh();
          const counts = run.tabs.outfit;
          if (run.status === 'ok' && counts) {
            toast.success(`Đã đồng bộ outfit. Tạo mới ${counts.create}, cập nhật ${counts.update}, bỏ qua ${counts.skip}.`);
          } else if (run.status === 'partial') {
            toast.error(`Đã đồng bộ một phần. Có ${run.issueCount} vấn đề cần kiểm tra trên Sheet.`);
          } else {
            toast.error(run.error || 'Không thể đồng bộ outfit từ Google Sheet.');
          }
          return;
        }
        signal.throwIfAborted();
      } catch (error) {
        if (controller.signal.aborted || redirectUnauthorized(error)) return;
        toast.error(signal.aborted ? 'Hết thời gian chờ. Hãy tải lại trang để kiểm tra kết quả.' : describeApiFailure(error).message);
      } finally {
        active.current = null;
      }
    });
  }

  return (
    <button
      type="button"
      className={`${styles.btn} ${styles.btnPrimary}`}
      title="Đồng bộ ngay từ Google Sheet"
      disabled={pending}
      aria-busy={pending}
      onClick={refresh}
    >
      {pending ? 'Đang đồng bộ…' : 'Làm mới'}
    </button>
  );
}
