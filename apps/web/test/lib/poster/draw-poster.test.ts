import { describe, expect, it } from 'vitest';
import { drawPoster, type PosterDrawInput } from '@/lib/poster/draw-poster';
import { POSTER_HEIGHT, POSTER_WIDTH } from '@/lib/poster/poster-constants';
import { computePosterLayout } from '@/lib/poster/poster-layout';

/** jsdom has no canvas: a recording stand-in for the 2D context. */
const makeContext = () => {
  const calls: { name: string; args: unknown[] }[] = [];
  const state = { font: '', fillStyle: '', strokeStyle: '', lineWidth: 0 };
  const record = (name: string) => (...args: unknown[]) => {
    calls.push({ name, args });
  };
  const ctx = new Proxy(state as Record<string, unknown>, {
    get: (target, key: string) => {
      if (key === 'measureText') return (text: string) => ({ width: text.length * 12 });
      if (key in target) return target[key];
      return record(key);
    },
    set: (target, key: string, value) => {
      target[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  const count = (name: string) => calls.filter((call) => call.name === name).length;
  const texts = () => calls.filter((call) => call.name === 'fillText').map((call) => call.args[0] as string);
  return { ctx, calls, count, texts };
};

const image = (width: number, height: number) => ({ source: {} as CanvasImageSource, width, height });
const layout = computePosterLayout({
  modelImage: { width: 1080, height: 1920 },
  items: [
    { id: 'a', side: 'left', order: 0, anchor: { x: 50, y: 30 } },
    { id: 'b', side: 'right', order: 0, anchor: { x: 50, y: 60 } },
  ],
});
const input = (overrides: Partial<PosterDrawInput> = {}): PosterDrawInput => ({
  layout,
  model: image(1080, 1920),
  content: {
    a: { name: 'Áo thun in chữ', subtitle: 'Kem, size M', price: 289000 },
    b: { name: 'Túi đeo chéo' },
  },
  images: { a: image(400, 400), b: image(400, 400) },
  showArrows: false,
  fontFamily: 'Be Vietnam Pro, sans-serif',
  ...overrides,
});

describe('drawPoster', () => {
  it('paints a white 1080 x 1920 background first', () => {
    const { ctx, calls } = makeContext();
    drawPoster(ctx, input());
    expect(calls[0]).toEqual({ name: 'fillRect', args: [0, 0, POSTER_WIDTH, POSTER_HEIGHT] });
  });

  it('draws the model with the cover crop, plus one product image per card', () => {
    const { ctx, calls } = makeContext();
    drawPoster(ctx, input());
    const images = calls.filter((call) => call.name === 'drawImage');
    expect(images).toHaveLength(3);
    expect(images[0]!.args).toHaveLength(9);
    expect(images[1]!.args).toHaveLength(5);
  });

  it('writes the name in capitals, the italic subtitle and the formatted price', () => {
    const { ctx, texts } = makeContext();
    drawPoster(ctx, input());
    expect(texts()).toEqual(['ÁO THUN IN CHỮ', 'Kem, size M', '289.000đ', 'TÚI ĐEO CHÉO']);
  });

  it('draws connectors and anchor circles even without arrows', () => {
    const { ctx, count } = makeContext();
    drawPoster(ctx, input({ showArrows: false }));
    expect(count('bezierCurveTo')).toBe(4); // halo + line for each of two connectors
    expect(count('arc')).toBe(2);
    expect(count('lineTo')).toBe(0);
  });

  it('adds arrowheads only when showArrows is on', () => {
    const { ctx, count } = makeContext();
    drawPoster(ctx, input({ showArrows: true }));
    expect(count('arc')).toBe(2);
    expect(count('lineTo')).toBe(8); // two arms, halo + line, two connectors
  });

  it('skips a missing image without failing', () => {
    const { ctx, calls } = makeContext();
    drawPoster(ctx, input({ model: undefined, images: { a: undefined, b: undefined } }));
    expect(calls.some((call) => call.name === 'drawImage')).toBe(false);
  });
});
