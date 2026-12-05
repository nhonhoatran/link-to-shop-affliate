'use client';

import { useEffect, useRef, useState, type DragEvent } from 'react';
import type { MediaKind, MediaUploadResponse } from '@under30ss/shared';
import { uploadMedia } from '@/lib/api-client-browser';
import { useRedirectOnUnauthorized } from '@/hooks/admin/use-redirect-on-unauthorized';
import styles from './admin.module.css';
import zoneStyles from './admin-dropzone.module.css';
import { AdminFormField } from './admin-form-field';
import { describeApiFailure } from './describe-api-failure';
import { FormError } from './field-error';
import { StatusMessage } from './save-status-text';

interface MediaDropzoneBaseProps {
  id: string;
  label: string;
  hint?: string;
  /** Error owned by the parent form (e.g. a missing image); shown instead of an upload error. */
  error?: string | undefined;
  multiple?: boolean;
  disabled?: boolean;
  /** Images past this count in one pick are left out, with a note. */
  maxFiles?: number;
  /** Told when uploading starts and stops, e.g. to hold a button that needs the files. */
  onBusyChange?: (busy: boolean) => void;
}

/** Site media by kind, or a caller-supplied upload (e.g. private AI attachments) with its own result type. */
type MediaDropzoneTarget<T> =
  | { kind: MediaKind; upload?: undefined; onUploaded: (media: MediaUploadResponse) => void }
  | { kind?: undefined; upload: (file: File) => Promise<T>; onUploaded: (media: T) => void };

/** Drag-drop or click; files upload one by one (fetch has no upload progress, so the state is indeterminate). */
export function MediaDropzone<T = MediaUploadResponse>(props: MediaDropzoneBaseProps & MediaDropzoneTarget<T>) {
  const { id, label, hint, error, multiple = false, disabled = false, maxFiles, onBusyChange } = props;
  const redirectOnUnauthorized = useRedirectOnUnauthorized();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | undefined>();
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => onBusyChange?.(uploading !== null), [uploading, onBusyChange]);

  const deliver = async (file: File) => {
    if (props.upload) props.onUploaded(await props.upload(file));
    else props.onUploaded(await uploadMedia(file, props.kind));
  };

  const uploadAll = async (files: File[]) => {
    const picked = multiple ? files : files.slice(0, 1);
    const images = picked.filter((file) => file.type.startsWith('image/'));
    const notImage = picked.find((file) => !file.type.startsWith('image/'));
    const accepted = maxFiles === undefined ? images : images.slice(0, Math.max(maxFiles, 0));
    const left = images.length - accepted.length;
    setNotice(left > 0 ? `Chỉ nhận thêm ${accepted.length} ảnh, đã bỏ qua ${left} ảnh` : null);
    setUploadError(notImage ? `"${notImage.name}" không phải là ảnh` : undefined);
    for (const file of accepted) {
      setUploading(file.name);
      try {
        await deliver(file);
      } catch (err) {
        if (redirectOnUnauthorized(err)) break;
        setUploadError(describeApiFailure(err).message);
      }
    }
    setUploading(null);
  };

  const hintId = `${id}-hint`;
  const busy = disabled || uploading !== null;

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    if (!busy) void uploadAll(Array.from(event.dataTransfer.files));
  };

  return (
    <AdminFormField id={id} label={label} error={error ?? uploadError}>
      {(control) => (
        <>
          <div
            className={`${zoneStyles.dropzone} ${dragging ? zoneStyles.dropzoneActive : ''}`}
            onClick={(event) => {
              if (!(event.target instanceof HTMLInputElement)) inputRef.current?.click();
            }}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
          >
            {hint ? (
              <span id={hintId} className={styles.hint}>
                {hint}
              </span>
            ) : (
              <span className={styles.hint} aria-hidden="true">
                {multiple ? 'Kéo nhiều ảnh vào đây hoặc bấm để chọn' : 'Kéo ảnh vào đây hoặc bấm để chọn'}
              </span>
            )}
            <input
              {...control}
              aria-describedby={[hint ? hintId : null, control['aria-describedby']].filter(Boolean).join(' ') || undefined}
              ref={inputRef}
              type="file"
              accept="image/*"
              multiple={multiple}
              disabled={busy}
              className={styles.srOnly}
              onChange={(event) => {
                const files = Array.from(event.target.files ?? []);
                event.target.value = '';
                void uploadAll(files);
              }}
            />
          </div>
          <StatusMessage>{uploading ? `Đang tải lên ${uploading}…` : ''}</StatusMessage>
          <FormError tone="warning" message={notice} />
        </>
      )}
    </AdminFormField>
  );
}
