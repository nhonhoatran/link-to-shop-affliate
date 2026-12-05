import Link from 'next/link';
import type { PosterReviewDto } from '@under30ss/shared';
import type { SaveStatus } from '@/hooks/admin/use-outfit-actions';
import { ADMIN_PATHS } from '@/lib/admin-paths';
import styles from '../admin.module.css';
import editorStyles from '../admin-editor.module.css';
import { FormError } from '../field-error';
import { SaveStatusText, StatusMessage } from '../save-status-text';
import {
  AI_IMPORT_BACK_LABEL,
  APPLY_LABEL,
  APPLY_PENDING_LABEL,
  LOCKED_DONE,
  LOCKED_PENDING,
  OPEN_COLLECTION_LABEL,
  OPEN_OUTFIT_LABEL,
  RETRY_APPLY_LABEL,
  SAVE_LABEL,
  SOURCE_GONE,
} from './ai-import-copy';

const BLOCKED_ID = 'poster-apply-blocked';

interface PosterReviewToolbarProps {
  filename: string;
  review: PosterReviewDto;
  dirty: boolean;
  status: SaveStatus;
  applying: boolean;
  /** The poster image is gone: the draft can be read but not turned into a website draft. */
  sourceMissing: boolean;
  onSave: () => void;
  onApply: () => void;
}

export function PosterReviewToolbar({ filename, review, dirty, status, applying, sourceMissing, onSave, onApply }: PosterReviewToolbarProps) {
  const secondary = `${styles.btn} ${styles.btnSecondary}`;
  const receipt = review.receipt;
  const done = review.locked && receipt?.status === 'complete';
  const busy = status === 'saving' || applying;
  const outfitPath = receipt?.adminOutfitPath ?? null;
  const collectionPath = receipt?.adminCollectionPath ?? null;

  return (
    <>
      <div className={styles.toolbar}>
        <h1 className={`${styles.title} ${editorStyles.heading}`}>{filename}</h1>
        <Link href={ADMIN_PATHS.aiImport} className={secondary}>
          {AI_IMPORT_BACK_LABEL}
        </Link>
      </div>
      <div className={`${styles.btnGroup} ${editorStyles.actionsBar}`} data-editor-actions>
        <SaveStatusText status={status} dirty={dirty} />
        {done ? (
          <>
            {outfitPath ? <Link href={outfitPath} className={`${styles.btn} ${styles.btnPrimary}`}>{OPEN_OUTFIT_LABEL}</Link> : null}
            {collectionPath ? <Link href={collectionPath} className={secondary}>{OPEN_COLLECTION_LABEL}</Link> : null}
          </>
        ) : (
          <>
            {review.locked ? null : (
              <button type="button" className={secondary} disabled={busy} onClick={onSave}>
                {SAVE_LABEL}
              </button>
            )}
            <button
              type="button"
              className={`${styles.btn} ${styles.btnPrimary}`}
              disabled={busy || sourceMissing}
              aria-describedby={sourceMissing ? BLOCKED_ID : undefined}
              onClick={onApply}
            >
              {applying ? APPLY_PENDING_LABEL : review.locked ? RETRY_APPLY_LABEL : APPLY_LABEL}
            </button>
            {sourceMissing ? (
              <span id={BLOCKED_ID} className={styles.hint}>
                {SOURCE_GONE}
              </span>
            ) : null}
          </>
        )}
      </div>
      {done ? <StatusMessage>{LOCKED_DONE}</StatusMessage> : null}
      {review.locked && !done ? (
        <FormError tone="warning" message={[LOCKED_PENDING, receipt?.error].filter(Boolean).join(' ')} />
      ) : null}
      {!review.locked && receipt?.status === 'failed' ? <FormError message={receipt.error} /> : null}
    </>
  );
}
