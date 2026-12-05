import Image from 'next/image';
import { percentRectSchema, type PercentRect } from '@under30ss/shared';
import styles from '../admin.module.css';
import { CROP_PREVIEW_EMPTY } from './ai-import-copy';
import reviewStyles from './poster-review.module.css';

export interface PosterSource {
  url: string;
  width: number;
  height: number;
}

/**
 * The crop as it will be cut: the poster scaled and shifted inside a clipping frame.
 * Drawn as an <img>, which the browser rotates by EXIF like the overlay does; the stored width and height are
 * the rotated ones, the same orientation the server crop uses. An SVG <image> gives no such guarantee.
 */
export function PosterCropPreview({ source, crop, label }: { source: PosterSource; crop: PercentRect | null; label: string }) {
  const parsed = percentRectSchema.safeParse(crop);
  if (!parsed.success) {
    return (
      <p className={`${styles.hint} ${reviewStyles.previewEmpty}`} role="img" aria-label={`${label}: ${CROP_PREVIEW_EMPTY}`}>
        {CROP_PREVIEW_EMPTY}
      </p>
    );
  }
  const box = parsed.data;
  return (
    <figure className={reviewStyles.cropPreview}>
      <div className={reviewStyles.cropFrame} style={{ aspectRatio: (source.width * box.width) / (source.height * box.height) }}>
        <Image
          src={source.url}
          alt={label}
          width={source.width}
          height={source.height}
          unoptimized
          draggable={false}
          className={reviewStyles.cropImage}
          style={{ width: `${(100 / box.width) * 100}%`, left: `${(-box.x / box.width) * 100}%`, top: `${(-box.y / box.height) * 100}%` }}
        />
      </div>
      <figcaption className={styles.hint}>{label}</figcaption>
    </figure>
  );
}
