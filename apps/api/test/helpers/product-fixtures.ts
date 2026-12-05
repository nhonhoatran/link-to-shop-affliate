import type { ProductInput } from '@under30ss/shared';
import { OutfitModel } from '../../src/models/outfit-model';
import { buildOutfitPayload } from './outfit-payloads';

export const buildProductPayload = (overrides: Partial<ProductInput> = {}): ProductInput => ({
  code: 'P1',
  name: 'Áo blazer kem',
  affiliateUrl: 'https://shop.example.com/p1?aff=1',
  price: 289000,
  ...overrides,
});

export interface SeedItem {
  productCode?: string;
  name?: string;
  price?: number;
  isFlashSale?: boolean;
  affiliateUrl?: string;
  hidden?: boolean;
}

/** Inserts straight into Mongo so tests control `number`, `status` and `updatedAt`. */
export const seedOutfit = async (
  slug: string,
  items: SeedItem[],
  extra: { number?: number; status?: 'draft' | 'published' } = {},
) => {
  const base = buildOutfitPayload({ slug, title: slug, status: extra.status ?? 'published' });
  const record = await OutfitModel.create({
    ...base,
    ...(extra.number !== undefined ? { number: extra.number } : {}),
    featured: false,
    items: items.map((item, index) => ({
      ...base.items[index % base.items.length]!,
      id: `item-${index + 1}`,
      name: item.name ?? `Món ${index + 1}`,
      ...(item.productCode ? { productCode: item.productCode } : {}),
      ...(item.price !== undefined ? { price: item.price } : {}),
      ...(item.isFlashSale ? { isFlashSale: true } : {}),
      ...(item.affiliateUrl !== undefined ? { affiliateUrl: item.affiliateUrl } : {}),
      ...(item.hidden ? { hidden: true } : {}),
    })),
  });
  return String(record._id);
};
