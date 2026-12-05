import type { AiImagePromptsOutput } from '@under30ss/shared';
import { notFound } from '../../lib/app-error';
import { isObjectId } from '../../lib/object-id';
import { OutfitModel, type OutfitItemDoc } from '../../models/outfit-model';
import type { AiFeatureHandler } from './ai-feature-registry';
import { AiRequestError } from './ai-request-error';
import { loadAiRuntimeSettings } from './ai-settings-service';

export const AI_DROPPED_LINES_WARNING = 'Đã bỏ mô tả trùng, để trống hoặc của món không có trong outfit';
export const AI_ITEMS_CHANGED_MESSAGE = 'Món trong outfit đã thay đổi, hãy chạy lại';
export const aiPhotoLimitWarning = (sent: number): string => `Chỉ gửi ảnh của ${sent} món đầu (giới hạn ảnh mỗi lần chạy trong Cài đặt › AI)`;

interface PromptItemInput {
  id: string;
  name: string;
  variant?: string;
  productCode?: string;
  promptHint?: string;
  /** 1-based position of this item's shop photo among the attached images. */
  photo?: number;
}

interface ImagePromptsInput {
  title: string;
  items: PromptItemInput[];
  /** Items that have a photo but were left out by the per-job image limit. */
  photosSkipped?: number;
}

const visibleItems = (items: OutfitItemDoc[]) => items.filter((item) => !item.hidden);

const readOutfit = (id: unknown) =>
  isObjectId(id) ? OutfitModel.findById(id).select({ title: 1, items: 1 }).lean<{ title: string; items: OutfitItemDoc[] }>() : null;

export const imagePromptsHandler: AiFeatureHandler = {
  // Which items get a photo is decided here, once, so a retry sends the same photos in the same order.
  buildInput: async (request) => {
    const outfit = await readOutfit(request.outfitId);
    if (!outfit) throw notFound('Không tìm thấy outfit');
    const { settings } = await loadAiRuntimeSettings();
    const withPhotos = settings.features.imagePrompts.includeItemImages;
    const maxPhotos = settings.limits.maxImagesPerJob;
    let photos = 0;
    let skipped = 0;
    const items = visibleItems(outfit.items).map(({ id, name, variant, productCode, promptHint, image }): PromptItemInput => {
      const base = { id, name, variant, productCode, promptHint };
      if (!withPhotos || !image?.key) return base;
      if (photos >= maxPhotos) {
        skipped += 1;
        return base;
      }
      photos += 1;
      return { ...base, photo: photos };
    });
    return { title: outfit.title, items, ...(skipped > 0 ? { photosSkipped: skipped } : {}) } satisfies ImagePromptsInput;
  },
  imageKeys: async (job) => {
    const input = job.input as ImagePromptsInput;
    const wanted = input.items.filter((item) => item.photo !== undefined);
    if (wanted.length === 0) return [];
    const outfit = await readOutfit(String(job.outfitId));
    if (!outfit) throw new AiRequestError('Không tìm thấy outfit');
    // An item hidden since the job was queued is not in the outfit's photo any more.
    const keyById = new Map(visibleItems(outfit.items).map((item) => [item.id, item.image?.key]));
    return wanted.map((item) => {
      const key = keyById.get(item.id);
      if (!key) throw new AiRequestError(AI_ITEMS_CHANGED_MESSAGE);
      return key;
    });
  },
  postProcess: async (output, job) => {
    const draft = output as AiImagePromptsOutput;
    const input = job.input as ImagePromptsInput;
    const known = new Set(input.items.map((item) => item.id));
    const seen = new Set<string>();
    const items = draft.items.filter((item) => {
      const keep = known.has(item.itemId) && !seen.has(item.itemId) && item.line.trim() !== '';
      seen.add(item.itemId);
      return keep;
    });
    const warnings = [
      ...(items.length < draft.items.length ? [AI_DROPPED_LINES_WARNING] : []),
      ...(input.photosSkipped ? [aiPhotoLimitWarning(input.items.filter((item) => item.photo !== undefined).length)] : []),
    ];
    return { result: { ...draft, items }, warnings };
  },
};
