import { MODEL_IMAGE_KEY } from './poster-checks';
import type { PosterImage } from './draw-poster';

export const POSTER_FONT_VARIABLE = '--font-be-vietnam-pro';
export const FONT_LOAD_TIMEOUT_MS = 3000;
const FALLBACK_FONTS = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export const loadImage = (url: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    // Without this the canvas becomes tainted for images served from another origin and toBlob fails.
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Image failed to load: ${url}`));
    image.src = url;
  });

export interface PosterFont {
  /** font-family list for `ctx.font`. */
  family: string;
  /** False when the web font did not finish loading in time and the fallback is used. */
  loaded: boolean;
}

/** Be Vietnam Pro comes from next/font under a generated family name; the CSS variable holds it. */
export const loadPosterFont = async (timeoutMs: number = FONT_LOAD_TIMEOUT_MS): Promise<PosterFont> => {
  const variable = getComputedStyle(document.documentElement).getPropertyValue(POSTER_FONT_VARIABLE).trim();
  if (!variable) return { family: FALLBACK_FONTS, loaded: false };
  const family = `${variable}, ${FALLBACK_FONTS}`;
  const timeout = new Promise<false>((resolve) => setTimeout(() => resolve(false), timeoutMs));
  const load = Promise.all(
    ['400', '700'].map((weight) => document.fonts.load(`${weight} 28px ${variable}`, 'Áo thun ĐẶC BIỆT 289.000đ')),
  ).then(
    () => true,
    () => false,
  );
  return { family, loaded: await Promise.race([load, timeout]) };
};

export interface PosterAssetSource {
  modelImageUrl: string;
  items: readonly { id: string; imageUrl: string }[];
}

export interface PosterAssets {
  model?: PosterImage;
  images: Record<string, PosterImage | undefined>;
  /** `MODEL_IMAGE_KEY` and/or item ids whose image did not load. */
  failed: string[];
}

const toPosterImage = (image: HTMLImageElement): PosterImage => ({
  source: image,
  width: image.naturalWidth,
  height: image.naturalHeight,
});

/** Loads the model photo and every item image; failures are reported, not thrown. */
export const loadPosterAssets = async ({ modelImageUrl, items }: PosterAssetSource): Promise<PosterAssets> => {
  const entries: { key: string; url: string }[] = [
    { key: MODEL_IMAGE_KEY, url: modelImageUrl },
    ...items.map((item) => ({ key: item.id, url: item.imageUrl })),
  ];
  const settled = await Promise.allSettled(entries.map((entry) => loadImage(entry.url)));
  const assets: PosterAssets = { images: {}, failed: [] };
  settled.forEach((result, index) => {
    const key = entries[index]!.key;
    if (result.status === 'rejected') {
      assets.failed.push(key);
    } else if (key === MODEL_IMAGE_KEY) {
      assets.model = toPosterImage(result.value);
    } else {
      assets.images[key] = toPosterImage(result.value);
    }
  });
  return assets;
};
