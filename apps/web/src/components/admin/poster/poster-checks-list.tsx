import type { PosterCheck } from '@/lib/poster/poster-checks';
import adminStyles from '../admin.module.css';
import { StatusTag } from '../field-error';
import { POSTER_BLOCK_TAG, POSTER_NO_PROBLEMS, POSTER_WARNING_TAG } from './poster-copy';
import styles from './poster.module.css';

/** Pre-export checks: blocking errors and warnings, each with a plain-language explanation. */
export function PosterChecksList({ checks }: { checks: readonly PosterCheck[] }) {
  if (checks.length === 0) return <p className={adminStyles.hint}>{POSTER_NO_PROBLEMS}</p>;
  return (
    <ul className={styles.checkList}>
      {checks.map((check) => (
        <li key={check.id} className={styles.checkRow}>
          <StatusTag tone={check.severity}>{check.severity === 'error' ? POSTER_BLOCK_TAG : POSTER_WARNING_TAG}</StatusTag>
          <span className={styles.checkMessage}>{check.message}</span>
        </li>
      ))}
    </ul>
  );
}
