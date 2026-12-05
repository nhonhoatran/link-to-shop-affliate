'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useRef, useState } from 'react';
import { AI_API_PATHS, type AiJobDto, type AiStatusDto } from '@under30ss/shared';
import { useRedirectOnUnauthorized } from '@/hooks/admin/use-redirect-on-unauthorized';
import { ApiError, apiFetch } from '@/lib/api-client-browser';
import { uploadAiAttachment } from '@/lib/ai/upload-ai-attachment';
import styles from '../admin.module.css';
import { aiDisabledReason } from '../ai/ai-run-button';
import { AI_SETTINGS_HREF, AI_SETTINGS_LINK_LABEL } from '../ai/ai-copy';
import { AdminPanel } from '../admin-panel';
import { describeApiFailure } from '../describe-api-failure';
import { FormError } from '../field-error';
import { MediaDropzone } from '../media-dropzone';
import { UPLOAD_HINT, UPLOAD_LABEL, UPLOAD_TITLE, uploadBatchLimit, uploadFileError, uploadSkipped } from './ai-import-copy';

interface PosterUploadPanelProps {
  /** null when the status could not be read; uploading is then off with that reason. */
  aiStatus: AiStatusDto | null;
  /** Posters accepted in one pick, from Settings › AI. */
  batchMax: number;
}

/** One file = one private attachment + one analysis job, sent one after another. */
const startPosterJob = async (file: File): Promise<AiJobDto> => {
  const attachment = await uploadAiAttachment(file);
  const { job } = await apiFetch<{ job: AiJobDto }>(AI_API_PATHS.jobs, {
    method: 'POST',
    json: { feature: 'posterImport', attachmentIds: [attachment.id] },
  });
  return job;
};

/** The API refuses new jobs for every file alike: a full queue (429) or a feature that is off or not set up (409). */
const refusesTheWholeBatch = (error: unknown): boolean => error instanceof ApiError && (error.status === 429 || error.status === 409);

export function PosterUploadPanel({ aiStatus, batchMax }: PosterUploadPanelProps) {
  const router = useRouter();
  const redirectToLogin = useRedirectOnUnauthorized();
  const reason = aiDisabledReason('posterImport', aiStatus);
  const [fileErrors, setFileErrors] = useState<string[]>([]);
  const [skipped, setSkipped] = useState<string[]>([]);
  const stopped = useRef(false);
  const wasBusy = useRef(false);

  // The dropzone reports busy for the whole pick: a new pick starts clean.
  const onBusyChange = useCallback((busy: boolean) => {
    if (busy && !wasBusy.current) {
      stopped.current = false;
      setFileErrors([]);
      setSkipped([]);
    }
    wasBusy.current = busy;
  }, []);

  // Never throws: the dropzone would keep only the last error, so failures are listed here per file.
  const upload = async (file: File): Promise<AiJobDto | null> => {
    if (stopped.current) {
      setSkipped((names) => [...names, file.name]);
      return null;
    }
    try {
      return await startPosterJob(file);
    } catch (error) {
      if (redirectToLogin(error) || refusesTheWholeBatch(error)) stopped.current = true;
      setFileErrors((list) => [...list, uploadFileError(file.name, describeApiFailure(error).message)]);
      return null;
    }
  };

  return (
    <AdminPanel id="poster-upload" title={UPLOAD_TITLE}>
      {reason ? (
        <p className={styles.hint}>
          {reason}{' '}
          {aiStatus ? <Link href={AI_SETTINGS_HREF}>{AI_SETTINGS_LINK_LABEL}</Link> : null}
        </p>
      ) : (
        <>
          <MediaDropzone
            id="poster-files"
            label={UPLOAD_LABEL}
            hint={`${UPLOAD_HINT} ${uploadBatchLimit(batchMax)}`}
            multiple
            maxFiles={batchMax}
            upload={upload}
            onBusyChange={onBusyChange}
            onUploaded={(job) => {
              if (job) router.refresh();
            }}
          />
          {fileErrors.length > 0 || skipped.length > 0 ? (
            <FormError message={[...fileErrors, ...(skipped.length > 0 ? [uploadSkipped(skipped)] : [])].join(' · ')} />
          ) : null}
        </>
      )}
    </AdminPanel>
  );
}
