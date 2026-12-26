import { createHash } from 'node:crypto';
import type { ProductImageResultDto, ProductImageSettings } from '@under30ss/shared';
import type { AppContext } from '../../lib/app-context';
import { AppError } from '../../lib/app-error';
import { errorTag } from '../automation/automation-lifecycle';
import { fetchRemoteImage } from '../remote-image-fetch-service';
import { DriveAccessError, MAX_DRIVE_UPLOAD_BYTES, type DriveClient, type DriveFile } from './google-drive-client';
import { isSamePicture, toJpeg } from './product-image-jpeg';
import type { ProductImageRow } from './product-image-rows';

export interface SaveImageDeps {
  ctx: Pick<AppContext, 'env' | 'io'>;
  drive: DriveClient;
  folderId: string;
  settings: ProductImageSettings;
  maxBytes: number;
  /** Files already in the folder, by name. */
  existing: ReadonlyMap<string, DriveFile[]>;
}

const md5 = (data: Buffer): string => createHash('md5').update(data).digest('hex');

const fetchImage = ({ ctx, maxBytes }: SaveImageDeps, url: string, maxRedirects?: number): Promise<Buffer> =>
  fetchRemoteImage(url, {
    timeoutMs: ctx.env.REMOTE_IMAGE_FETCH_TIMEOUT_MS,
    maxBytes,
    ...(maxRedirects === undefined ? {} : { maxRedirects }),
    lookup: ctx.io?.lookup,
    request: ctx.io?.request,
  });

const compareWithExisting = async (deps: SaveImageDeps, code: string, image: Buffer, file: DriveFile): Promise<ProductImageResultDto> => {
  const found = { code, url: file.url };
  if (file.md5 === md5(image)) return { ...found, status: 'exists' };
  let current: Buffer;
  try {
    current = await fetchImage(deps, `https://drive.google.com/uc?export=download&id=${file.id}`);
  } catch {
    return { ...found, status: 'check', message: `Drive đã có ${file.name} nhưng web không mở được để so. Mở file xem có đúng hình không` };
  }
  const same = md5(current) === md5(image) || (await isSamePicture(image, current).catch(() => false));
  if (same) return { ...found, status: 'exists' };
  return { ...found, status: 'conflict', message: `Drive đang có ${file.name} với hình khác. Muốn dùng hình trong Sheet thì xoá file trên Drive rồi chạy lại` };
};

const save = async (deps: SaveImageDeps, code: string, url: string): Promise<ProductImageResultDto> => {
  // The link itself must lead to an allowed host, so a redirect elsewhere is refused.
  const source = await fetchImage(deps, url, 0);
  const image = await toJpeg(source, deps.settings.jpegQuality).catch(() => {
    throw new AppError(400, 'VALIDATION_ERROR', 'File tải về không phải ảnh đọc được. Kiểm tra link ảnh trong Sheet');
  });
  const name = `${code}.jpg`;
  const files = deps.existing.get(name) ?? [];
  if (files.length > 1) {
    return { code, status: 'check', url: files[0]!.url, message: `Drive đang có ${files.length} file cùng tên ${name}. Giữ lại một file rồi chạy lại` };
  }
  if (files.length === 1) return compareWithExisting(deps, code, image, files[0]!);
  if (image.length > MAX_DRIVE_UPLOAD_BYTES) return { code, status: 'error', message: 'Ảnh lớn hơn 5 MB. Dùng link ảnh nhỏ hơn rồi chạy lại' };
  const created = await deps.drive.createJpeg(deps.folderId, name, image);
  if (created.md5 === md5(image)) return { code, status: 'uploaded', url: created.url };
  return { code, status: 'check', url: created.url, message: `Đã lưu ${name} nhưng file trên Drive không khớp ảnh gửi lên. Mở file xem lại, nếu hỏng thì xoá rồi chạy lại` };
};

/** Never overwrites. One bad image only fails its own row; a DriveAccessError passes through and stops the run. */
export const saveProductImage = async (deps: SaveImageDeps, row: ProductImageRow): Promise<ProductImageResultDto> => {
  if (!row.url) return { code: row.code, status: 'error', message: row.error ?? 'Thiếu link ảnh' };
  try {
    return await save(deps, row.code, row.url);
  } catch (error) {
    if (error instanceof DriveAccessError) throw error;
    if (error instanceof AppError) return { code: row.code, status: 'error', message: error.message };
    console.error('[product-images] image failed:', errorTag(error));
    return { code: row.code, status: 'error', message: 'Không xử lý được ảnh này, chạy lại để thử lần nữa' };
  }
};
