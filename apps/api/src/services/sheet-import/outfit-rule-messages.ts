import { outfitUpdateSchema, type Outfit, type OutfitItem } from '@under30ss/shared';

export type RuleCheckedOutfit = Pick<Outfit, 'slug' | 'number' | 'title' | 'seoDescription' | 'modelImage' | 'status' | 'showArrows'>;

/** The composed outfit, only used to run the update rules; the writes persist just the fields they own. */
const toUpdateBody = (outfit: RuleCheckedOutfit, items: OutfitItem[]) => ({
  slug: outfit.slug,
  ...(outfit.number !== undefined ? { number: outfit.number } : {}),
  title: outfit.title,
  ...(outfit.seoDescription ? { seoDescription: outfit.seoDescription } : {}),
  modelImage: outfit.modelImage,
  status: outfit.status,
  showArrows: outfit.showArrows,
  items,
});

/** Messages for everything the admin form would reject for this outfit and status (draft or published); empty when valid. */
export const outfitRuleMessages = (outfit: RuleCheckedOutfit, items: OutfitItem[]): string[] => {
  const parsed = outfitUpdateSchema.safeParse(toUpdateBody(outfit, items));
  if (parsed.success) return [];
  return parsed.error.issues.map((issue) => {
    const index = issue.path[0] === 'items' ? Number(issue.path[1]) : -1;
    const label = index >= 0 ? `Món "${items[index]?.name ?? index + 1}"` : 'Outfit';
    return issue.path.at(-1) === 'anchor'
      ? `${label}: thiếu điểm neo (X/Y) — outfit đã đăng cần điểm neo cho mọi món hiển thị`
      : `${label}: ${issue.path.slice(index >= 0 ? 2 : 0).join('.') || 'dữ liệu'} không hợp lệ (${issue.message})`;
  });
};
