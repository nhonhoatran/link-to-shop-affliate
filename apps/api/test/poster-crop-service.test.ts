import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { cropPoster, normalizePosterSource } from '../src/services/ai/poster-crop-service';

const MAX_PIXELS = 100_000_000;

/** 40x20 stored pixels with a red top-left quadrant (x < 20, y < 10) on white, tagged with an EXIF orientation. */
const tagged = async (orientation: number): Promise<Buffer> => {
  const raw = Buffer.alloc(40 * 20 * 3, 255);
  for (let y = 0; y < 10; y += 1) for (let x = 0; x < 20; x += 1) raw.fill(0, (y * 40 + x) * 3 + 1, (y * 40 + x) * 3 + 3);
  return sharp(raw, { raw: { width: 40, height: 20, channels: 3 } }).jpeg({ quality: 100 }).withMetadata({ orientation }).toBuffer();
};

const greenMean = async (png: Buffer): Promise<number> => (await sharp(png).stats()).channels[1]!.mean;

describe('poster crop with EXIF orientation', () => {
  it('orientation 6 (rotate 90 clockwise): the red corner ends up top-right', async () => {
    const source = await normalizePosterSource(await tagged(6), MAX_PIXELS);
    expect([source.width, source.height]).toEqual([20, 40]);
    expect(await greenMean(await cropPoster(source, { x: 60, y: 5, width: 30, height: 15 }))).toBeLessThan(60);
    expect(await greenMean(await cropPoster(source, { x: 5, y: 5, width: 30, height: 15 }))).toBeGreaterThan(200);
    expect(await greenMean(await cropPoster(source, { x: 5, y: 60, width: 30, height: 30 }))).toBeGreaterThan(200);
  });

  it('orientation 8 (rotate 90 counter-clockwise): the red corner ends up bottom-left', async () => {
    const source = await normalizePosterSource(await tagged(8), MAX_PIXELS);
    expect([source.width, source.height]).toEqual([20, 40]);
    expect(await greenMean(await cropPoster(source, { x: 10, y: 55, width: 30, height: 30 }))).toBeLessThan(60);
    expect(await greenMean(await cropPoster(source, { x: 60, y: 55, width: 30, height: 30 }))).toBeGreaterThan(200);
    expect(await greenMean(await cropPoster(source, { x: 10, y: 5, width: 30, height: 15 }))).toBeGreaterThan(200);
  });
});
