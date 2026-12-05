'use client';

import { useState } from 'react';
import type { AiJobDto, AiPromptFeature, AiStatusDto } from '@under30ss/shared';
import { AiRunButton } from '../ai/ai-run-button';
import { ConfirmDialog } from '../confirm-dialog';
import { FormError } from '../field-error';
import { AI_DRAFT_BAD_RESULT, AI_DRAFT_KEPT_MESSAGE, AI_DRAFT_REPLACE_LABELS } from './ops-copy';
import styles from './ops.module.css';

/** What to do with a finished job: the notes to show, whether it would overwrite text, and how to apply it. */
export interface AiDraftPlan {
  notes: string[];
  replacesText: boolean;
  apply: () => void;
}

interface OpsAiDraftControlProps {
  feature: AiPromptFeature;
  label: string;
  outfitId: string;
  aiStatus: AiStatusDto | null;
  /** Shown once the draft is in place. */
  appliedMessage: string;
  confirm: { title: string; message: string };
  /** null when the stored result cannot be read as this feature's draft. */
  plan: (job: AiJobDto) => AiDraftPlan | null;
  /** Placed between form fields rather than at the top of a panel. */
  inForm?: boolean;
}

/** Runs one AI draft for an outfit, shows its notes and asks before the draft replaces text already there. */
export function OpsAiDraftControl({ feature, label, outfitId, aiStatus, appliedMessage, confirm, plan, inForm = false }: OpsAiDraftControlProps) {
  const [pending, setPending] = useState<AiDraftPlan | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [badResult, setBadResult] = useState(false);

  const reset = () => {
    setNotes([]);
    setMessage('');
    setBadResult(false);
  };

  const apply = (draft: AiDraftPlan) => {
    draft.apply();
    setMessage(appliedMessage);
  };

  const onDone = (job: AiJobDto) => {
    reset();
    const next = plan(job);
    if (!next) {
      setBadResult(true);
      return;
    }
    setNotes(next.notes);
    if (next.replacesText) setPending(next);
    else apply(next);
  };

  return (
    <div className={inForm ? `${styles.aiDraft} ${styles.aiDraftInForm}` : styles.aiDraft}>
      <FormError message={badResult ? AI_DRAFT_BAD_RESULT : null} />
      <AiRunButton feature={feature} label={label} aiStatus={aiStatus} body={{ outfitId }} onStart={reset} onDone={onDone} doneMessage={message} />
      {notes.map((note, index) => (
        <FormError key={index} tone="warning" message={note} />
      ))}
      <ConfirmDialog
        open={pending !== null}
        title={confirm.title}
        message={confirm.message}
        confirmLabel={AI_DRAFT_REPLACE_LABELS.confirm}
        cancelLabel={AI_DRAFT_REPLACE_LABELS.cancel}
        danger
        onCancel={() => {
          setPending(null);
          setNotes([]);
          setMessage(AI_DRAFT_KEPT_MESSAGE);
        }}
        onConfirm={() => {
          if (pending) apply(pending);
          setPending(null);
        }}
      />
    </div>
  );
}
