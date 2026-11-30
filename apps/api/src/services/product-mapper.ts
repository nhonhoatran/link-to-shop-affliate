import { normalizeAffiliateUrlKey, type ProductDto, type ProductInput } from '@under30ss/shared';
import type { ProductRecord } from '../models/product-model';

const OPTIONAL_KEYS = ['imageUrl', 'price', 'soldCount', 'stock', 'variants', 'commissionValue', 'commissionUnit', 'note'] as const;

/** Only the fields that carry a value; `isFlashSale` is present only when true. */
export const toProductInput = (record: ProductRecord): ProductInput => {
  const input: ProductInput = { code: record.code, name: record.name, affiliateUrl: record.affiliateUrl ?? '' };
  for (const key of OPTIONAL_KEYS) {
    const value = record[key];
    if (value !== undefined && value !== null && value !== '') Object.assign(input, { [key]: value });
  }
  if (record.isFlashSale) input.isFlashSale = true;
  return input;
};

export const toProductDto = (record: ProductRecord): ProductDto => ({
  ...toProductInput(record),
  id: String(record._id),
  createdAt: record.createdAt.toISOString(),
  updatedAt: record.updatedAt.toISOString(),
});

/** Split an input into `$set` / `$unset` parts so a replace removes the fields that were left out. */
export const toProductWrite = (input: ProductInput): { set: Record<string, unknown>; unset: Record<string, 1> } => {
  const set: Record<string, unknown> = { code: input.code, name: input.name, affiliateUrl: input.affiliateUrl };
  const unset: Record<string, 1> = {};
  const key = normalizeAffiliateUrlKey(input.affiliateUrl);
  if (key) set.affiliateUrlKey = key;
  else unset.affiliateUrlKey = 1;
  for (const field of [...OPTIONAL_KEYS, 'isFlashSale'] as const) {
    const value = input[field];
    if (value === undefined || value === '' || value === false) unset[field] = 1;
    else set[field] = value;
  }
  return { set, unset };
};
