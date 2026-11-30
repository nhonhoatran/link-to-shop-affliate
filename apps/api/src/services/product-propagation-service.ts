import { catalogueItemFields, type CatalogueItemFields, type ProductInput } from '@under30ss/shared';
import type { Revalidate } from '../lib/app-context';
import { OutfitModel } from '../models/outfit-model';
import { outfitRevalidationFor, type OutfitPathRef } from './revalidate-web-service';

// 10 outfits give at most ~25 paths, under the revalidator's cap of 50 per call.
const REVALIDATE_BATCH = 10;

type CatalogueSource = Pick<ProductInput, 'code' | 'price' | 'isFlashSale' | 'affiliateUrl'>;

interface OutfitSlice {
  _id: unknown;
  slug: string;
  number?: number;
  status: 'draft' | 'published';
  items: { productCode?: string; price?: number; isFlashSale?: boolean; affiliateUrl?: string }[];
}

export interface PropagationOutcome {
  outfitIds: string[];
  /** Published outfits that changed (these need revalidation). */
  published: OutfitPathRef[];
}

const needsUpdate = (item: OutfitSlice['items'][number], fields: CatalogueItemFields): boolean =>
  item.price !== fields.price ||
  Boolean(item.isFlashSale) !== fields.isFlashSale ||
  (fields.affiliateUrl !== undefined && item.affiliateUrl !== fields.affiliateUrl);

/**
 * Applies the shared catalogue rule (`catalogueItemFields`) to every outfit item with the product's code.
 * Only outfits that really change are written, with `timestamps: false` so the feed order stays put.
 * Does not revalidate: the caller decides when (see `revalidateOutfits`).
 */
export const collectProductPropagation = async (product: CatalogueSource): Promise<PropagationOutcome> => {
  const fields = catalogueItemFields(product);
  const outfits = await OutfitModel.find({ 'items.productCode': product.code })
    .select({ slug: 1, number: 1, status: 1, items: 1 })
    .lean<OutfitSlice[]>();
  const changed = outfits.filter((outfit) => outfit.items.some((item) => item.productCode === product.code && needsUpdate(item, fields)));
  if (changed.length === 0) return { outfitIds: [], published: [] };

  const set: Record<string, unknown> = {};
  const unset: Record<string, 1> = {};
  if (fields.price === undefined) unset['items.$[it].price'] = 1;
  else set['items.$[it].price'] = fields.price;
  if (fields.isFlashSale) set['items.$[it].isFlashSale'] = true;
  else unset['items.$[it].isFlashSale'] = 1;
  if (fields.affiliateUrl !== undefined) set['items.$[it].affiliateUrl'] = fields.affiliateUrl;

  await OutfitModel.updateMany(
    { _id: { $in: changed.map((outfit) => outfit._id) } },
    { ...(Object.keys(set).length > 0 ? { $set: set } : {}), $unset: unset },
    { arrayFilters: [{ 'it.productCode': product.code }], timestamps: false },
  );
  return {
    outfitIds: changed.map((outfit) => String(outfit._id)),
    published: changed
      .filter((outfit) => outfit.status === 'published')
      .map((outfit) => ({ slug: outfit.slug, number: outfit.number })),
  };
};

/** Revalidates each outfit once (deduped by slug), in batches. */
export const revalidateOutfits = async (refs: OutfitPathRef[], revalidate: Revalidate): Promise<void> => {
  const unique = [...new Map(refs.map((ref) => [ref.slug, ref])).values()];
  for (let start = 0; start < unique.length; start += REVALIDATE_BATCH) {
    await revalidate(outfitRevalidationFor(...unique.slice(start, start + REVALIDATE_BATCH)));
  }
};

/** Propagates one product and revalidates the published outfits it changed. Returns the changed outfit ids. */
export const propagateProductToOutfits = async (product: CatalogueSource, revalidate: Revalidate): Promise<string[]> => {
  const { outfitIds, published } = await collectProductPropagation(product);
  await revalidateOutfits(published, revalidate);
  return outfitIds;
};
