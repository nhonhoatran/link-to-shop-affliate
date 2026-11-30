import { z } from 'zod';
import { MAX_LIST_PAGE, type Paginated } from './api-contract';
import { affiliateUrlSchema, priceVndSchema, productCodeSchema, type OutfitStatus } from './outfit-schemas';

/** Technical bound for counters copied from shop pages (sold, stock). */
export const PRODUCT_COUNT_MAX = 1_000_000_000;
export const COMMISSION_UNITS = ['percent', 'vnd'] as const;
export type CommissionUnit = (typeof COMMISSION_UNITS)[number];

const isHttpsUrl = (value: string): boolean => {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
};

/** Product catalogue row ("0. product" tab). The code and a non-empty affiliate link are unique. */
export const productInputSchema = z
  .strictObject({
    code: productCodeSchema,
    name: z.string().trim().min(1).max(120),
    affiliateUrl: affiliateUrlSchema,
    /** Shop picture (source of the sheet's IMAGE() formula); a reference, not hosted by us. */
    imageUrl: z.union([z.literal(''), z.string().max(2048).refine(isHttpsUrl, 'Link must be a valid https:// URL')]).optional(),
    price: priceVndSchema.optional(),
    isFlashSale: z.boolean().optional(),
    soldCount: z.number().int().min(0).max(PRODUCT_COUNT_MAX).optional(),
    stock: z.number().int().min(0).max(PRODUCT_COUNT_MAX).optional(),
    /** Variants the shop sells, as written in the sheet ("Đen, Kem / S–XL"). */
    variants: z.string().max(300).optional(),
    commissionValue: z.number().min(0).max(PRODUCT_COUNT_MAX).optional(),
    /** Absent while the unit is not verified: the value must not be used for calculations then. */
    commissionUnit: z.enum(COMMISSION_UNITS).optional(),
    note: z.string().max(500).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.commissionUnit === 'percent' && (value.commissionValue ?? 0) > 100) {
      ctx.addIssue({ code: 'custom', path: ['commissionValue'], message: 'A percentage cannot exceed 100' });
    }
  });
export type ProductInput = z.infer<typeof productInputSchema>;

export interface ProductDto extends ProductInput {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminProductListItemDto extends ProductDto {
  /** Outfits that have at least one item with this product code. */
  usageCount: number;
}
export type AdminProductListResponse = Paginated<AdminProductListItemDto>;

export const adminProductListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  flashSale: z.enum(['true']).optional(),
  page: z.coerce.number().int().min(1).max(MAX_LIST_PAGE).default(1),
  // Default and maximum come from ADMIN_PAGE_SIZE_* env, like the other admin lists.
  size: z.coerce.number().int().min(1).optional(),
});
export type AdminProductListQuery = z.input<typeof adminProductListQuerySchema>;

export interface ProductUsageItemDto {
  outfitId: string;
  number?: number;
  slug: string;
  title: string;
  status: OutfitStatus;
  /** Names of the items in that outfit that use the code. */
  itemNames: string[];
}
export interface ProductUsageResponse {
  items: ProductUsageItemDto[];
}

/**
 * The one rule for "item follows the catalogue" (propagation, mapping import, "Điền từ danh mục"):
 * price and flash-sale mirror the product — none in the catalogue clears them, so a card never shows an
 * unverified price (SOP: current verified price only) — and the link is copied only when the product has one.
 */
export interface CatalogueItemFields {
  /** `undefined` clears the item price. */
  price: number | undefined;
  isFlashSale: boolean;
  /** `undefined` keeps the item's own link. */
  affiliateUrl: string | undefined;
}

export const catalogueItemFields = (product: Pick<ProductInput, 'price' | 'isFlashSale' | 'affiliateUrl'>): CatalogueItemFields => ({
  price: product.price,
  isFlashSale: product.isFlashSale === true,
  affiliateUrl: product.affiliateUrl ? product.affiliateUrl : undefined,
});

/** Price, flash-sale flag and a non-empty link are copied to every outfit item with the same code. */
export interface ProductWriteResponse {
  product: ProductDto;
  propagatedOutfits: number;
}

/**
 * Duplicate check key for affiliate links: scheme and host are case-insensitive, the fragment and a
 * trailing slash do not matter; path and query are kept as written (affiliate parameters live there).
 */
export const normalizeAffiliateUrlKey = (value: string): string => {
  const trimmed = value.trim();
  if (!trimmed) return '';
  try {
    const url = new URL(trimmed);
    const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : '';
    return `${url.host.toLowerCase()}${path}${url.search}`;
  } catch {
    return trimmed;
  }
};

export const PRODUCT_API_PATHS = {
  products: '/api/admin/products',
  productById: '/api/admin/products/:id',
  productByCode: '/api/admin/products/by-code/:code',
  productUsage: '/api/admin/products/:id/usage',
} as const;

export const productApiUrl = {
  byId: (id: string) => `/api/admin/products/${encodeURIComponent(id)}`,
  byCode: (code: string) => `/api/admin/products/by-code/${encodeURIComponent(code)}`,
  usage: (id: string) => `/api/admin/products/${encodeURIComponent(id)}/usage`,
};
