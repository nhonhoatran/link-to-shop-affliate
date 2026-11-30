import type { AdminOutfitDto, OutfitStatus } from '@under30ss/shared';
import { POSTER_MAX_CARDS_PER_SIDE } from './poster-constants';
import { buildConnectors, findConnectorCrossings } from './poster-connectors';
import { computePosterLayout, isPointInRect, type PosterLayout, type PosterSide } from './poster-layout';

export type PosterCheckItem = Pick<
  AdminOutfitDto['items'][number],
  'id' | 'name' | 'side' | 'order' | 'anchor' | 'affiliateUrl' | 'price' | 'isFlashSale' | 'hidden'
>;

/** Key used in `failedImages` when the model photo did not load; item images use the item id. */
export const MODEL_IMAGE_KEY = 'model';

export interface PosterCheckInput {
  status: OutfitStatus;
  modelImage: { width: number; height: number };
  items: readonly PosterCheckItem[];
  /** Images that could not be loaded: `MODEL_IMAGE_KEY` and/or item ids. */
  failedImages?: readonly string[];
}

export interface PosterCheck {
  id: string;
  /** `error` blocks the export, `warning` only informs. */
  severity: 'error' | 'warning';
  message: string;
}

export interface PosterCheckResult {
  checks: PosterCheck[];
  blocked: boolean;
  /** Items that count for the poster (not hidden). */
  visibleItems: PosterCheckItem[];
  layout: PosterLayout;
  hasFlashSale: boolean;
}

const SIDE_LABEL: Record<PosterSide, string> = { left: 'trái', right: 'phải' };

const quote = (name: string): string => `"${name}"`;
const names = (items: readonly PosterCheckItem[]): string => items.map((item) => quote(item.name)).join(', ');

/** Everything the page shows before the PNG can be downloaded (SOP step 4). Pure: no canvas needed. */
export const runPosterChecks = ({ status, modelImage, items, failedImages = [] }: PosterCheckInput): PosterCheckResult => {
  const visibleItems = items.filter((item) => !item.hidden);
  const layout = computePosterLayout({ modelImage, items: visibleItems });
  const byId = new Map(visibleItems.map((item) => [item.id, item]));
  const nameOf = (id: string): string => quote(byId.get(id)?.name ?? id);
  const checks: PosterCheck[] = [];
  const add = (id: string, severity: PosterCheck['severity'], message: string) => checks.push({ id, severity, message });

  if (visibleItems.length === 0) add('no-items', 'error', 'Outfit chưa có món hiển thị nào để đưa lên poster.');

  for (const side of ['left', 'right'] as const) {
    const count = visibleItems.filter((item) => item.side === side).length;
    if (count > POSTER_MAX_CARDS_PER_SIDE) {
      add(
        `too-many-${side}`,
        'error',
        `Cột ${SIDE_LABEL[side]} có ${count} món hiển thị, poster chỉ chứa tối đa ${POSTER_MAX_CARDS_PER_SIDE}. Ẩn bớt hoặc chuyển sang cột kia.`,
      );
    }
  }

  for (const item of visibleItems) {
    const anchor = layout.anchors[item.id];
    if (!anchor) {
      add(`no-anchor-${item.id}`, 'error', `Món ${quote(item.name)} chưa đặt điểm trên người mẫu.`);
    } else if (!isPointInRect(anchor, layout.modelRect)) {
      add(
        `anchor-outside-${item.id}`,
        'error',
        `Điểm của món ${quote(item.name)} nằm ngoài phần ảnh người mẫu hiện trên poster (ảnh bị cắt hai bên). Đặt lại điểm gần người mẫu hơn.`,
      );
    }
  }

  const failed = new Set(failedImages);
  if (failed.has(MODEL_IMAGE_KEY)) add('image-model', 'error', 'Không tải được ảnh người mẫu.');
  for (const item of visibleItems) {
    if (failed.has(item.id)) add(`image-${item.id}`, 'error', `Không tải được ảnh của món ${quote(item.name)}.`);
  }

  for (const [first, second] of findConnectorCrossings(buildConnectors(layout))) {
    add(`cross-${first}-${second}`, 'warning', `Đường nối của ${nameOf(first)} và ${nameOf(second)} cắt nhau.`);
  }

  const noPrice = visibleItems.filter((item) => item.price === undefined);
  if (noPrice.length > 0) add('no-price', 'warning', `Chưa có giá: ${names(noPrice)}. Thẻ trên poster sẽ không có dòng giá.`);
  const noLink = visibleItems.filter((item) => !item.affiliateUrl);
  if (noLink.length > 0) add('no-link', 'warning', `Chưa có link affiliate: ${names(noLink)}.`);
  if (status !== 'published') add('not-published', 'warning', 'Outfit chưa đăng: link /<số> sẽ chưa mở được khi đăng TikTok.');

  return {
    checks,
    blocked: checks.some((check) => check.severity === 'error'),
    visibleItems,
    layout,
    hasFlashSale: visibleItems.some((item) => item.isFlashSale === true),
  };
};
