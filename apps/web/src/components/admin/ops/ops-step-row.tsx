import type { ReactNode } from 'react';
import type { OpsStepKey, OpsStepState } from '@under30ss/shared';
import { formatAdminDate } from '@/lib/format-admin-date';
import adminStyles from '../admin.module.css';
import listStyles from '../admin-list.module.css';
import {
  AUTO_CHECK_TITLE,
  IMAGE_CHECK_ITEMS,
  IMAGE_CHECK_TITLE,
  OPS_STEP_COPY,
  STEP_BUTTON_LABELS,
  STEP_DONE_BADGE,
  STEP_NOT_DONE_BADGE,
  stepButtonName,
} from './ops-copy';
import styles from './ops.module.css';

interface OpsStepRowProps {
  stepKey: OpsStepKey;
  state: OpsStepState | undefined;
  /** Why the step cannot be checked yet; undefined when it can. */
  lockedReason: string | undefined;
  pending: boolean;
  /** Another step is being saved. */
  busy: boolean;
  timeZone: string;
  /** Informative "Tự kiểm" lines; empty when there is nothing to compute. */
  facts: readonly string[];
  /** Extra tools at the end of the row (poster link, link check, AI image check). */
  children?: ReactNode;
  onToggle: () => void;
}

export function OpsStepRow({ stepKey, state, lockedReason, pending, busy, timeZone, facts, children, onToggle }: OpsStepRowProps) {
  const copy = OPS_STEP_COPY[stepKey];
  const done = state !== undefined;
  const reasonId = `ops-step-${stepKey}-reason`;
  const blocked = !done && lockedReason !== undefined;
  const buttonLabel = pending ? STEP_BUTTON_LABELS.saving : done ? STEP_BUTTON_LABELS.undo : STEP_BUTTON_LABELS.done;

  return (
    <li className={styles.step}>
      <div className={styles.stepHead}>
        <span className={styles.stepLabel}>
          {copy.label}
          <span className={`${listStyles.badge} ${done ? listStyles.badgeOk : ''}`}>{done ? STEP_DONE_BADGE : STEP_NOT_DONE_BADGE}</span>
        </span>
        <button
          type="button"
          className={`${adminStyles.btn} ${adminStyles.btnSecondary}`}
          disabled={busy || blocked}
          aria-label={stepButtonName(copy.label, buttonLabel)}
          aria-describedby={blocked ? reasonId : undefined}
          onClick={onToggle}
        >
          {buttonLabel}
        </button>
      </div>
      <p className={`${adminStyles.hint} ${styles.stepText}`}>{copy.hint}</p>
      {state ? (
        <p className={`${adminStyles.hint} ${styles.stepText}`}>
          {state.by} · <time dateTime={state.doneAt}>{formatAdminDate(state.doneAt, timeZone, true)}</time>
        </p>
      ) : null}
      {blocked ? (
        <span id={reasonId} className={adminStyles.hint}>
          {lockedReason}
        </span>
      ) : null}
      {facts.length > 0 ? (
        <div className={styles.facts}>
          <span className={styles.listCaption}>{AUTO_CHECK_TITLE}</span>
          <ul className={styles.bulletList}>
            {facts.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {stepKey === 'imagesApproved' && !done ? (
        <div className={styles.facts}>
          <span className={styles.listCaption}>{IMAGE_CHECK_TITLE}</span>
          <ul className={styles.bulletList}>
            {IMAGE_CHECK_ITEMS.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {children}
    </li>
  );
}
