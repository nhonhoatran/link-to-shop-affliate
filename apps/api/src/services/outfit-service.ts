import type { z } from 'zod';
import { buildOutfitSearchText, parseOutfitNumberQuery } from '@under30ss/shared';
import type {
  adminOutfitListQuerySchema,
  AdminOutfitListResponse,
  ImageRef,
  Outfit,
  OutfitInput,
  UpdateOutfitRequest,
} from '@under30ss/shared';
import type { Env } from '../config/env-config';
import { badRequest, conflict, type AppError } from '../lib/app-error';
import { escapeRegex, isDuplicateKey } from '../lib/mongo-query-helpers';
import { isObjectId } from '../lib/object-id';
import { isPublicKey, PUBLIC_KEY_ERROR } from '../lib/public-key-prefix';
import type { ImportEntityIdentity } from '../lib/import-entity-identity';
import { OutfitModel, type OutfitRecord } from '../models/outfit-model';
import { assertCollectionsExist } from './collection-membership-service';
import { createMediaUrlResolver, toAdminListItem, toOutfit } from './outfit-mapper';


/** Anonymous read is only granted to the public/ prefix, so no other key may be referenced. */
export const assertPublicImageKeys = (modelImage: ImageRef, items: { image: ImageRef }[]): void => {
  const fields: Record<string, string> = {};
  if (!isPublicKey(modelImage.key)) fields['modelImage.key'] = PUBLIC_KEY_ERROR;
  items.forEach((item, index) => {
    if (!isPublicKey(item.image.key)) fields[`items.${index}.image.key`] = PUBLIC_KEY_ERROR;
  });
  if (Object.keys(fields).length > 0) throw badRequest('Ảnh không hợp lệ', fields);
};

export const listAdminOutfits = async (
  query: z.output<typeof adminOutfitListQuerySchema>,
  env: Env,
): Promise<AdminOutfitListResponse> => {
  const size = Math.min(query.size ?? env.ADMIN_PAGE_SIZE_DEFAULT, env.ADMIN_PAGE_SIZE_MAX);
  const filter: Record<string, unknown> = {};
  if (query.status) filter.status = query.status;
  if (query.collectionId) filter.collectionIds = query.collectionId;
  if (query.stage) filter['ops.stage'] = query.stage === 'new' ? { $in: [null, 'new'] } : query.stage;
  if (query.q) {
    const pattern = new RegExp(escapeRegex(query.q), 'i');
    const byNumber = parseOutfitNumberQuery(query.q);
    filter.$or = [{ title: pattern }, { slug: pattern }, ...(byNumber === null ? [] : [{ number: byNumber }])];
  }
  const [records, total] = await Promise.all([
    OutfitModel.find(filter)
      .sort({ updatedAt: -1, _id: -1 })
      .skip((query.page - 1) * size)
      .limit(size)
      .lean<OutfitRecord[]>(),
    OutfitModel.countDocuments(filter),
  ]);
  const resolveUrl = createMediaUrlResolver(env);
  return { items: records.map((record) => toAdminListItem(record, resolveUrl)), total, page: query.page, size };
};

export const findOutfitById = async (id: string): Promise<Outfit | null> => {
  if (!isObjectId(id)) return null;
  const record = await OutfitModel.findById(id).lean<OutfitRecord>();
  return record ? toOutfit(record) : null;
};

export const findOutfitSheetInfo = async (id: string) => {
  const record = await OutfitModel.findById(id, { 'sheetSource.key': 1, 'sheetSource.hasHtml': 1, 'sheetSource.htmlAspectRatio': 1, 'sheetSource.htmlScrolls': 1 }).lean<OutfitRecord>();
  const source = record?.sheetSource;
  return source ? { sheetKey: source.key, ...(source.hasHtml ? { hasHtml: true, htmlAspectRatio: source.htmlAspectRatio, htmlScrolls: source.htmlScrolls } : {}) } : {};
};

export const findAdminOutfitHtml = async (id: string) => {
  if (!isObjectId(id)) return undefined;
  const record = await OutfitModel.findById(id).select('htmlDocument -_id').lean<Pick<OutfitRecord, 'htmlDocument'>>();
  return record?.htmlDocument;
};

const FEATURED_DRAFT_MESSAGE = 'Chỉ đặt nổi bật cho outfit đã đăng';
const FEATURED_RACE_MESSAGE = 'Outfit nổi bật vừa được thay đổi ở nơi khác, vui lòng thử lại';


/** Sets the flag only while the outfit is still published, in one atomic write. */
const setFeaturedIfPublished = (id: string): Promise<OutfitRecord | null> =>
  OutfitModel.findOneAndUpdate({ _id: id, status: 'published' }, { $set: { featured: true } }, { returnDocument: 'after' }).lean<OutfitRecord>();

/**
 * At most one featured outfit (partial unique index). Featuring tries the conditional write first and
 * only clears the previous featured outfit once the unique index reports a clash, so an unknown or draft
 * target never clears the current one.
 */
export const applyFeatured = async (id: string, featured: boolean): Promise<Outfit | null> => {
  if (!isObjectId(id)) return null;
  if (!featured) {
    const record = await OutfitModel.findByIdAndUpdate(id, { $set: { featured: false } }, { returnDocument: 'after' }).lean<OutfitRecord>();
    return record ? toOutfit(record) : null;
  }
  let record: OutfitRecord | null;
  try {
    try {
      record = await setFeaturedIfPublished(id);
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
      await OutfitModel.updateMany({ _id: { $ne: id }, featured: true }, { $set: { featured: false } });
      record = await setFeaturedIfPublished(id);
    }
  } catch (error) {
    // A concurrent request featured another outfit between our clear and write.
    if (isDuplicateKey(error)) throw conflict(FEATURED_RACE_MESSAGE);
    throw error;
  }
  if (record) return toOutfit(record);
  if (await OutfitModel.exists({ _id: id })) throw conflict(FEATURED_DRAFT_MESSAGE, { featured: FEATURED_DRAFT_MESSAGE });
  return null;
};

const numberTaken = (number: number): AppError => {
  const message = `Mã outfit #${number} đã dùng cho outfit khác`;
  return conflict(message, { number: message });
};

/** Maps a duplicate-key error on the number index to a Vietnamese 409; other errors pass through. */
const withNumberConflict = async <T>(number: number | null | undefined, write: () => Promise<T>): Promise<T> => {
  try {
    return await write();
  } catch (error) {
    const keyPattern = (error as { keyPattern?: object }).keyPattern ?? {};
    if (isDuplicateKey(error) && typeof number === 'number' && 'number' in keyPattern) throw numberTaken(number);
    throw error;
  }
};

export const createOutfit = async (input: OutfitInput, identity?: ImportEntityIdentity): Promise<Outfit> => {
  assertPublicImageKeys(input.modelImage, input.items);
  await assertCollectionsExist(input.collectionIds ?? []);
  if (input.featured && input.status !== 'published') {
    throw conflict(FEATURED_DRAFT_MESSAGE, { featured: FEATURED_DRAFT_MESSAGE });
  }
  const created = await withNumberConflict(input.number, () =>
    OutfitModel.create({
      ...input,
      featured: false,
      searchText: buildOutfitSearchText(input),
      ...(identity ? { _id: identity.id, importReference: identity.importReference } : {}),
    }),
  );
  if (input.featured) return (await applyFeatured(String(created._id), true)) ?? toOutfit(created.toObject() as OutfitRecord);
  return toOutfit(created.toObject() as OutfitRecord);
};

/** Optional outfit-level fields: an absent or empty value on PUT removes the stored one. */
const buildUpdate = (input: UpdateOutfitRequest): { $set: Record<string, unknown>; $unset?: Record<string, 1> } => {
  const { number, seoDescription, ...rest } = input;
  const $set: Record<string, unknown> = { ...rest, searchText: buildOutfitSearchText(input) };
  if (input.status === 'draft') $set.featured = false;
  const $unset: Record<string, 1> = {};
  if (number === null) $unset.number = 1;
  else if (number !== undefined) $set.number = number;
  if (seoDescription) $set.seoDescription = seoDescription;
  else $unset.seoDescription = 1;
  return Object.keys($unset).length > 0 ? { $set, $unset } : { $set };
};

/**
 * The featured flag is not part of the update: only applyFeatured sets it, and unpublishing clears it.
 * `number: null` clears the outfit number, an absent `number` keeps it.
 */
export const updateOutfit = async (
  id: string,
  input: UpdateOutfitRequest,
): Promise<{ outfit: Outfit; previousSlug: string; previousNumber?: number } | null> => {
  assertPublicImageKeys(input.modelImage, input.items);
  await assertCollectionsExist(input.collectionIds ?? []);
  const existing = await findOutfitById(id);
  if (!existing) return null;
  const updated = await withNumberConflict(input.number, () =>
    OutfitModel.findByIdAndUpdate(id, buildUpdate(input), { returnDocument: 'after', runValidators: true }).lean<OutfitRecord>(),
  );
  if (!updated) return null;
  return {
    outfit: toOutfit(updated),
    previousSlug: existing.slug,
    ...(existing.number === undefined ? {} : { previousNumber: existing.number }),
  };
};

export const deleteOutfit = async (id: string): Promise<Outfit | null> => {
  if (!isObjectId(id)) return null;
  const record = await OutfitModel.findByIdAndDelete(id).lean<OutfitRecord>();
  return record ? toOutfit(record) : null;
};

/** Seed path: the publish rule is intentionally bypassed by callers that decide the status themselves. */
export const upsertOutfitBySlug = async (input: OutfitInput): Promise<Outfit> => {
  assertPublicImageKeys(input.modelImage, input.items);
  const { featured, ...rest } = input;
  const wantFeatured = featured && rest.status === 'published';
  const record = await OutfitModel.findOneAndUpdate(
    { slug: input.slug },
    { $set: { ...rest, searchText: buildOutfitSearchText(input) }, $setOnInsert: { featured: false } },
    { upsert: true, returnDocument: 'after', runValidators: true },
  ).lean<OutfitRecord>();
  const outfit = toOutfit(record);
  if (wantFeatured !== outfit.featured) return (await applyFeatured(outfit.id, wantFeatured)) ?? outfit;
  return outfit;
};
