import { AI_API_PATHS, MEDIA_UPLOAD_FIELD, type AiAttachmentDto } from '@under30ss/shared';
import { apiFetch } from '@/lib/api-client-browser';

/** Stores one private image for an AI job; it is cleaned up after the retention set in Settings › AI. */
export const uploadAiAttachment = (file: File): Promise<AiAttachmentDto> => {
  const form = new FormData();
  form.append(MEDIA_UPLOAD_FIELD, file);
  return apiFetch<AiAttachmentDto>(AI_API_PATHS.attachments, { method: 'POST', body: form });
};
