import { createHash } from 'node:crypto';
import { Types } from 'mongoose';
import sharp from 'sharp';
import type { AiAttachmentDto } from '@under30ss/shared';
import type { AppContext } from '../../lib/app-context';
import { badRequest, notFound } from '../../lib/app-error';
import { isObjectId } from '../../lib/object-id';
import { AiAttachmentModel, type AiAttachmentRecord } from '../../models/ai-attachment-model';
import { isMissingObject } from '../../storage/s3-client';
import { validateImageType } from '../import-media-service';
import { loadAiRuntimeSettings } from './ai-settings-service';

const EXTENSIONS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif' };
const ACCEPTED_MIMES = Object.keys(EXTENSIONS);
// EXIF orientations 5-8 are rotated by 90 degrees, so width and height swap.
const ROTATED_ORIENTATION_MIN = 5;

export const attachmentKey = (id: Types.ObjectId | string, mime: string): string => `private/ai/${id}.${EXTENSIONS[mime] ?? 'bin'}`;

const MAX_FILENAME_LENGTH = 200;

/** Multipart names arrive as latin1-decoded bytes; restores UTF-8 names such as Vietnamese ones when they were mangled. */
const cleanFilename = (raw?: string): string | undefined => {
  if (!raw) return undefined;
  const mangled = /^[\u0000-ÿ]*$/.test(raw) && /[\u0080-ÿ]/.test(raw);
  const decoded = mangled ? Buffer.from(raw, 'latin1').toString('utf8') : raw;
  const name = (decoded.includes('�') ? raw : decoded).replace(/[\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩]/g, '').trim();
  return name ? name.slice(0, MAX_FILENAME_LENGTH) : undefined;
};

export const storeAiAttachment = async (
  ctx: AppContext,
  ownerAdminId: string,
  file: { buffer: Buffer; mimetype: string; originalname?: string },
): Promise<AiAttachmentDto> => {
  if (!ACCEPTED_MIMES.includes(file.mimetype)) {
    throw badRequest('Chỉ nhận ảnh JPEG, PNG, WebP hoặc AVIF', { file: 'Unsupported image type' });
  }
  await validateImageType({ buffer: file.buffer, mimeType: file.mimetype });
  const meta = await sharp(file.buffer, { limitInputPixels: 100_000_000 }).metadata();
  const rotated = (meta.orientation ?? 1) >= ROTATED_ORIENTATION_MIN;
  const width = (rotated ? meta.height : meta.width) ?? 0;
  const height = (rotated ? meta.width : meta.height) ?? 0;
  if (width < 1 || height < 1) throw badRequest('Không đọc được kích thước ảnh', { file: 'Unreadable image size' });
  const { maxImageMegapixels } = (await loadAiRuntimeSettings()).settings.limits;
  if (width * height > maxImageMegapixels * 1_000_000) {
    throw badRequest(`Ảnh quá lớn, tối đa ${maxImageMegapixels} megapixel`, { file: 'Image has too many pixels' });
  }

  const _id = new Types.ObjectId();
  const key = attachmentKey(_id, file.mimetype);
  await ctx.storage.putObject({ key, body: file.buffer, contentType: file.mimetype, cacheControl: 'private, no-store' });
  try {
    await AiAttachmentModel.create({
      _id, ownerAdminId, key, mime: file.mimetype, width, height, bytes: file.buffer.length, filename: cleanFilename(file.originalname),
      sha256: createHash('sha256').update(file.buffer).digest('hex'),
    });
  } catch (error) {
    // No document would ever point at the stored file, so remove it now.
    await ctx.storage.deleteObject(key).catch(() => undefined);
    throw error;
  }
  return { id: String(_id), width, height };
};

export const findAiAttachments = async (ids: string[]): Promise<AiAttachmentRecord[]> => {
  if (ids.length === 0) return [];
  const found = await AiAttachmentModel.find({ _id: { $in: ids } }).lean<AiAttachmentRecord[]>();
  const byId = new Map(found.map((doc) => [String(doc._id), doc]));
  // Same order as requested: the first image a user picked stays the first image sent.
  return ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
};

export const readAiAttachmentContent = async (ctx: AppContext, id: string): Promise<{ mime: string; body: Buffer }> => {
  const doc = isObjectId(id) ? await AiAttachmentModel.findById(id).lean<AiAttachmentRecord>() : null;
  if (!doc) throw notFound('Không tìm thấy ảnh đính kèm');
  try {
    return { mime: doc.mime, body: await ctx.storage.getObject(doc.key, doc.bytes) };
  } catch (error) {
    if (isMissingObject(error)) throw notFound('Ảnh đính kèm đã bị dọn');
    throw error;
  }
};
