'use client';

import Link from 'next/link';
import { useId } from 'react';
import type { AiJobDto, AiPromptFeature, AiStatusDto } from '@under30ss/shared';
import { useAiJob, type AiJobStartBody } from '@/lib/ai/use-ai-job';
import styles from '../admin.module.css';
import { AI_DISABLED_REASON, AI_SETTINGS_HREF, AI_SETTINGS_LINK_LABEL } from './ai-copy';
import { AiJobProgress } from './ai-job-progress';

interface AiRunButtonProps {
  feature: AiPromptFeature;
  label: string;
  /** null when the status could not be read; the button is then disabled with that reason. */
  aiStatus: AiStatusDto | null;
  body?: AiJobStartBody;
  onDone?: (job: AiJobDto) => void;
  /** Replaces the generic "done" line, e.g. with what the caller did with the result. */
  doneMessage?: string;
  /** Runs before each new start, e.g. to clear notes about the previous result. */
  onStart?: () => void;
  /** Holds the start button for a moment (e.g. photos still uploading), shown as its description. */
  blockedReason?: string | undefined;
}

/** Why the feature cannot run now; null when it can. */
export const aiDisabledReason = (feature: AiPromptFeature, aiStatus: AiStatusDto | null): string | null => {
  if (!aiStatus) return AI_DISABLED_REASON.unknown;
  if (!aiStatus.hasApiKey) return AI_DISABLED_REASON.noKey;
  if (!aiStatus.workerConfigured) return AI_DISABLED_REASON.noWorker;
  if (!aiStatus.features[feature]) return AI_DISABLED_REASON.featureOff;
  return null;
};

/** One in-place button: run, wait in the queue, watch progress, cancel, retry. Job state lives in `useAiJob`. */
export function AiRunButton({ feature, label, aiStatus, body, onDone, doneMessage, onStart, blockedReason }: AiRunButtonProps) {
  const ai = useAiJob(feature, onDone ? { onDone } : {});
  const hintId = useId();
  const reason = aiDisabledReason(feature, aiStatus);

  if (reason) {
    return (
      <div className={styles.btnGroup}>
        <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} disabled aria-describedby={hintId}>
          {label}
        </button>
        <span id={hintId} className={styles.hint}>
          {reason}
          {aiStatus ? (
            <>
              {' '}
              <Link href={AI_SETTINGS_HREF}>{AI_SETTINGS_LINK_LABEL}</Link>
            </>
          ) : null}
        </span>
      </div>
    );
  }
  return <AiJobProgress ai={ai} label={label} onStart={() => {
        onStart?.();
        void ai.start(body);
      }} blockedReason={blockedReason} {...(doneMessage !== undefined ? { doneMessage } : {})} />;
}
