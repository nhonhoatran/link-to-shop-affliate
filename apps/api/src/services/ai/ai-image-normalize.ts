import sharp from 'sharp';
import type { AiWorkerRunRequest } from '@under30ss/shared';

const PIXELS_PER_MEGAPIXEL = 1_000_000;
const JPEG_QUALITY = 85;

// The API shares a small host with the database: do not keep decoded pixels cached between jobs.
sharp.cache(false);

export interface NormalizedImage {
  mediaType: AiWorkerRunRequest['images'][number]['mediaType'];
  data: Buffer;
}

/** Applies EXIF rotation, then re-encodes without metadata (no GPS/EXIF leaves the API) at the configured longest edge. */
export const normalizeImageForAi = async (input: Buffer, maxEdge: number, maxMegapixels: number): Promise<NormalizedImage> => {
  const limitInputPixels = maxMegapixels * PIXELS_PER_MEGAPIXEL;
  const pipeline = sharp(input, { limitInputPixels, failOn: 'error' })
    .rotate()
    .resize({ width: maxEdge, height: maxEdge, fit: 'inside', withoutEnlargement: true });
  const meta = await sharp(input, { limitInputPixels, failOn: 'error' }).metadata();
  if (meta.hasAlpha || meta.format === 'png') {
    return { mediaType: 'image/png', data: await pipeline.png().toBuffer() };
  }
  return { mediaType: 'image/jpeg', data: await pipeline.jpeg({ quality: JPEG_QUALITY }).toBuffer() };
};
