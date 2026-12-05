'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { AiFeature, AiJobDto, AiJobStatus } from '@under30ss/shared';
import { formatAdminDate } from '@/lib/format-admin-date';
import { useRedirectOnUnauthorized } from '@/hooks/admin/use-redirect-on-unauthorized';
import { aiApiUrl } from '@/lib/ai/ai-api-urls';
import { apiFetch } from '@/lib/api-client-browser';
import styles from '../admin.module.css';
import { ConfirmDialog } from '../confirm-dialog';
import { describeApiFailure } from '../describe-api-failure';
import { FormError } from '../field-error';
import { StatusMessage } from '../save-status-text';
import { useAdminToast } from '../shell/use-admin-toast';
import { AI_FEATURE_LABELS } from './ai-copy';

type Action = 'cancel' | 'retry';

const COPY: Record<Action, { button: string; pending: string; title: string; message: string; confirm: string; done: string; stale: string }> = {
  cancel: {
    button: 'Huỷ',
    pending: 'Đang huỷ…',
    title: 'Huỷ lần chạy AI',
    message: 'Lần chạy này sẽ dừng lại. Kết quả đang làm dở sẽ không được lưu.',
    confirm: 'Huỷ lần chạy',
    done: 'Đã huỷ lần chạy AI',
    stale: 'Lần chạy này vừa đổi trạng thái, không cần huỷ nữa',
  },
  retry: {
    button: 'Chạy lại',
    pending: 'Đang gửi…',
    title: 'Chạy lại AI',
    message: 'Hệ thống sẽ tạo một lần chạy mới với cùng yêu cầu.',
    confirm: 'Chạy lại',
    done: 'Đã xếp lần chạy mới vào hàng',
    stale: 'Lần chạy này vừa đổi trạng thái, không cần chạy lại nữa',
  },
};

const OK_STATUSES: Record<Action, AiJobStatus[]> = {
  cancel: ['cancelled'],
  retry: ['pending', 'running', 'done'],
};

const actionOf = (status: AiJobStatus): Action | null =>
  status === 'pending' || status === 'running' ? 'cancel' : status === 'failed' || status === 'cancelled' ? 'retry' : null;

interface AiJobRowActionsProps {
  id: string;
  feature: AiFeature;
  status: AiJobStatus;
  createdAt: string;
  timeZone: string;
}

export function AiJobRowActions({ id, feature, status, createdAt, timeZone }: AiJobRowActionsProps) {
  const router = useRouter();
  const toast = useAdminToast();
  const redirectToLogin = useRedirectOnUnauthorized();
  const [confirming, setConfirming] = useState<Action | null>(null);
  const [staleNotice, setStaleNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const action = actionOf(status);

  // An auto-refresh can change the status while the dialog is open; never turn it into the other action.
  useEffect(() => {
    if (confirming && confirming !== action) {
      setStaleNotice(COPY[confirming].stale);
      setConfirming(null);
    }
  }, [confirming, action]);

  if (!action) return staleNotice ? <StatusMessage>{staleNotice}</StatusMessage> : null;
  const copy = COPY[action];

  const run = async () => {
    setConfirming(null);
    setStaleNotice(null);
    setError(null);
    setPending(true);
    try {
      const url = action === 'cancel' ? aiApiUrl.cancel(id) : aiApiUrl.retry(id);
      const job = await apiFetch<AiJobDto>(url, { method: 'POST', json: {} });
      if (OK_STATUSES[action].includes(job.status)) toast.success(copy.done);
      else setStaleNotice(copy.stale);
      router.refresh();
    } catch (failure) {
      if (!redirectToLogin(failure)) setError(describeApiFailure(failure).message);
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <div className={styles.btnGroup}>
        <button
          type="button"
          className={`${styles.btn} ${styles.btnSecondary}`}
          disabled={pending}
          aria-label={`${copy.button}: ${AI_FEATURE_LABELS[feature]} lúc ${formatAdminDate(createdAt, timeZone, true)}`}
          onClick={() => {
            setStaleNotice(null);
            setConfirming(action);
          }}
        >
          {pending ? copy.pending : copy.button}
        </button>
      </div>
      <FormError message={error} />
      <StatusMessage>{staleNotice}</StatusMessage>
      <ConfirmDialog
        open={confirming === action}
        title={copy.title}
        message={copy.message}
        confirmLabel={copy.confirm}
        cancelLabel="Giữ lại"
        onCancel={() => setConfirming(null)}
        onConfirm={() => void run()}
      />
    </>
  );
}
