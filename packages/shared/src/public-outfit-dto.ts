import { z } from 'zod';
import { anchorSchema, imageWithUrlSchema, outfitItemSchema, type Anchor, type Outfit, type OutfitItem } from './outfit-schemas';

export const publicOutfitItemSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  subtitle: z.string().optional(),
  description: z.string().optional(),
  image: imageWithUrlSchema,
  side: outfitItemSchema.shape.side,
  order: z.number().int().min(0),
  anchor: anchorSchema,
  affiliateUrl: z.string(),
  /** Whole VND shown on the product card; absent when the operator has no verified price. */
  price: z.number().int().optional(),
});

export const publicOutfitSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  title: z.string().min(1),
  seoDescription: z.string().optional(),
  modelImage: imageWithUrlSchema,
  /** Finished 9:16 poster; looks the same as the HTML version, so it stands in while that loads. */
  posterImage: imageWithUrlSchema.optional(),
  updatedAt: z.string(),
  showArrows: z.boolean().optional(),
  hasHtml: z.boolean().optional(),
  htmlAspectRatio: z.number().positive().optional(),
  htmlScrolls: z.boolean().optional(),
  /** Changes with the HTML file; put in its URL so browsers can keep the file. */
  htmlVersion: z.string().optional(),
  items: z.array(publicOutfitItemSchema),
});

export type PublicOutfitItemDto = z.infer<typeof publicOutfitItemSchema>;
export type PublicOutfitDto = z.infer<typeof publicOutfitSchema>;

export const OUTFIT_SIDE_ORDER = { left: 0, right: 1 } as const;

export const compareOutfitItems = (
  a: Pick<PublicOutfitItemDto, 'side' | 'order'>,
  b: Pick<PublicOutfitItemDto, 'side' | 'order'>,
): number => OUTFIT_SIDE_ORDER[a.side] - OUTFIT_SIDE_ORDER[b.side] || a.order - b.order;

export const buildMediaUrl = (baseUrl: string, key: string): string =>
  `${baseUrl.replace(/\/+$/, '')}/${key.replace(/^\/+/, '')}`;

/**
 * Fields are picked one by one: items also carry operations data (product code, variant, flash-sale flag,
 * prompt hint) that must never reach visitors.
 */
const toPublicItem = (item: OutfitItem, anchor: Anchor, resolveUrl: (key: string) => string): PublicOutfitItemDto => ({
  id: item.id,
  name: item.name,
  ...(item.subtitle ? { subtitle: item.subtitle } : {}),
  ...(item.description ? { description: item.description } : {}),
  image: { key: item.image.key, width: item.image.width, height: item.image.height, url: resolveUrl(item.image.key) },
  side: item.side,
  order: item.order,
  anchor: { x: anchor.x, y: anchor.y },
  affiliateUrl: item.affiliateUrl,
  ...(item.price !== undefined ? { price: item.price } : {}),
});

/** Hidden items and items without an anchor are not drawn on the lookbook, so visitors never see them. */
export const isPublicOutfitItem = <T extends Pick<OutfitItem, 'anchor' | 'hidden'>>(
  item: T,
): item is T & { anchor: Anchor } => Boolean(item.anchor) && !item.hidden;

export const toPublicOutfitDto = (outfit: Outfit, resolveUrl: (key: string) => string): PublicOutfitDto => {
  const items = outfit.items.flatMap((item) =>
    isPublicOutfitItem(item) ? [toPublicItem(item, item.anchor, resolveUrl)] : [],
  );
  items.sort(compareOutfitItems);
  return {
    id: outfit.id,
    slug: outfit.slug,
    title: outfit.title,
    ...(outfit.seoDescription ? { seoDescription: outfit.seoDescription } : {}),
    modelImage: { ...outfit.modelImage, url: resolveUrl(outfit.modelImage.key) },
    updatedAt: outfit.updatedAt,
    showArrows: outfit.showArrows ?? false,
    items,
  };
};
