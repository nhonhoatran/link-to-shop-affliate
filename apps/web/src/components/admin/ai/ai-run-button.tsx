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
  aiStatus: AiStatusDto;
  body?: AiJobStartBody;
  onDone?: (job: AiJobDto) => void;
}

const disabledReason = (feature: AiPromptFeature, aiStatus: AiStatusDto): string | null => {
  if (!aiStatus.hasApiKey) return AI_DISABLED_REASON.noKey;
  if (!aiStatus.workerConfigured) return AI_DISABLED_REASON.noWorker;
  if (!aiStatus.features[feature]) return AI_DISABLED_REASON.featureOff;
  return null;
};

/** One in-place button: run, wait in the queue, watch progress, cancel, retry. Job state lives in `useAiJob`. */
export function AiRunButton({ feature, label, aiStatus, body, onDone }: AiRunButtonProps) {
  const ai = useAiJob(feature, onDone ? { onDone } : {});
  const hintId = useId();
  const reason = disabledReason(feature, aiStatus);

  if (reason) {
    return (
      <div className={styles.btnGroup}>
        <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} disabled aria-describedby={hintId}>
          {label}
        </button>
        <span id={hintId} className={styles.hint}>
          {reason} <Link href={AI_SETTINGS_HREF}>{AI_SETTINGS_LINK_LABEL}</Link>
        </span>
      </div>
    );
  }
  return <AiJobProgress ai={ai} label={label} onStart={() => void ai.start(body)} />;
}
