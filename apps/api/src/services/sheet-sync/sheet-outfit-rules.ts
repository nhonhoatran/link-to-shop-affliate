import { normalizeStatusWord, type ImageRef, type OutfitItem, type SyncRunIssueDto } from '@under30ss/shared';
import { outfitRuleMessages } from '../sheet-import/outfit-rule-messages';
import type { ItemRow } from './sheet-outfit-item-rows';
import { rowInfo, typedIssue } from './sheet-outfit-issues';
import type { OutfitRow } from './sheet-outfit-rows';

/**
 * Why an outfit that should be published cannot be: the admin form rules (the same helper the manual import uses),
 * plus at least one visible item (the sync must not put an empty page online); empty when it can.
 */
export const publishBlockers = (body: { slug: string; title: string; modelImage: ImageRef; items: OutfitItem[] }): string[] => {
  const messages = outfitRuleMessages({ ...body, status: 'published', showArrows: false }, body.items);
  if (!body.items.some((item) => !item.hidden)) messages.push('Outfit chưa có món nào hiện trên lookbook');
  return [...new Set(messages)];
};

const signature = (row: OutfitRow, items: readonly ItemRow[]): string =>
  JSON.stringify([normalizeStatusWord(row.title), row.image?.driveId ?? row.image?.url ?? '', items.map((item) => item.code).sort()]);

/** Rules that look across rows: duplicate content, and cells that disagree with the rest of the Sheet (info only). */
export const crossRowIssues = (rows: readonly OutfitRow[], itemsByOutfit: ReadonlyMap<number, ItemRow[]>, rowCount: ReadonlyMap<number, number>): SyncRunIssueDto[] => {
  const issues: SyncRunIssueDto[] = [];
  const groups = new Map<string, OutfitRow[]>();
  for (const row of rows) {
    const items = itemsByOutfit.get(row.number) ?? [];
    if (row.title) groups.set(signature(row, items), [...(groups.get(signature(row, items)) ?? []), row]);
    const counted = rowCount.get(row.number) ?? 0;
    if (/^\d+$/.test(row.itemCountCell) && Number(row.itemCountCell) !== counted) {
      issues.push(rowInfo('outfit', row.row, row.key, `"Số món (tự đếm)" ghi ${row.itemCountCell} nhưng tab món có ${counted} dòng`));
    }
    // Only a bare number counts ("/14"); a slug that happens to end in digits ("/mua-he-2026") is not a code.
    const pathNumber = /(?:^|\/)(\d+)\/?$/.exec(row.pagePath)?.[1];
    if (pathNumber !== undefined && Number(pathNumber) !== row.number) {
      issues.push(rowInfo('outfit', row.row, row.key, `Số trong "Link trang" (${pathNumber}) khác mã outfit ${row.key}`));
    }
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    for (const row of group) {
      const others = group.filter((other) => other !== row).map((other) => other.key);
      issues.push(typedIssue('sheet-duplicate-content', 'warning', 'outfit', row.row, row.key, `Trùng nội dung (tên, ảnh mẫu, danh sách món) với outfit ${others.join(', ')}`));
    }
  }
  return issues;
};
