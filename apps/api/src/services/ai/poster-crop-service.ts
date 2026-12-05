import sharp from 'sharp';
import { pixelCrop, type PercentRect } from '@under30ss/shared';

/** Upright (EXIF already applied) raw pixels of the poster. */
export interface PosterSource { data: Buffer; width: number; height: number; channels: 1 | 2 | 3 | 4 }

/** Applies the EXIF rotation once and keeps raw pixels, so percent crops land on the right pixels without a PNG round trip. */
export const normalizePosterSource = async (bytes: Buffer, maxPixels: number): Promise<PosterSource> => {
  const { data, info } = await sharp(bytes, { limitInputPixels: maxPixels, animated: false, failOn: 'error' })
    .rotate().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, channels: info.channels };
};

export const cropPoster = (source: PosterSource, rect: PercentRect): Promise<Buffer> =>
  sharp(source.data, { raw: { width: source.width, height: source.height, channels: source.channels } })
    .extract(pixelCrop(rect, source.width, source.height)).png().toBuffer();
