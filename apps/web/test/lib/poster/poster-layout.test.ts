import { describe, expect, it } from 'vitest';
import { POSTER_HEIGHT, POSTER_MAX_CARDS_PER_SIDE, POSTER_WIDTH } from '@/lib/poster/poster-constants';
import { POSTER_LAYOUT } from '@/lib/poster/poster-layout-constants';
import {
  computeContainRect,
  computeCoverCrop,
  computePosterLayout,
  isPointInRect,
  type PosterLayoutItem,
} from '@/lib/poster/poster-layout';

const model = { width: 1080, height: 1920 };
const item = (id: string, side: 'left' | 'right', order: number, anchor?: { x: number; y: number }): PosterLayoutItem => ({
  id,
  side,
  order,
  anchor,
});

describe('computeCoverCrop', () => {
  it('crops the width of a tall area from a wide image, centred', () => {
    const crop = computeCoverCrop({ width: 1000, height: 1000 }, { width: 500, height: 1000 });
    expect(crop).toEqual({ x: 250, y: 0, width: 500, height: 1000 });
  });

  it('crops the height when the area is wider than the image', () => {
    const crop = computeCoverCrop({ width: 500, height: 1000 }, { width: 500, height: 500 });
    expect(crop).toEqual({ x: 0, y: 250, width: 500, height: 500 });
  });
});

describe('computeContainRect', () => {
  it('fits a wide image inside a square and centres it', () => {
    expect(computeContainRect({ width: 200, height: 100 }, { x: 10, y: 20, width: 100, height: 100 })).toEqual({
      x: 10,
      y: 45,
      width: 100,
      height: 50,
    });
  });
});

describe('computePosterLayout', () => {
  it('puts the model in the middle and the columns on the outer edges', () => {
    const layout = computePosterLayout({ modelImage: model, items: [item('a', 'left', 0), item('b', 'right', 0)] });
    const left = layout.cards.find((card) => card.id === 'a')!;
    const right = layout.cards.find((card) => card.id === 'b')!;
    expect(left.tile.x).toBe(POSTER_LAYOUT.marginX);
    expect(right.tile.x + right.tile.width).toBe(POSTER_WIDTH - POSTER_LAYOUT.marginX);
    expect(layout.modelRect.x + layout.modelRect.width / 2).toBe(POSTER_WIDTH / 2);
  });

  it('keeps every card column (image and text) off the model photo', () => {
    const layout = computePosterLayout({ modelImage: model, items: [item('a', 'left', 0), item('b', 'right', 0)] });
    const left = layout.cards.find((card) => card.id === 'a')!;
    const right = layout.cards.find((card) => card.id === 'b')!;
    expect(left.tile.x + Math.max(left.tile.width, left.textWidth) + POSTER_LAYOUT.columnGap).toBeLessThanOrEqual(layout.modelRect.x);
    expect(layout.modelRect.x + layout.modelRect.width + POSTER_LAYOUT.columnGap).toBeLessThanOrEqual(right.tile.x);
  });

  it('splits the height evenly between the cards of a side and keeps them inside the canvas', () => {
    const layout = computePosterLayout({
      modelImage: model,
      items: [item('a', 'left', 2), item('b', 'left', 0), item('c', 'left', 1)],
    });
    const tops = layout.cards.map((card) => card.tile.y);
    expect(layout.cards.map((card) => card.id)).toEqual(['b', 'c', 'a']);
    expect(tops[1]! - tops[0]!).toBeCloseTo(tops[2]! - tops[1]!);
    for (const card of layout.cards) {
      expect(card.tile.y).toBeGreaterThanOrEqual(0);
      expect(card.textTop + 160).toBeLessThanOrEqual(POSTER_HEIGHT);
    }
  });

  it('centres a lone card vertically', () => {
    const [card] = computePosterLayout({ modelImage: model, items: [item('a', 'right', 0)] }).cards;
    const cardBottom = card!.textTop + 160;
    const centre = (card!.tile.y + cardBottom) / 2;
    expect(Math.abs(centre - POSTER_HEIGHT / 2)).toBeLessThan(120);
  });

  it('leaves out items beyond the per-side limit', () => {
    const items = Array.from({ length: POSTER_MAX_CARDS_PER_SIDE + 1 }, (_, i) => item(`l${i}`, 'left', i));
    const layout = computePosterLayout({ modelImage: model, items });
    expect(layout.cards).toHaveLength(POSTER_MAX_CARDS_PER_SIDE);
    expect(layout.omittedIds).toEqual([`l${POSTER_MAX_CARDS_PER_SIDE}`]);
  });

  it('maps an anchor in percent of the original image into the cropped model area', () => {
    const layout = computePosterLayout({ modelImage: model, items: [item('a', 'left', 0, { x: 50, y: 50 })] });
    expect(layout.anchors.a!.x).toBeCloseTo(POSTER_WIDTH / 2);
    expect(layout.anchors.a!.y).toBeCloseTo(layout.modelRect.y + layout.modelRect.height / 2);
  });

  it('maps an anchor in the removed part of the image outside the model area', () => {
    const layout = computePosterLayout({ modelImage: model, items: [item('a', 'left', 0, { x: 2, y: 50 })] });
    expect(isPointInRect(layout.anchors.a!, layout.modelRect)).toBe(false);
  });

  it('gives no anchor to an item without one', () => {
    expect(computePosterLayout({ modelImage: model, items: [item('a', 'left', 0)] }).anchors).toEqual({});
  });
});
