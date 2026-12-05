import { extractImageUrl } from '../sheet-import/sheet-cell-parsers';

export interface ImageSource {
  /** Stable form kept as the source URL, so a new sharing suffix (`?usp=sharing`) never counts as a change. */
  url: string;
  /** What is actually downloaded. */
  fetchUrl: string;
  /** Set for Google Drive links (a failed download then gets the sharing hint). */
  driveId?: string;
}

const DRIVE_FILE = /^https:\/\/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]{10,})(?:[/?#]|$)/;
const DRIVE_OPEN = /^https:\/\/drive\.google\.com\/(?:open|uc)\?(?:[^#]*&)?id=([A-Za-z0-9_-]{10,})(?:&|#|$)/;

export const driveFileId = (url: string): string | undefined => (DRIVE_FILE.exec(url) ?? DRIVE_OPEN.exec(url))?.[1];

export const DRIVE_SHARE_HINT = 'kiểm tra file Drive đã chia sẻ "Bất kỳ ai có đường liên kết"';

export const BAD_IMAGE_LINK = 'Link ảnh mẫu phải là link Google Drive dạng .../file/d/<id>/view hoặc link ảnh https';

/** Reads an "Ảnh mẫu" / product image cell: a Drive file link or any https image link (formulas unwrapped). */
export const parseImageSource = (cell: string): ImageSource | undefined => {
  const url = extractImageUrl(cell);
  if (!url) return undefined;
  const driveId = driveFileId(url);
  if (driveId) {
    return { url: `https://drive.google.com/file/d/${driveId}/view`, fetchUrl: `https://drive.google.com/uc?export=download&id=${driveId}`, driveId };
  }
  try {
    return new URL(url).protocol === 'https:' ? { url, fetchUrl: url } : undefined;
  } catch {
    return undefined;
  }
};
