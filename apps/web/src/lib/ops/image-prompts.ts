import type { OutfitItem } from '@under30ss/shared';

/** The item fields a prompt needs; `hidden` items are not in the shot and are skipped by the caller. */
export type PromptItem = Pick<OutfitItem, 'id' | 'name' | 'variant' | 'promptHint' | 'productCode'>;

/** Per-item English lines that replace the SOP line, keyed by item id (e.g. written by AI, edited by hand). */
export type PromptLineOverrides = Readonly<Record<string, string>>;

/** SOP rule: the English hint when there is one, otherwise "name, variant". */
export const defaultPromptItemLine = (item: PromptItem): string => {
  const hint = item.promptHint?.trim();
  if (hint) return hint;
  const variant = item.variant?.trim();
  return variant ? `${item.name}, ${variant}` : item.name;
};

/** A non-blank override wins over the SOP line, so every prompt describes an item the same way. */
export const promptItemLine = (item: PromptItem, lines: PromptLineOverrides = {}): string => lines[item.id]?.trim() || defaultPromptItemLine(item);

const PLACEHOLDER = '[…]';
const orPlaceholder = (value: string): string => value.trim() || PLACEHOLDER;

const TAIL_9X16 = 'Vertical 9:16, photorealistic. No text, no logos, no watermark.';

/** Prompt 1: full-body shot from the model photo and the item photos. */
export const buildFullBodyPrompt = (items: readonly PromptItem[], scene: string, lines: PromptLineOverrides = {}): string =>
  [
    'Image 1 is the model: keep his face, hairstyle and body exactly the same.',
    [
      "Dress him in exactly the items in the other images, keeping each item's color, fabric, cut and details identical to the product photo:",
      '',
      ...items.map((item) => `- ${promptItemLine(item, lines)}`),
    ].join('\n'),
    `Scene: ${orPlaceholder(scene)}.`,
    'Full-body shot, relaxed pose. All items clearly visible.',
    'Vertical 9:16, leave space above the head and below the feet, model centered.',
    'Photorealistic, 35mm film look. No text, no logos, no watermark.',
  ].join('\n\n');

/** Prompt 2: half-body close-up based on an approved full-body photo. */
export const buildHalfBodyPrompt = (details: string): string =>
  [
    'Use the attached approved photo as reference: same model, same outfit, same location, lighting and film look.',
    `New shot: half-body close-up from the waist up, head turned slightly to the side. ${orPlaceholder(details)} in sharp focus, background softly blurred.`,
    TAIL_9X16,
  ].join('\n\n');

/** Prompt 3: low-angle shoe shot. */
export const buildShoesPrompt = (focus: string): string =>
  [
    'Use the attached approved photo as reference: same model, same outfit, same location and lighting.',
    `New shot: low angle at knee height, mid-step. Focus on ${orPlaceholder(focus)}. Face cropped out.`,
    TAIL_9X16,
  ].join('\n\n');

/** Fix one item that came out wrong, keeping the rest of the photo. */
export const buildFixItemPrompt = (item: PromptItem | undefined, description: string, lines: PromptLineOverrides = {}): string =>
  [
    `Change ONLY the ${item ? promptItemLine(item, lines) : PLACEHOLDER} to match the attached product photo exactly: ${orPlaceholder(description)}.`,
    'Keep everything else identical (face, pose, other clothes, lighting, background).',
  ].join('\n\n');

/** Clean product photo of one item cut from a shop photo. */
export const buildWhiteBackgroundPrompt = (item: PromptItem | undefined, lines: PromptLineOverrides = {}): string =>
  [
    `Extract only the ${item ? promptItemLine(item, lines) : PLACEHOLDER} from the attached photo as a clean product photo on a pure white background.`,
    'Keep the exact color, shape and details. No model, no text.',
  ].join('\n\n');

export const MODEL_PHOTO_FILE = 'nguoi-mau-goc.png';

/** "Always attach" list under the prompts: the model photo, one approved photo, and the shop photo of each item. */
export const buildAttachmentList = (items: readonly PromptItem[]): string[] => [
  `Ảnh người mẫu gốc: ${MODEL_PHOTO_FILE}`,
  'Một ảnh đã duyệt có phong cách gần nhất',
  ...items.map((item) => {
    const detail = [item.productCode, item.variant?.trim()].filter(Boolean).join(', ');
    return `Ảnh shop của ${item.name}${detail ? ` (${detail})` : ''}, đúng màu đã chọn trong bảng mapping`;
  }),
];
