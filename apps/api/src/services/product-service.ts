import type { z } from 'zod';
import {
  normalizeAffiliateUrlKey,
  normalizeProductCode,
  type adminProductListQuerySchema,
  type AdminProductListResponse,
  type ProductDto,
  type ProductInput,
  type ProductUsageResponse,
} from '@under30ss/shared';
import type { Env } from '../config/env-config';
import { badRequest, conflict } from '../lib/app-error';
import { escapeRegex, isDuplicateKey } from '../lib/mongo-query-helpers';
import { isObjectId } from '../lib/object-id';
import { OutfitModel } from '../models/outfit-model';
import { ProductModel, type ProductRecord } from '../models/product-model';
import { toProductDto, toProductWrite } from './product-mapper';

const codeTaken = (code: string) => conflict(`Mã SP ${code} đã có`, { code: `Mã SP ${code} đã có` });
const linkTaken = (code: string) => conflict(`Link đã dùng cho mã ${code}`, { affiliateUrl: `Link đã dùng cho mã ${code}` });

const assertLinkFree = async (affiliateUrl: string, excludeId?: string): Promise<void> => {
  const key = normalizeAffiliateUrlKey(affiliateUrl);
  if (!key) return;
  const owner = await ProductModel.findOne({ affiliateUrlKey: key, ...(excludeId ? { _id: { $ne: excludeId } } : {}) })
    .select({ code: 1 })
    .lean<{ code: string }>();
  if (owner) throw linkTaken(owner.code);
};

/** Pre-checks give the friendly message; the unique indexes still decide when two writes race. */
const withConflicts = async <T>(input: ProductInput, excludeId: string | undefined, write: () => Promise<T>): Promise<T> => {
  await assertLinkFree(input.affiliateUrl, excludeId);
  try {
    return await write();
  } catch (error) {
    if (!isDuplicateKey(error)) throw error;
    const pattern = (error as { keyPattern?: Record<string, unknown> }).keyPattern ?? {};
    if ('affiliateUrlKey' in pattern) {
      const owner = await ProductModel.findOne({ affiliateUrlKey: normalizeAffiliateUrlKey(input.affiliateUrl) })
        .select({ code: 1 })
        .lean<{ code: string }>();
      throw linkTaken(owner?.code ?? '?');
    }
    throw codeTaken(input.code);
  }
};

export const findProductRecordByCode = (code: string): Promise<ProductRecord | null> =>
  ProductModel.findOne({ code: normalizeProductCode(code) }).lean<ProductRecord>();

export const getProductByCode = async (code: string): Promise<ProductDto | null> => {
  const record = await findProductRecordByCode(code);
  return record ? toProductDto(record) : null;
};

export const getProduct = async (id: string): Promise<ProductDto | null> => {
  if (!isObjectId(id)) return null;
  const record = await ProductModel.findById(id).lean<ProductRecord>();
  return record ? toProductDto(record) : null;
};

export const createProduct = async (input: ProductInput): Promise<ProductDto> => {
  const { set } = toProductWrite(input);
  const created = await withConflicts(input, undefined, () => ProductModel.create(set));
  return toProductDto(created.toObject() as ProductRecord);
};

const CODE_LOCKED = 'Không đổi mã SP sau khi tạo; hãy tạo mã mới';

/** Replaces the whole product: fields missing from `input` are removed. The code never changes (outfit items reference it). */
export const updateProduct = async (id: string, input: ProductInput): Promise<ProductDto | null> => {
  if (!isObjectId(id)) return null;
  const current = await ProductModel.findById(id).select({ code: 1 }).lean<{ code: string }>();
  if (!current) return null;
  if (current.code !== input.code) throw badRequest(CODE_LOCKED, { code: CODE_LOCKED });
  const { set, unset } = toProductWrite(input);
  const updated = await withConflicts(input, id, () =>
    ProductModel.findByIdAndUpdate(
      id,
      { $set: set, ...(Object.keys(unset).length > 0 ? { $unset: unset } : {}) },
      { returnDocument: 'after', runValidators: true },
    ).lean<ProductRecord>(),
  );
  return updated ? toProductDto(updated) : null;
};

/** Outfit items keep the data already copied from the product. */
export const deleteProduct = async (id: string): Promise<boolean> => {
  if (!isObjectId(id)) return false;
  return Boolean(await ProductModel.findByIdAndDelete(id).lean());
};

const countUsage = async (codes: string[]): Promise<Map<string, number>> => {
  if (codes.length === 0) return new Map();
  const rows = await OutfitModel.aggregate<{ _id: string; count: number }>([
    { $match: { 'items.productCode': { $in: codes } } },
    { $project: { codes: { $setIntersection: [{ $map: { input: '$items', as: 'item', in: '$$item.productCode' } }, codes] } } },
    { $unwind: '$codes' },
    { $group: { _id: '$codes', count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [row._id, row.count]));
};

export const listAdminProducts = async (
  query: z.output<typeof adminProductListQuerySchema>,
  env: Env,
): Promise<AdminProductListResponse> => {
  const size = Math.min(query.size ?? env.ADMIN_PAGE_SIZE_DEFAULT, env.ADMIN_PAGE_SIZE_MAX);
  const filter: Record<string, unknown> = {};
  if (query.flashSale) filter.isFlashSale = true;
  if (query.q) {
    const pattern = new RegExp(escapeRegex(query.q), 'i');
    filter.$or = [{ code: pattern }, { name: pattern }, { affiliateUrl: pattern }];
  }
  const [records, total] = await Promise.all([
    ProductModel.find(filter)
      .sort({ code: 1 })
      .skip((query.page - 1) * size)
      .limit(size)
      .lean<ProductRecord[]>(),
    ProductModel.countDocuments(filter),
  ]);
  const usage = await countUsage(records.map((record) => record.code));
  return { items: records.map((record) => ({ ...toProductDto(record), usageCount: usage.get(record.code) ?? 0 })), total, page: query.page, size };
};

const USAGE_LIMIT = 500;

interface UsageOutfit {
  _id: unknown;
  slug: string;
  number?: number;
  title: string;
  status: 'draft' | 'published';
  items: { name: string; productCode?: string }[];
}

export const getProductUsage = async (id: string): Promise<ProductUsageResponse | null> => {
  if (!isObjectId(id)) return null;
  const product = await ProductModel.findById(id).select({ code: 1 }).lean<{ code: string }>();
  if (!product) return null;
  const outfits = await OutfitModel.find({ 'items.productCode': product.code })
    .select({ slug: 1, number: 1, title: 1, status: 1, items: 1 })
    .sort({ updatedAt: -1, _id: -1 })
    .limit(USAGE_LIMIT)
    .lean<UsageOutfit[]>();
  return {
    items: outfits.map((outfit) => ({
      outfitId: String(outfit._id),
      ...(typeof outfit.number === 'number' ? { number: outfit.number } : {}),
      slug: outfit.slug,
      title: outfit.title,
      status: outfit.status,
      itemNames: outfit.items.filter((item) => item.productCode === product.code).map((item) => item.name),
    })),
  };
};
