'use client';

import Image from 'next/image';
import type { AiAttachmentDto } from '@under30ss/shared';
import { uploadAiAttachment } from '@/lib/ai/upload-ai-attachment';
import adminStyles from '../admin.module.css';
import listStyles from '../admin-list.module.css';
import { MediaDropzone } from '../media-dropzone';
import { AI_IMAGE_UPLOAD_FULL, AI_IMAGE_UPLOAD_LABEL, aiImagePhotoAlt, aiImageRemoveLabel, aiImageUploadHint } from './ops-copy';
import styles from './ops.module.css';

/** An uploaded attachment plus a local preview URL, revoked by the owner when the photo is dropped. */
export interface AiCheckPhoto extends AiAttachmentDto {
  preview: string;
}

interface OpsAiImageUploadsProps {
  photos: AiCheckPhoto[];
  max: number;
  onAdd: (photo: AiCheckPhoto) => void;
  onRemove: (id: string) => void;
  onBusyChange: (busy: boolean) => void;
}

const uploadWithPreview = async (file: File): Promise<AiCheckPhoto> => ({
  ...(await uploadAiAttachment(file)),
  preview: URL.createObjectURL(file),
});

/** Photos to check, uploaded as soon as they are picked; stops at `max`. */
export function OpsAiImageUploads({ photos, max, onAdd, onRemove, onBusyChange }: OpsAiImageUploadsProps) {
  const left = Math.max(max - photos.length, 0);
  return (
    <>
      <MediaDropzone
        id="ops-ai-image-check-photos"
        label={AI_IMAGE_UPLOAD_LABEL}
        hint={left > 0 ? aiImageUploadHint(left) : AI_IMAGE_UPLOAD_FULL}
        multiple
        maxFiles={left}
        disabled={left === 0}
        upload={uploadWithPreview}
        onUploaded={onAdd}
        onBusyChange={onBusyChange}
      />
      {photos.length > 0 ? (
        <ul className={styles.aiPhotos}>
          {photos.map((photo, index) => (
            <li key={photo.id} className={styles.aiPhoto}>
              <div className={listStyles.thumb}>
                <Image src={photo.preview} alt={aiImagePhotoAlt(index + 1)} fill sizes="48px" unoptimized />
              </div>
              <button type="button" className={`${adminStyles.btn} ${adminStyles.btnSecondary}`} onClick={() => onRemove(photo.id)}>
                {aiImageRemoveLabel(index + 1)}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
