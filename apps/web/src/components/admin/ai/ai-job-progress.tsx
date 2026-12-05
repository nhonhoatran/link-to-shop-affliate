import { useId } from 'react';
import type { AiJobState } from '@/lib/ai/use-ai-job';
import styles from '../admin.module.css';
import { FormError } from '../field-error';
import { StatusMessage } from '../save-status-text';
import {
  AI_CANCEL_LABEL,
  AI_CANCELLED_MESSAGE,
  AI_DONE_MESSAGE,
  AI_RETRY_LABEL,
  AI_WAIT_REASON_TEXT,
  pendingLabel,
  runningLabel,
} from './ai-copy';

interface AiJobProgressProps {
  ai: AiJobState;
  label: string;
  onStart: () => void;
  doneMessage?: string;
  /** Start is held while this is set; the text describes the button. */
  blockedReason?: string | undefined;
}

const secondary = `${styles.btn} ${styles.btnSecondary}`;

/** Run / queue / progress / cancel / retry controls shared by every place that starts an AI job. */
export function AiJobProgress({ ai, label, onStart, doneMessage = AI_DONE_MESSAGE, blockedReason }: AiJobProgressProps) {
  const blockedId = useId();
  if (ai.status === 'failed') {
    return (
      <div>
        <FormError message={ai.error} />
        <div className={styles.btnGroup}>
          <button type="button" className={secondary} disabled={ai.requesting} onClick={() => void ai.retry()}>
            {AI_RETRY_LABEL}
          </button>
        </div>
      </div>
    );
  }

  const waiting = ai.status === 'pending' || ai.status === 'running';
  const live =
    ai.status === 'pending' && ai.waitReason
      ? AI_WAIT_REASON_TEXT[ai.waitReason]
      : ai.status === 'done'
        ? doneMessage
        : ai.status === 'cancelled'
          ? AI_CANCELLED_MESSAGE
          : '';
  return (
    <div>
      <FormError message={ai.error} />
      <div className={styles.btnGroup}>
        <button
          type="button"
          className={secondary}
          disabled={waiting || ai.requesting || Boolean(blockedReason)}
          aria-describedby={blockedReason ? blockedId : undefined}
          onClick={onStart}
        >
          {ai.status === 'pending' ? pendingLabel(ai.queuePosition) : ai.status === 'running' ? runningLabel(ai.elapsedMs) : label}
        </button>
        {blockedReason && !waiting ? (
          <span id={blockedId} className={styles.hint}>
            {blockedReason}
          </span>
        ) : null}
        {waiting ? (
          <button type="button" className={secondary} disabled={ai.requesting} onClick={() => void ai.cancel()}>
            {AI_CANCEL_LABEL}
          </button>
        ) : null}
      </div>
      <StatusMessage>{live}</StatusMessage>
    </div>
  );
}
