'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  PRODUCT_IMAGE_API_PATHS,
  type DriveConnectionDto,
  type LatestProductImageRunResponse,
  type ProductImageRunDto,
  type StartedRunResponse,
} from '@under30ss/shared';
import { useRedirectOnUnauthorized } from '@/hooks/admin/use-redirect-on-unauthorized';
import { DRIVE_SETTINGS_HREF } from '@/lib/admin-paths';
import { apiFetch } from '@/lib/api-client-browser';
import { formatAdminDate } from '@/lib/format-admin-date';
import styles from '../admin.module.css';
import { AdminPanel } from '../admin-panel';
import { describeApiFailure } from '../describe-api-failure';
import { FormError } from '../field-error';
import { StatusMessage } from '../save-status-text';
import { describeRunProgress, describeRunResult, POLL_LOST_MESSAGE } from './product-image-copy';
import { ProductImageResults } from './product-image-results';
import productStyles from './products.module.css';

const POLL_MS = 2000;
const MAX_POLL_FAILURES = 5;

interface ProductImageDrivePanelProps {
  connection: DriveConnectionDto;
  initialRun: ProductImageRunDto | null;
  timeZone: string;
}

const loadLatest = (signal?: AbortSignal) =>
  apiFetch<LatestProductImageRunResponse>(PRODUCT_IMAGE_API_PATHS.latestRun, signal ? { signal } : {});

export function ProductImageDrivePanel({ connection, initialRun, timeZone }: ProductImageDrivePanelProps) {
  const router = useRouter();
  const redirectToLogin = useRedirectOnUnauthorized();
  const [run, setRun] = useState(initialRun);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [polling, setPolling] = useState(true);
  const running = run?.status === 'running';

  const show = useCallback(
    (latest: ProductImageRunDto | null) => {
      setRun(latest);
      // Google may have refused the sign-in during the run; the refresh brings the reconnect button.
      if (latest?.status === 'failed') router.refresh();
    },
    [router],
  );

  useEffect(() => {
    if (!running || !polling) return;
    const controller = new AbortController();
    let failures = 0;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const { run: latest } = await loadLatest(controller.signal);
        if (controller.signal.aborted) return;
        failures = 0;
        show(latest);
        if (latest?.status !== 'running') return;
      } catch (failure) {
        if (controller.signal.aborted || redirectToLogin(failure)) return;
        failures += 1;
        if (failures >= MAX_POLL_FAILURES) {
          setPolling(false);
          setError(POLL_LOST_MESSAGE);
          return;
        }
      }
      timer = setTimeout(() => void poll(), POLL_MS);
    };
    timer = setTimeout(() => void poll(), POLL_MS);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [running, polling, redirectToLogin, show]);

  const start = async () => {
    setStarting(true);
    setError(null);
    let refusal: unknown = null;
    try {
      await apiFetch<StartedRunResponse>(PRODUCT_IMAGE_API_PATHS.runs, { method: 'POST' });
    } catch (failure) {
      if (redirectToLogin(failure)) return;
      refusal = failure;
    }
    try {
      // Also after a refusal: the run may have been started from another tab, or the answer got lost.
      const { run: latest } = await loadLatest();
      show(latest);
      setPolling(true);
      if (refusal && latest?.status !== 'running') {
        setError(describeApiFailure(refusal).message);
        router.refresh();
      }
    } catch (failure) {
      if (redirectToLogin(failure)) return;
      setError(refusal ? describeApiFailure(refusal).message : POLL_LOST_MESSAGE);
    } finally {
      setStarting(false);
    }
  };

  const busy = starting || running;
  const action = connection.connected ? (
    <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} disabled={busy} aria-busy={busy} onClick={() => void start()}>
      {busy ? 'Đang lưu ảnh…' : 'Lưu ảnh lên Drive'}
    </button>
  ) : (
    <Link href={DRIVE_SETTINGS_HREF} className={`${styles.btn} ${styles.btnPrimary}`}>
      {connection.needsReconnect ? 'Kết nối lại Google Drive' : 'Kết nối Google Drive'}
    </Link>
  );

  return (
    <div className={productStyles.imagePanel}>
      <AdminPanel id="product-images" title="Ảnh sản phẩm trên Google Drive" actions={action}>
        <FormError message={error ?? (run?.status === 'failed' ? run.error : null)} />
        {connection.folder && connection.connected ? (
          <p className={styles.hint}>
            Lấy ảnh trong Sheet, lưu ảnh còn thiếu vào thư mục{' '}
            <a href={connection.folder.url} target="_blank" rel="noopener noreferrer">{connection.folder.name}</a>. Ảnh đã có trên Drive không bị ghi đè.
          </p>
        ) : (
          <p className={styles.hint}>
            {connection.needsReconnect ? 'Google không còn nhận kết nối cũ, cần đăng nhập lại.' : 'Cần kết nối Google Drive một lần trước khi lưu ảnh.'}
          </p>
        )}
        {running && run.total > 0 ? (
          <progress className={productStyles.progress} max={run.total} value={run.done} aria-label="Tiến độ lưu ảnh" />
        ) : null}
        <StatusMessage>{run ? (running ? describeRunProgress(run) : describeRunResult(run)) : ''}</StatusMessage>
        {run && !running ? (
          <>
            <p className={styles.hint}>
              Lần chạy gần nhất: {formatAdminDate(run.startedAt, timeZone, true)}
              {run.startedBy ? `, bởi ${run.startedBy}` : ''}
              {run.folder ? (
                <>
                  , vào thư mục <a href={run.folder.url} target="_blank" rel="noopener noreferrer">{run.folder.name}</a>
                </>
              ) : null}
            </p>
            <ProductImageResults results={run.results} />
          </>
        ) : null}
      </AdminPanel>
    </div>
  );
}
