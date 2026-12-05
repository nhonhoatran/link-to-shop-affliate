import { OutfitModel } from '../../models/outfit-model';

export interface OutfitUsage {
  id: string;
  number?: number;
  title: string;
  status: 'draft' | 'published';
}

interface UsageRecord {
  _id: { toString(): string };
  number?: number;
  title: string;
  status: 'draft' | 'published';
  items: { productCode?: string; hidden?: boolean }[];
}

/** Outfits showing each product (hidden items do not count), found with one `items.productCode $in` query on the existing index. */
export const loadOutfitUsage = async (codes: readonly string[]): Promise<Map<string, OutfitUsage[]>> => {
  const usage = new Map<string, OutfitUsage[]>();
  if (codes.length === 0) return usage;
  const wanted = new Set(codes);
  const outfits = await OutfitModel.find({ 'items.productCode': { $in: [...wanted] } })
    .select({ number: 1, title: 1, status: 1, 'items.productCode': 1, 'items.hidden': 1 })
    .sort({ number: 1, _id: 1 })
    .lean<UsageRecord[]>();
  for (const outfit of outfits) {
    const entry: OutfitUsage = { id: outfit._id.toString(), ...(outfit.number !== undefined ? { number: outfit.number } : {}), title: outfit.title, status: outfit.status };
    const seen = new Set<string>();
    for (const item of outfit.items) {
      const code = item.productCode;
      if (!code || item.hidden || !wanted.has(code) || seen.has(code)) continue;
      seen.add(code);
      usage.set(code, [...(usage.get(code) ?? []), entry]);
    }
  }
  return usage;
};

export const countPublished = (outfits: readonly OutfitUsage[] | undefined): number => outfits?.filter((outfit) => outfit.status === 'published').length ?? 0;
