'use client';

import { useState, type ReactNode } from 'react';
import {
  applyOpsStepChange,
  OPS_GATE_MESSAGES,
  OPS_STEP_KEYS,
  outfitOpsUrl,
  type OpsStepKey,
  type OutfitOpsDto,
  type OutfitStatus,
} from '@under30ss/shared';
import { useRedirectOnUnauthorized } from '@/hooks/admin/use-redirect-on-unauthorized';
import { apiFetch } from '@/lib/api-client-browser';
import { AdminPanel } from '../admin-panel';
import { ConfirmDialog } from '../confirm-dialog';
import { describeApiFailure } from '../describe-api-failure';
import { FormError } from '../field-error';
import { OPS_STEP_COPY } from './ops-copy';
import { OpsStepRow } from './ops-step-row';
import styles from './ops.module.css';

interface OpsStepsPanelProps {
  outfitId: string;
  status: OutfitStatus;
  ops: OutfitOpsDto;
  timeZone: string;
  onChange: (ops: OutfitOpsDto) => void;
  /** Automatic "Tự kiểm" lines per milestone. */
  facts: Record<OpsStepKey, string[]>;
  /** Tools rendered under a milestone, keyed by step. */
  extras?: Partial<Record<OpsStepKey, ReactNode>>;
}

// Only used to ask the shared gate rules "may this step be checked?"; the server stamps the real value.
const GATE_PROBE_STAMP = { doneAt: '1970-01-01T00:00:00.000Z', by: '' };

export function OpsStepsPanel({ outfitId, status, ops, timeZone, onChange, facts, extras = {} }: OpsStepsPanelProps) {
  const redirectToLogin = useRedirectOnUnauthorized();
  const [pendingKey, setPendingKey] = useState<OpsStepKey | null>(null);
  const [confirmKey, setConfirmKey] = useState<OpsStepKey | null>(null);
  const [error, setError] = useState<string | null>(null);

  const save = async (key: OpsStepKey, done: boolean) => {
    setPendingKey(key);
    setError(null);
    try {
      onChange(await apiFetch<OutfitOpsDto>(outfitOpsUrl.step(outfitId, key), { method: 'PUT', json: { done } }));
    } catch (failure) {
      if (!redirectToLogin(failure)) setError(describeApiFailure(failure).message);
    } finally {
      setPendingKey(null);
    }
  };

  const lockedReason = (key: OpsStepKey): string | undefined => {
    const change = applyOpsStepChange(ops.steps, key, true, { status, content: ops.content }, GATE_PROBE_STAMP);
    return change.ok ? undefined : OPS_GATE_MESSAGES[change.reason];
  };

  const laterDone = (key: OpsStepKey): string[] =>
    OPS_STEP_KEYS.slice(OPS_STEP_KEYS.indexOf(key) + 1)
      .filter((later) => ops.steps[later])
      .map((later) => OPS_STEP_COPY[later].label);

  const onToggle = (key: OpsStepKey) => {
    if (!ops.steps[key]) void save(key, true);
    else if (laterDone(key).length > 0) setConfirmKey(key);
    else void save(key, false);
  };

  const confirmCopy = confirmKey ? OPS_STEP_COPY[confirmKey] : undefined;
  return (
    <AdminPanel id="ops-steps" title="Tiến độ">
      <FormError message={error} />
      <ol className={styles.steps}>
        {OPS_STEP_KEYS.map((key) => (
          <OpsStepRow
            key={key}
            stepKey={key}
            state={ops.steps[key]}
            lockedReason={lockedReason(key)}
            pending={pendingKey === key}
            busy={pendingKey !== null}
            timeZone={timeZone}
            facts={facts[key]}
            onToggle={() => onToggle(key)}
          >
            {extras[key]}
          </OpsStepRow>
        ))}
      </ol>
      <ConfirmDialog
        open={confirmKey !== null}
        title="Bỏ đánh dấu mốc này?"
        message={
          confirmKey && confirmCopy
            ? `Bỏ "${confirmCopy.label}" cũng xoá các mốc sau: ${laterDone(confirmKey).join('; ')}.`
            : ''
        }
        confirmLabel="Bỏ đánh dấu"
        danger
        onCancel={() => setConfirmKey(null)}
        onConfirm={() => {
          const key = confirmKey;
          setConfirmKey(null);
          if (key) void save(key, false);
        }}
      />
    </AdminPanel>
  );
}
