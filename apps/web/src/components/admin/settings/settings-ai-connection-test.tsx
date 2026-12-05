'use client';

import { useState } from 'react';
import type { AiStatusDto } from '@under30ss/shared';
import { useRedirectOnUnauthorized } from '@/hooks/admin/use-redirect-on-unauthorized';
import { aiApiUrl } from '@/lib/ai/ai-api-urls';
import { apiFetch } from '@/lib/api-client-browser';
import { useAiJob } from '@/lib/ai/use-ai-job';
import styles from '../admin.module.css';
import { AI_FEATURE_LABELS, formatDuration } from '../ai/ai-copy';
import { AiJobProgress } from '../ai/ai-job-progress';
import { describeApiFailure } from '../describe-api-failure';
import { FormError } from '../field-error';
import { StatusMessage } from '../save-status-text';

const SAVED_ONLY_HINT = 'Chỉ kiểm tra cài đặt đã lưu. Thay đổi chưa bấm Lưu chưa được tính.';
const NOT_CHECKED = 'Bấm kiểm tra để xem máy chạy AI có hoạt động không.';

const workerText = (status: AiStatusDto | null): string => {
  if (!status) return NOT_CHECKED;
  if (!status.workerConfigured) return 'Chưa cấu hình máy chạy AI.';
  if (!status.worker) return 'Máy chạy AI không trả lời.';
  const version = status.worker.codexVersion ? `, phiên bản ${status.worker.codexVersion}` : '';
  return `Máy chạy AI đang hoạt động${version} (đang chạy ${status.worker.running}/${status.worker.maxConcurrent}).`;
};

export function SettingsAiConnectionTest() {
  const redirectToLogin = useRedirectOnUnauthorized();
  const [status, setStatus] = useState<AiStatusDto | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const ai = useAiJob('connectionTest');

  const run = () => {
    setStatusError(null);
    apiFetch<AiStatusDto>(aiApiUrl.status).then(setStatus, (failure: unknown) => {
      if (!redirectToLogin(failure)) setStatusError(describeApiFailure(failure).message);
    });
    void ai.start();
  };

  const success = ai.job ? `Kết nối được: model ${ai.job.model}, ${formatDuration(ai.job.durationMs ?? 0)}` : '';
  return (
    <div>
      <StatusMessage>{workerText(status)}</StatusMessage>
      <FormError message={statusError} />
      <AiJobProgress ai={ai} label={AI_FEATURE_LABELS.connectionTest} onStart={run} doneMessage={success} />
      <p className={styles.hint}>{SAVED_ONLY_HINT}</p>
    </div>
  );
}
