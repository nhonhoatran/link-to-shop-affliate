'use client';

import { useState } from 'react';
import { outfitOpsUrl, type OutfitOpsDto } from '@under30ss/shared';
import { useRedirectOnUnauthorized } from '@/hooks/admin/use-redirect-on-unauthorized';
import { apiFetch } from '@/lib/api-client-browser';
import { formatAdminDate } from '@/lib/format-admin-date';
import { countLinkCheckItems } from '@/lib/ops/ops-facts';
import adminStyles from '../admin.module.css';
import { describeApiFailure } from '../describe-api-failure';
import { FormError } from '../field-error';
import { StatusMessage } from '../save-status-text';
import {
  LINK_CHECK_DONE_MESSAGE,
  LINK_CHECK_NEVER,
  LINK_CHECK_PAGE_LABELS,
  LINK_CHECK_PENDING_LABEL,
  LINK_CHECK_RUN_LABEL,
  LINK_CHECK_UNVERIFIED_NOTE,
} from './ops-copy';
import { OpsLinkCheckTable } from './ops-link-check-table';
import styles from './ops.module.css';

interface OpsLinkCheckProps {
  outfitId: string;
  linkCheck: OutfitOpsDto['linkCheck'];
  timeZone: string;
  onChange: (ops: OutfitOpsDto) => void;
}

/** Last destination check of the outfit plus the button that runs a new one. Never ticks a milestone. */
export function OpsLinkCheck({ outfitId, linkCheck, timeZone, onChange }: OpsLinkCheckProps) {
  const redirectToLogin = useRedirectOnUnauthorized();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const run = async () => {
    setPending(true);
    setError(null);
    setDone(false);
    try {
      onChange(await apiFetch<OutfitOpsDto>(outfitOpsUrl.linkCheck(outfitId), { method: 'POST', json: {} }));
      setDone(true);
    } catch (failure) {
      if (!redirectToLogin(failure)) setError(describeApiFailure(failure).message);
    } finally {
      setPending(false);
    }
  };

  const counts = linkCheck ? countLinkCheckItems(linkCheck) : undefined;
  return (
    <div className={styles.linkCheck}>
      {linkCheck && counts ? (
        <p className={`${adminStyles.hint} ${styles.stepText}`}>
          Lần kiểm gần nhất <time dateTime={linkCheck.checkedAt}>{formatAdminDate(linkCheck.checkedAt, timeZone, true)}</time>:{' '}
          {LINK_CHECK_PAGE_LABELS[linkCheck.page.status]}
          {linkCheck.page.httpStatus !== undefined ? ` (${linkCheck.page.httpStatus})` : ''}; món: {counts.ok} mở được,{' '}
          {counts.error} lỗi, {counts.unverified} chưa xác minh.
        </p>
      ) : (
        <p className={`${adminStyles.hint} ${styles.stepText}`}>{LINK_CHECK_NEVER}</p>
      )}
      <FormError message={error} />
      <div className={adminStyles.btnGroup}>
        <button type="button" className={`${adminStyles.btn} ${adminStyles.btnSecondary}`} disabled={pending} onClick={() => void run()}>
          {pending ? LINK_CHECK_PENDING_LABEL : LINK_CHECK_RUN_LABEL}
        </button>
      </div>
      <StatusMessage>{done ? LINK_CHECK_DONE_MESSAGE : ''}</StatusMessage>
      {linkCheck ? <OpsLinkCheckTable linkCheck={linkCheck} /> : null}
      {counts && counts.unverified > 0 ? <p className={`${adminStyles.hint} ${styles.stepText}`}>{LINK_CHECK_UNVERIFIED_NOTE}</p> : null}
    </div>
  );
}
