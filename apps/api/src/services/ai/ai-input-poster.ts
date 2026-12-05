import type { PosterAnalysis } from '@under30ss/shared';
import { badRequest } from '../../lib/app-error';
import { findAiAttachments } from './ai-attachment-service';
import type { AiFeatureHandler } from './ai-feature-registry';
import { ensurePosterReview } from './ai-poster-review-service';

export const POSTER_ONE_IMAGE_MESSAGE = 'Mỗi lần phân tích chỉ nhận một ảnh poster';
export const POSTER_UNSUPPORTED_WARNING = 'AI thấy poster không đúng bố cục thường gặp; kiểm tra kỹ từng vùng ảnh trước khi tạo nháp';
const FALLBACK_FILENAME = 'poster';

export const posterImportHandler: AiFeatureHandler = {
  buildInput: async (request) => {
    const ids = [...new Set(request.attachmentIds ?? [])];
    if (ids.length !== 1) throw badRequest(POSTER_ONE_IMAGE_MESSAGE, { attachmentIds: 'Exactly one image' });
    const [attachment] = await findAiAttachments(ids);
    if (!attachment) throw badRequest('Có ảnh đính kèm không còn tồn tại', { attachmentIds: 'Unknown attachment' });
    // The file name stays out of the prompt: it is untrusted text and carries no layout information.
    return { image: { width: attachment.width, height: attachment.height } };
  },
  postProcess: async (output, job) => {
    const analysis = output as PosterAnalysis;
    const [attachment] = await findAiAttachments(job.attachmentIds.map(String));
    // The review must exist before the job reads as done, so the web can open it the moment the status flips.
    await ensurePosterReview(job, analysis, attachment?.filename ?? FALLBACK_FILENAME);
    return { result: analysis, warnings: analysis.status === 'unsupported' ? [POSTER_UNSUPPORTED_WARNING] : [] };
  },
};
