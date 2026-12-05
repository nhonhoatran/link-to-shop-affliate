'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { opsContentSchema, outfitOpsUrl, type AiStatusDto, type OutfitOpsDto } from '@under30ss/shared';
import { useFormSubmit } from '@/hooks/admin/use-form-submit';
import type { SaveStatus } from '@/hooks/admin/use-outfit-actions';
import { useSaveShortcut } from '@/hooks/admin/use-save-shortcut';
import { useUnsavedChangesGuard } from '@/hooks/admin/use-unsaved-changes-guard';
import { apiFetch } from '@/lib/api-client-browser';
import { applyTikTokUrlChange } from '@/lib/ops/apply-tiktok-url-change';
import {
  buildHandoffNoteTemplate,
  buildPinnedCommentSuggestion,
  toContentValues,
  type HandoffItem,
  type OpsContentValues,
} from '@/lib/ops/ops-notices';
import styles from '../admin.module.css';
import formStyles from '../admin-form.module.css';
import { AdminFormField } from '../admin-form-field';
import { AdminPanel } from '../admin-panel';
import { ConfirmDialog } from '../confirm-dialog';
import { FormError } from '../field-error';
import { SaveStatusText } from '../save-status-text';
import { useAdminToast } from '../shell/use-admin-toast';
import { OpsAiContentButton } from './ops-ai-content-button';
import { OPS_CONTENT_SAVED_MESSAGE, OPS_CONTENT_TITLE, SUGGEST_PINNED_LABEL, SUGGEST_PINNED_NEEDS_NUMBER } from './ops-copy';

interface OpsContentFormProps {
  outfitId: string;
  outfitTitle: string;
  number?: number | undefined;
  items: readonly HandoffItem[];
  ops: OutfitOpsDto;
  /** Public origin without a trailing slash, for the pinned comment suggestion. */
  siteUrl: string;
  /** Today (YYYY-MM-DD) in the admin time zone; fills the post date when the TikTok link is first entered. */
  today: string;
  aiStatus: AiStatusDto | null;
  onSaved: (ops: OutfitOpsDto) => void;
}

const SUGGEST_PINNED_REASON_ID = 'ops-pinned-suggest-reason';

const snapshotOf = (values: OpsContentValues): string => JSON.stringify(values);

export function OpsContentForm({ outfitId, outfitTitle, number, items, ops, siteUrl, today, aiStatus, onSaved }: OpsContentFormProps) {
  const router = useRouter();
  const toast = useAdminToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState<OpsContentValues>(() => toContentValues(ops.content));
  const [saved, setSaved] = useState(() => snapshotOf(values));
  const [everSaved, setEverSaved] = useState(false);
  const { pending, formError, fieldErrors, handle } = useFormSubmit();

  const dirty = snapshotOf(values) !== saved;
  const guard = useUnsavedChangesGuard(dirty, (href) => router.push(href));
  useSaveShortcut(() => {
    if (!pending) formRef.current?.requestSubmit();
  });
  useEffect(() => {
    if (Object.keys(fieldErrors).length > 0) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [fieldErrors]);

  const patch = (change: Partial<OpsContentValues>) => setValues((current) => ({ ...current, ...change }));
  const pinnedSuggestion = buildPinnedCommentSuggestion(siteUrl, number);

  const suggestHandoff = () => {
    const template = buildHandoffNoteTemplate({ number, title: outfitTitle, steps: ops.steps, items });
    patch({ handoffNote: values.handoffNote.trim() ? `${values.handoffNote.trimEnd()}\n\n${template}` : template });
  };

  const onSubmit = handle(opsContentSchema, () => values, async (data) => {
    const next = await apiFetch<OutfitOpsDto>(outfitOpsUrl.content(outfitId), { method: 'PUT', json: data });
    onSaved(next);
    setSaved(snapshotOf(values));
    setEverSaved(true);
    toast.success(OPS_CONTENT_SAVED_MESSAGE);
  });

  const failed = formError !== null || Object.keys(fieldErrors).length > 0;
  const saveStatus: SaveStatus = pending ? 'saving' : failed ? 'error' : everSaved ? 'saved' : 'idle';

  return (
    <AdminPanel id="ops-content" title={OPS_CONTENT_TITLE}>
      <form ref={formRef} onSubmit={onSubmit} noValidate>
        <FormError message={formError} />
        <AdminFormField id="ops-caption" label="Caption (có hook)" error={fieldErrors.caption}>
          {(control) => (
            <textarea {...control} rows={4} value={values.caption} maxLength={4000} onChange={(e) => patch({ caption: e.target.value })} />
          )}
        </AdminFormField>
        <AdminFormField id="ops-hashtags" label="Hashtag" error={fieldErrors.hashtags}>
          {(control) => (
            <input {...control} value={values.hashtags} maxLength={500} onChange={(e) => patch({ hashtags: e.target.value })} />
          )}
        </AdminFormField>
        <AdminFormField id="ops-pinned-comment" label="Comment ghim" error={fieldErrors.pinnedComment}>
          {(control) => (
            <textarea
              {...control}
              rows={2}
              value={values.pinnedComment}
              maxLength={500}
              onChange={(e) => patch({ pinnedComment: e.target.value })}
            />
          )}
        </AdminFormField>
        <div className={styles.btnGroup}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnSecondary}`}
            disabled={!pinnedSuggestion}
            aria-describedby={pinnedSuggestion ? undefined : SUGGEST_PINNED_REASON_ID}
            onClick={() => patch({ pinnedComment: pinnedSuggestion })}
          >
            {SUGGEST_PINNED_LABEL}
          </button>
          {pinnedSuggestion ? null : (
            <span id={SUGGEST_PINNED_REASON_ID} className={styles.hint}>
              {SUGGEST_PINNED_NEEDS_NUMBER}
            </span>
          )}
        </div>
        <OpsAiContentButton outfitId={outfitId} number={number} siteUrl={siteUrl} aiStatus={aiStatus} current={values} onApply={patch} />
        <AdminFormField id="ops-tiktok-url" label="Link TikTok" error={fieldErrors.tiktokUrl}>
          {(control) => (
            <input
              {...control}
              type="url"
              inputMode="url"
              value={values.tiktokUrl}
              maxLength={2048}
              onChange={(e) => setValues((current) => applyTikTokUrlChange(current, e.target.value, today))}
            />
          )}
        </AdminFormField>
        <AdminFormField id="ops-posted-at" label="Ngày đăng" error={fieldErrors.postedAt}>
          {(control) => (
            <input {...control} type="date" value={values.postedAt} onChange={(e) => patch({ postedAt: e.target.value })} />
          )}
        </AdminFormField>
        <AdminFormField id="ops-handoff" label="Ghi chú bàn giao" error={fieldErrors.handoffNote}>
          {(control) => (
            <textarea
              {...control}
              rows={8}
              value={values.handoffNote}
              maxLength={4000}
              onChange={(e) => patch({ handoffNote: e.target.value })}
            />
          )}
        </AdminFormField>
        <div className={styles.btnGroup}>
          <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={suggestHandoff}>
            Gợi ý khung ghi chú
          </button>
        </div>
        <div className={formStyles.formActions}>
          <SaveStatusText status={saveStatus} dirty={dirty} />
          <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={pending}>
            Lưu
          </button>
        </div>
      </form>
      <ConfirmDialog
        open={guard.pendingHref !== null}
        title="Rời trang khi chưa lưu?"
        message="Các thay đổi chưa lưu sẽ mất."
        confirmLabel="Rời trang"
        cancelLabel="Ở lại"
        danger
        onCancel={guard.cancelLeave}
        onConfirm={guard.confirmLeave}
      />
    </AdminPanel>
  );
}
