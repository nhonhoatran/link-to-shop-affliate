import { z } from 'zod';
import { objectIdSchema } from './object-id-schema';

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MAX_ITEMS_PER_OUTFIT = 30;
export const OUTFIT_TITLE_MAX = 120;
// Technical guard on collection memberships per outfit.
export const MAX_COLLECTIONS_PER_OUTFIT = 24;

export const anchorSchema = z.object({
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
});

export const imageRefSchema = z.object({
  key: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});

export const imageWithUrlSchema = imageRefSchema.extend({ url: z.string().min(1) });

export const slugSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(SLUG_PATTERN, 'Slug must be lowercase letters, digits and single hyphens');

// `/api/public/outfits/{featured,slugs,feed}` are routes; an outfit with one of these slugs would be unreachable.
export const RESERVED_OUTFIT_SLUGS: readonly string[] = ['featured', 'slugs', 'feed'];

export const outfitSlugSchema = slugSchema.refine((slug) => !RESERVED_OUTFIT_SLUGS.includes(slug), 'This slug is reserved');

const isHttpsUrl = (value: string): boolean => {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
};

export const affiliateUrlSchema = z.union([
  z.literal(''),
  z.string().max(2048).refine(isHttpsUrl, 'Link must be a valid https:// URL'),
]);

/** "Số outfit" from the operations sheet (#15); also the public short path `/<number>`. */
export const OUTFIT_NUMBER_MAX = 999_999;
export const outfitNumberSchema = z.number().int().min(1).max(OUTFIT_NUMBER_MAX);
// Canonical path form only (no sign, no leading zero), so one outfit has exactly one short URL.
export const OUTFIT_NUMBER_PATTERN = /^[1-9]\d{0,5}$/;
export const parseOutfitNumber = (raw: string): number | null => (OUTFIT_NUMBER_PATTERN.test(raw) ? Number(raw) : null);

/** "Mã SP" (P23). Stored upper-case so P23 and p23 are the same product. */
export const PRODUCT_CODE_PATTERN = /^[A-Z0-9][A-Z0-9._-]{0,31}$/;
export const productCodeSchema = z
  .string()
  .regex(PRODUCT_CODE_PATTERN, 'Product code: upper-case letters, digits, ".", "_" or "-" (max 32)');
export const normalizeProductCode = (value: string): string => value.trim().toUpperCase();

/** Whole Vietnamese dong; the upper bound is a technical guard, not a business limit. */
export const PRICE_MAX_VND = 1_000_000_000;
export const priceVndSchema = z.number().int().min(1).max(PRICE_MAX_VND);

export const outfitItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(80),
  subtitle: z.string().max(80).optional(),
  description: z.string().max(240).optional(),
  image: imageRefSchema,
  side: z.enum(['left', 'right']),
  order: z.number().int().min(0),
  // Optional while drafting; required once the outfit is published (unless the item is hidden).
  anchor: anchorSchema.optional(),
  affiliateUrl: affiliateUrlSchema,
  // Operations data (mapping row of the sheet). Only `price` is ever shown to visitors.
  productCode: productCodeSchema.optional(),
  variant: z.string().max(80).optional(),
  price: priceVndSchema.optional(),
  isFlashSale: z.boolean().optional(),
  /** Kept in the mapping but left off the lookbook (e.g. P23 in test outfit #15). */
  hidden: z.boolean().optional(),
  /** English description used by the image prompt builder ("light cream blazer, worn open"). */
  promptHint: z.string().max(200).optional(),
});

export const outfitStatusSchema = z.enum(['draft', 'published']);

const outfitBaseSchema = z.object({
  slug: outfitSlugSchema,
  number: outfitNumberSchema.optional(),
  title: z.string().min(1).max(OUTFIT_TITLE_MAX),
  seoDescription: z.string().max(300).optional(),
  modelImage: imageRefSchema,
  status: outfitStatusSchema,
  featured: z.boolean(),
  // Missing on older records and clients: arrows are off by default.
  showArrows: z.boolean().optional(),
  // Absent on PUT = keep the current memberships.
  collectionIds: z
    .array(objectIdSchema)
    .max(MAX_COLLECTIONS_PER_OUTFIT)
    .refine((ids) => new Set(ids).size === ids.length, 'Duplicate collection id')
    .optional(),
  items: z.array(outfitItemSchema).max(MAX_ITEMS_PER_OUTFIT),
});

type PublishCheckInput = Pick<z.infer<typeof outfitBaseSchema>, 'status' | 'items'>;

const checkPublishable = (outfit: PublishCheckInput, ctx: z.RefinementCtx): void => {
  const seen = new Set<string>();
  outfit.items.forEach((item, index) => {
    if (seen.has(item.id)) {
      ctx.addIssue({ code: 'custom', path: ['items', index, 'id'], message: 'Duplicate item id' });
    }
    seen.add(item.id);
    if (outfit.status !== 'published' || item.hidden) return;
    if (!item.anchor) {
      ctx.addIssue({
        code: 'custom',
        path: ['items', index, 'anchor'],
        message: 'A published outfit needs an anchor point on every item',
      });
    }
  });
};

export const outfitInputSchema = outfitBaseSchema.superRefine(checkPublishable);

// PUT body: no `featured` (only the featured endpoint changes it). z.object strips unknown keys by default,
// so clients that still send the field are accepted and the value is dropped.
// `number: null` clears the outfit number; an absent `number` keeps the stored one.
export const outfitUpdateSchema = outfitBaseSchema
  .omit({ featured: true })
  .extend({ number: outfitNumberSchema.nullable().optional() })
  .superRefine(checkPublishable);

export const outfitSchema = outfitBaseSchema
  .extend({
    id: z.string().min(1),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .superRefine(checkPublishable);

export type Anchor = z.infer<typeof anchorSchema>;
export type ImageRef = z.infer<typeof imageRefSchema>;
export type ImageWithUrl = z.infer<typeof imageWithUrlSchema>;
export type OutfitItem = z.infer<typeof outfitItemSchema>;
export type OutfitStatus = z.infer<typeof outfitStatusSchema>;
export type OutfitInput = z.infer<typeof outfitInputSchema>;
export type OutfitUpdateInput = z.infer<typeof outfitUpdateSchema>;
export type Outfit = z.infer<typeof outfitSchema>;
