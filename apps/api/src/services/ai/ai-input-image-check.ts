import { IMAGE_CHECK_ITEMS, IMAGE_CHECK_KEYS, type AiImageCheckOutput } from '@under30ss/shared';
import { badRequest, notFound } from '../../lib/app-error';
import { isObjectId } from '../../lib/object-id';
import { OutfitModel, type OutfitItemDoc } from '../../models/outfit-model';
import { findAiAttachments } from './ai-attachment-service';
import type { AiFeatureHandler } from './ai-feature-registry';
import { AI_ITEMS_CHANGED_MESSAGE, aiPhotoLimitWarning } from './ai-input-image-prompts';
import { AiRequestError } from './ai-request-error';
import { loadAiRuntimeSettings } from './ai-settings-service';

export const AI_UNKNOWN_CHECK_ITEMS_WARNING = 'Đã bỏ món không có trong outfit khỏi nhận xét của AI';
export const aiCheckedPhotosLimitMessage = (max: number): string =>
  `Chỉ chọn tối đa ${max} ảnh cần kiểm, để còn chỗ cho ảnh hàng thật (giới hạn ảnh mỗi lần chạy trong Cài đặt › AI)`;
export const AI_CHECK_NO_SHOP_PHOTOS_MESSAGE = 'Outfit chưa có món hiển thị nào có ảnh hàng thật để AI so';
export const AI_CHECK_LIMIT_TOO_LOW_MESSAGE = 'Giới hạn ảnh mỗi lần chạy trong Cài đặt › AI phải từ 2 trở lên để AI kiểm ảnh';

type CheckImage = { photo: number; role: 'generated' } | { photo: number; role: 'shop'; itemId: string };

interface ImageCheckInput {
  title: string;
  /** In the order the images are attached; `photo` is the 1-based position. */
  images: CheckImage[];
  items: { id: string; name: string; variant?: string }[];
  checklist: { key: string; label: string }[];
  /** Visible items whose shop photo was left out by the per-job image limit. */
  shopPhotosSkipped?: number;
}

interface CheckOutfit {
  title: string;
  modelImage: { key: string };
  items: OutfitItemDoc[];
}

const readOutfit = (id: unknown) =>
  isObjectId(id) ? OutfitModel.findById(id).select({ title: 1, modelImage: 1, items: 1 }).lean<CheckOutfit>() : null;

export const imageCheckHandler: AiFeatureHandler = {
  // Uploaded photos are the ones to check; without any, the outfit's current model photo is checked.
  buildInput: async (request) => {
    const outfit = await readOutfit(request.outfitId);
    if (!outfit) throw notFound('Không tìm thấy outfit');
    const visible = outfit.items.filter((item) => !item.hidden);
    const withPhoto = visible.filter((item) => item.image?.key);
    // Without a single shop photo every answer would be "unknown": refuse instead of spending a run.
    if (withPhoto.length === 0) throw badRequest(AI_CHECK_NO_SHOP_PHOTOS_MESSAGE, { outfitId: 'No shop photos' });
    const maxImages = (await loadAiRuntimeSettings()).settings.limits.maxImagesPerJob;
    if (maxImages < 2) throw badRequest(AI_CHECK_LIMIT_TOO_LOW_MESSAGE, { attachmentIds: 'Image limit too low' });
    const uploaded = new Set(request.attachmentIds ?? []).size;
    if (uploaded >= maxImages) throw badRequest(aiCheckedPhotosLimitMessage(maxImages - 1), { attachmentIds: 'Too many images' });
    const generated = Math.max(uploaded, 1);
    const images: CheckImage[] = Array.from({ length: generated }, (_, index) => ({ photo: index + 1, role: 'generated' }));
    let skipped = 0;
    for (const item of withPhoto) {
      if (images.length >= maxImages) skipped += 1;
      else images.push({ photo: images.length + 1, role: 'shop', itemId: item.id });
    }
    return {
      title: outfit.title,
      images,
      items: visible.map(({ id, name, variant }) => ({ id, name, variant })),
      checklist: IMAGE_CHECK_ITEMS.map(({ key, label }) => ({ key, label })),
      ...(skipped > 0 ? { shopPhotosSkipped: skipped } : {}),
    } satisfies ImageCheckInput;
  },
  imageKeys: async (job) => {
    const input = job.input as ImageCheckInput;
    const outfit = await readOutfit(String(job.outfitId));
    if (!outfit) throw new AiRequestError('Không tìm thấy outfit');
    const ids = job.attachmentIds.map(String);
    const uploaded = (await findAiAttachments(ids)).map((doc) => doc.key);
    if (uploaded.length < ids.length) throw new AiRequestError('Ảnh đính kèm đã bị dọn, hãy tải lại ảnh');
    // An item hidden since the job was queued is not in the photo any more.
    const keyById = new Map(outfit.items.filter((item) => !item.hidden).map((item) => [item.id, item.image?.key]));
    const shop = input.images.flatMap((image) => {
      if (image.role !== 'shop') return [];
      const key = keyById.get(image.itemId);
      if (!key) throw new AiRequestError(AI_ITEMS_CHANGED_MESSAGE);
      return [key];
    });
    return [...(ids.length > 0 ? uploaded : [outfit.modelImage.key]), ...shop];
  },
  postProcess: async (output, job) => {
    const draft = output as AiImageCheckOutput;
    const input = job.input as ImageCheckInput;
    const known = new Set(input.items.map((item) => item.id));
    let dropped = false;
    const checks = draft.checks
      .map((check) => {
        if (check.itemIds.some((id) => !known.has(id))) dropped = true;
        const itemIds = [...new Set(check.itemIds)].filter((id) => known.has(id));
        return { ...check, itemIds };
      })
      .sort((a, b) => IMAGE_CHECK_KEYS.indexOf(a.key) - IMAGE_CHECK_KEYS.indexOf(b.key));
    const sentShop = input.images.filter((image) => image.role === 'shop').length;
    const warnings = [
      ...(dropped ? [AI_UNKNOWN_CHECK_ITEMS_WARNING] : []),
      ...(input.shopPhotosSkipped ? [aiPhotoLimitWarning(sentShop)] : []),
    ];
    return { result: { ...draft, checks }, warnings };
  },
};
