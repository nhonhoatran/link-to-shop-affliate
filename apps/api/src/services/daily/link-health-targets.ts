import { createHash } from 'node:crypto';
import { OutfitModel } from '../../models/outfit-model';
import { ProductModel } from '../../models/product-model';
import type { LinkHealthKind } from '../../models/link-health-model';

const CODE_CHUNK = 500;
// Anything that is not a plain https URL cannot be probed (the guard refuses it), so it is not a target.
const HTTPS_URL = /^https:\/\/\S+$/i;

export interface HealthSubject {
  kind: 'product' | 'outfit';
  key: string;
  label: string;
  /** The product sits in a published outfit (severity of a dead affiliate link). */
  inPublished: boolean;
}

export interface HealthTarget {
  id: string;
  url: string;
  kind: LinkHealthKind;
  subjects: HealthSubject[];
}

export const urlHash = (url: string): string => createHash('sha256').update(url).digest('hex');

const addTarget = (targets: Map<string, HealthTarget>, rawUrl: string | undefined, kind: LinkHealthKind, subject: HealthSubject): void => {
  const url = rawUrl?.trim() ?? '';
  if (!HTTPS_URL.test(url)) return;
  const id = urlHash(url);
  const existing = targets.get(id);
  if (existing) {
    if (existing.kind === kind) existing.subjects.push(subject);
    return;
  }
  targets.set(id, { id, url, kind, subjects: [subject] });
};

/** Product codes shown in an outfit (hidden items do not count), with whether any of those outfits is published. */
const loadUsedCodes = async (): Promise<Map<string, boolean>> => {
  const groups = await OutfitModel.aggregate<{ _id: string; published: boolean }>([
    { $unwind: '$items' },
    { $match: { 'items.productCode': { $type: 'string' }, 'items.hidden': { $ne: true } } },
    { $group: { _id: '$items.productCode', published: { $max: { $eq: ['$status', 'published'] } } } },
  ]);
  return new Map(groups.map((group) => [group._id, group.published]));
};

/**
 * Affiliate link and image of every product used by an outfit, plus the source model image of Sheet-owned outfits.
 * One target per distinct URL, so a shared URL is probed once.
 */
export const collectHealthTargets = async (): Promise<HealthTarget[]> => {
  const targets = new Map<string, HealthTarget>();
  const used = await loadUsedCodes();
  const codes = [...used.keys()];
  for (let start = 0; start < codes.length; start += CODE_CHUNK) {
    const products = await ProductModel.find({ code: { $in: codes.slice(start, start + CODE_CHUNK) } }, { code: 1, name: 1, affiliateUrl: 1, imageUrl: 1 })
      .sort({ code: 1 })
      .lean<{ code: string; name: string; affiliateUrl?: string; imageUrl?: string }[]>();
    for (const product of products) {
      const subject: HealthSubject = { kind: 'product', key: product.code, label: product.name, inPublished: used.get(product.code) === true };
      addTarget(targets, product.affiliateUrl, 'affiliate', subject);
      addTarget(targets, product.imageUrl, 'product-image', subject);
    }
  }
  const outfits = await OutfitModel.find({ 'sheetSource.modelImage.url': { $type: 'string' } }, { number: 1, title: 1, status: 1, 'sheetSource.modelImage.url': 1 })
    .sort({ number: 1, _id: 1 })
    .lean<{ _id: { toString(): string }; number?: number; title: string; status: string; sheetSource?: { modelImage?: { url?: string } } }[]>();
  for (const outfit of outfits) {
    const label = outfit.number !== undefined ? `Outfit #${outfit.number} · ${outfit.title}` : outfit.title;
    addTarget(targets, outfit.sheetSource?.modelImage?.url, 'model-image', { kind: 'outfit', key: outfit._id.toString(), label, inPublished: outfit.status === 'published' });
  }
  return [...targets.values()];
};
