import sharp from 'sharp';
import type { AiWorkerRunRequest } from '@under30ss/shared';

// Decompression-bomb guard; a technical safety limit, not a business value.
const MAX_INPUT_PIXELS = 100_000_000;
const JPEG_QUALITY = 85;

// The API shares a small host with the database: do not keep decoded pixels cached between jobs.
sharp.cache(false);

export interface NormalizedImage {
  mediaType: AiWorkerRunRequest['images'][number]['mediaType'];
  data: Buffer;
}

/** Applies EXIF rotation, then re-encodes without metadata (no GPS/EXIF leaves the API) at the configured longest edge. */
export const normalizeImageForAi = async (input: Buffer, maxEdge: number): Promise<NormalizedImage> => {
  const pipeline = sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error' })
    .rotate()
    .resize({ width: maxEdge, height: maxEdge, fit: 'inside', withoutEnlargement: true });
  const meta = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error' }).metadata();
  if (meta.hasAlpha || meta.format === 'png') {
    return { mediaType: 'image/png', data: await pipeline.png().toBuffer() };
  }
  return { mediaType: 'image/jpeg', data: await pipeline.jpeg({ quality: JPEG_QUALITY }).toBuffer() };
};
