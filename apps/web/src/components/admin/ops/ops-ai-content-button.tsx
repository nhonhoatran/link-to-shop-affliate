'use client';

import { useState } from 'react';
import type { AiJobDto, AiStatusDto } from '@under30ss/shared';
import { hasContentToReplace, toAiContentDraft, type AiContentDraft } from '@/lib/ops/apply-ai-content';
import { AiRunButton } from '../ai/ai-run-button';
import { ConfirmDialog } from '../confirm-dialog';
import { FormError } from '../field-error';
import {
  AI_CONTENT_APPLIED_MESSAGE,
  AI_CONTENT_BAD_RESULT,
  AI_CONTENT_CONFIRM,
  AI_CONTENT_FIELD_NAMES,
  AI_CONTENT_KEPT_MESSAGE,
  AI_CONTENT_LABEL,
  AI_CONTENT_NO_LINK,
  aiContentReviewNote,
  aiContentTooLongNote,
} from './ops-copy';
import styles from './ops.module.css';

interface OpsAiContentButtonProps {
  outfitId: string;
  number?: number | undefined;
  siteUrl: string;
  aiStatus: AiStatusDto | null;
  /** Current form values; decides whether applying the draft needs a confirmation. */
  current: AiContentDraft;
  onApply: (draft: Partial<AiContentDraft>) => void;
}

/** Fills caption, hashtags and pinned comment in the form without saving; asks before replacing text. */
export function OpsAiContentButton({ outfitId, number, siteUrl, aiStatus, current, onApply }: OpsAiContentButtonProps) {
  const [pendingDraft, setPendingDraft] = useState<Partial<AiContentDraft> | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [badResult, setBadResult] = useState(false);

  const reset = () => {
    setNotes([]);
    setMessage('');
    setBadResult(false);
  };

  const apply = (draft: Partial<AiContentDraft>) => {
    onApply(draft);
    setMessage(AI_CONTENT_APPLIED_MESSAGE);
  };

  const onDone = (job: AiJobDto) => {
    reset();
    const converted = toAiContentDraft(job.result, { siteUrl, number });
    if (!converted) {
      setBadResult(true);
      return;
    }
    setNotes([
      ...job.warnings,
      ...(converted.missingLink ? [AI_CONTENT_NO_LINK] : []),
      ...converted.overLimit.map(({ field, max }) => aiContentTooLongNote(AI_CONTENT_FIELD_NAMES[field], max)),
      ...converted.reviewReasons.map(aiContentReviewNote),
    ]);
    if (hasContentToReplace(current)) setPendingDraft(converted.draft);
    else apply(converted.draft);
  };

  return (
    <div className={styles.aiDraft}>
      <FormError message={badResult ? AI_CONTENT_BAD_RESULT : null} />
      <AiRunButton
        feature="content"
        label={AI_CONTENT_LABEL}
        aiStatus={aiStatus}
        body={{ outfitId }}
        onStart={reset}
        onDone={onDone}
        doneMessage={message}
      />
      {notes.map((note, index) => (
        <FormError key={index} tone="warning" message={note} />
      ))}
      <ConfirmDialog
        open={pendingDraft !== null}
        title={AI_CONTENT_CONFIRM.title}
        message={AI_CONTENT_CONFIRM.message}
        confirmLabel={AI_CONTENT_CONFIRM.confirmLabel}
        cancelLabel={AI_CONTENT_CONFIRM.cancelLabel}
        danger
        onCancel={() => {
          setPendingDraft(null);
          setNotes([]);
          setMessage(AI_CONTENT_KEPT_MESSAGE);
        }}
        onConfirm={() => {
          if (pendingDraft) apply(pendingDraft);
          setPendingDraft(null);
        }}
      />
    </div>
  );
}
