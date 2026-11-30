import { POSTER_HEIGHT, POSTER_MAX_CARDS_PER_SIDE, POSTER_WIDTH } from './poster-constants';
import { POSTER_LAYOUT, POSTER_TEXT_BLOCK_HEIGHT } from './poster-layout-constants';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface Point {
  x: number;
  y: number;
}
export type PosterSide = 'left' | 'right';

export interface PosterLayoutItem {
  id: string;
  side: PosterSide;
  order: number;
  /** Percent (0-100) of the original model image. */
  anchor?: Point | undefined;
}

export interface PosterLayoutInput {
  modelImage: { width: number; height: number };
  items: readonly PosterLayoutItem[];
}

export interface PosterCardLayout {
  id: string;
  side: PosterSide;
  /** Square cell that holds the product image. */
  tile: Rect;
  textX: number;
  textTop: number;
  textWidth: number;
}

export interface PosterLayout {
  modelRect: Rect;
  /** Part of the original model image shown in `modelRect`, in image pixels. */
  modelCrop: Rect;
  cards: PosterCardLayout[];
  /** Anchor in poster pixels for each item that has one; may fall outside `modelRect`. */
  anchors: Record<string, Point>;
  /** Items beyond the per-side limit are left out of `cards`. */
  omittedIds: string[];
}

/** "Cover": the largest centred part of the image with the area's aspect ratio. */
export const computeCoverCrop = (
  image: { width: number; height: number },
  area: { width: number; height: number },
): Rect => {
  const scale = Math.max(area.width / image.width, area.height / image.height);
  const width = area.width / scale;
  const height = area.height / scale;
  return { x: (image.width - width) / 2, y: (image.height - height) / 2, width, height };
};

/** "Contain": the image scaled to fit entirely inside `area`, centred. */
export const computeContainRect = (image: { width: number; height: number }, area: Rect): Rect => {
  const scale = Math.min(area.width / image.width, area.height / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  return { x: area.x + (area.width - width) / 2, y: area.y + (area.height - height) / 2, width, height };
};

const byOrder = (a: PosterLayoutItem, b: PosterLayoutItem): number => a.order - b.order;

const layoutSide = (side: PosterSide, items: PosterLayoutItem[]): PosterCardLayout[] => {
  const { cardWidth, marginX, marginTop, marginBottom } = POSTER_LAYOUT;
  const cardHeight = cardWidth + POSTER_LAYOUT.textGap + POSTER_TEXT_BLOCK_HEIGHT;
  const slotHeight = (POSTER_HEIGHT - marginTop - marginBottom) / Math.max(items.length, 1);
  const x = side === 'left' ? marginX : POSTER_WIDTH - marginX - cardWidth;
  return items.map((item, index) => {
    const top = marginTop + index * slotHeight + (slotHeight - cardHeight) / 2;
    return {
      id: item.id,
      side,
      tile: { x, y: top, width: cardWidth, height: cardWidth },
      textX: x,
      textTop: top + cardWidth + POSTER_LAYOUT.textGap,
      textWidth: cardWidth,
    };
  });
};

/** Pure geometry of the poster; drawing and the pre-export checks both read this. */
export const computePosterLayout = ({ modelImage, items }: PosterLayoutInput): PosterLayout => {
  const modelRect: Rect = {
    x: POSTER_LAYOUT.modelX,
    y: POSTER_LAYOUT.marginTop,
    width: POSTER_LAYOUT.modelWidth,
    height: POSTER_HEIGHT - POSTER_LAYOUT.marginTop - POSTER_LAYOUT.marginBottom,
  };
  const modelCrop = computeCoverCrop(modelImage, modelRect);
  const scale = modelRect.width / modelCrop.width;

  const cards: PosterCardLayout[] = [];
  const omittedIds: string[] = [];
  for (const side of ['left', 'right'] as const) {
    const sorted = items.filter((item) => item.side === side).sort(byOrder);
    cards.push(...layoutSide(side, sorted.slice(0, POSTER_MAX_CARDS_PER_SIDE)));
    omittedIds.push(...sorted.slice(POSTER_MAX_CARDS_PER_SIDE).map((item) => item.id));
  }

  const anchors: Record<string, Point> = {};
  for (const item of items) {
    if (!item.anchor) continue;
    anchors[item.id] = {
      x: modelRect.x + ((item.anchor.x / 100) * modelImage.width - modelCrop.x) * scale,
      y: modelRect.y + ((item.anchor.y / 100) * modelImage.height - modelCrop.y) * scale,
    };
  }
  return { modelRect, modelCrop, cards, anchors, omittedIds };
};

export const isPointInRect = (point: Point, rect: Rect): boolean =>
  point.x >= rect.x && point.x <= rect.x + rect.width && point.y >= rect.y && point.y <= rect.y + rect.height;
