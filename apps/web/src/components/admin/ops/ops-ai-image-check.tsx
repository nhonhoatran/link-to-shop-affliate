'use client';

import { useEffect, useRef, useState } from 'react';
import { aiImageCheckOutputSchema, type AiJobDto, type AiStatusDto } from '@under30ss/shared';
import { formatAdminDate } from '@/lib/format-admin-date';
import adminStyles from '../admin.module.css';
import { AiRunButton, aiDisabledReason } from '../ai/ai-run-button';
import { FormError } from '../field-error';
import { OpsAiImageCheckResult } from './ops-ai-image-check-result';
import { OpsAiImageUploads, type AiCheckPhoto } from './ops-ai-image-uploads';
import {
  AI_DRAFT_BAD_RESULT,
  AI_IMAGE_CHECK_DONE_MESSAGE,
  AI_IMAGE_CHECK_LABEL,
  AI_IMAGE_CHECK_LAST_RUN,
  AI_IMAGE_CHECK_NEVER,
  AI_IMAGE_CHECK_NOTE,
  AI_IMAGE_UPLOADING_REASON,
  aiImageCheckSource,
} from './ops-copy';
import styles from './ops.module.css';

interface OpsAiImageCheckProps {
  outfitId: string;
  items: { id: string; name: string; variant?: string | undefined }[];
  aiStatus: AiStatusDto | null;
  /** Last finished check of this outfit, read on the server so it survives a reload. */
  initialJob: AiJobDto | null;
  timeZone: string;
}

/** Approval 2 helper: optional photos to check, the AI run and its last result. Never ticks the step. */
export function OpsAiImageCheck({ outfitId, items, aiStatus, initialJob, timeZone }: OpsAiImageCheckProps) {
  const [photos, setPhotos] = useState<AiCheckPhoto[]>([]);
  const [uploading, setUploading] = useState(false);
  const [job, setJob] = useState(initialJob);
  const [doneMessage, setDoneMessage] = useState('');
  const photosRef = useRef(photos);
  photosRef.current = photos;
  useEffect(() => () => photosRef.current.forEach((photo) => URL.revokeObjectURL(photo.preview)), []);

  const usable = aiDisabledReason('imageCheck', aiStatus) === null;
  // One slot stays free for at least one shop photo.
  const maxPhotos = Math.max((aiStatus?.limits.maxImagesPerJob ?? 1) - 1, 0);
  const parsed = job ? aiImageCheckOutputSchema.safeParse(job.result) : null;

  const remove = (id: string) => {
    const photo = photos.find((entry) => entry.id === id);
    if (photo) URL.revokeObjectURL(photo.preview);
    setPhotos((current) => current.filter((entry) => entry.id !== id));
  };

  return (
    <div className={styles.aiDraft}>
      <p className={`${adminStyles.hint} ${styles.stepText}`}>{AI_IMAGE_CHECK_NOTE}</p>
      <p className={`${adminStyles.hint} ${styles.stepText}`}>
        {job ? (
          <>
            {AI_IMAGE_CHECK_LAST_RUN} {job.createdBy ? `${job.createdBy} · ` : ''}
            <time dateTime={job.createdAt}>{formatAdminDate(job.createdAt, timeZone, true)}</time> · {aiImageCheckSource(job.attachmentCount)}
          </>
        ) : (
          AI_IMAGE_CHECK_NEVER
        )}
      </p>
      {usable && maxPhotos > 0 ? (
        <OpsAiImageUploads
          photos={photos}
          max={maxPhotos}
          onAdd={(photo) => setPhotos((current) => [...current, photo])}
          onRemove={remove}
          onBusyChange={setUploading}
        />
      ) : null}
      <FormError message={parsed && !parsed.success ? AI_DRAFT_BAD_RESULT : null} />
      <AiRunButton
        feature="imageCheck"
        label={AI_IMAGE_CHECK_LABEL}
        aiStatus={aiStatus}
        body={{ outfitId, ...(photos.length > 0 ? { attachmentIds: photos.map((photo) => photo.id) } : {}) }}
        blockedReason={uploading ? AI_IMAGE_UPLOADING_REASON : undefined}
        onStart={() => setDoneMessage('')}
        onDone={(finished) => {
          setJob(finished);
          setDoneMessage(AI_IMAGE_CHECK_DONE_MESSAGE);
        }}
        doneMessage={doneMessage}
      />
      {job && parsed?.success ? <OpsAiImageCheckResult result={parsed.data} warnings={job.warnings} items={items} /> : null}
    </div>
  );
}
