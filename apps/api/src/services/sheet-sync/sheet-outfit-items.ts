import { MAX_ITEMS_PER_OUTFIT, type ImageRef, type OutfitItem, type SyncRunIssueDto } from '@under30ss/shared';
import { buildNewItem, changedFields, patchItem } from '../sheet-import/mapping-sheet-row';
import type { PlannedFetch } from './sheet-image-sources';
import type { ItemRow } from './sheet-outfit-item-rows';
import { rowWarning } from './sheet-outfit-issues';

export interface TrackedItem {
  productCode: string;
  itemId: string;
  imageUrl?: string;
  imageKey?: string;
}

export const PLACEHOLDER_ITEM_IMAGE: ImageRef = { key: 'public/item/placeholder.webp', width: 1, height: 1 };

export const normalizeTracked = (list: readonly TrackedItem[]): string =>
  JSON.stringify(list.map(({ productCode, itemId, imageUrl, imageKey }) => ({ productCode, itemId, imageUrl, imageKey })));

const removeWhere = <T>(list: T[], test: (entry: T) => boolean): void => {
  for (let at = list.length - 1; at >= 0; at -= 1) if (test(list[at]!)) list.splice(at, 1);
};

export interface ComposedItems {
  items: OutfitItem[];
  tracked: TrackedItem[];
  /** Changes that need no download (patched fields, removed items). */
  changed: boolean;
  fetches: PlannedFetch[];
  issues: SyncRunIssueDto[];
}

interface ComposeInput {
  outfitKey: string;
  existing: readonly OutfitItem[];
  tracked: readonly TrackedItem[];
  rows: readonly ItemRow[];
  listedCodes: ReadonlySet<string>;
  /** Items the sync created may be removed only when the item tab itself was read with data. */
  canRemove: boolean;
  /** Called when a download finished or was given up, so the plan can flag the outfit as changed. */
  onImageChange(): void;
}

/**
 * Applies the item rows to the outfit's items. Sheet owns the fields it has; items added by hand stay, and only
 * items the sync created (tracked) are removed when their code leaves the Sheet.
 */
export const composeItems = (input: ComposeInput): ComposedItems => {
  const issues: SyncRunIssueDto[] = [];
  const fetches: PlannedFetch[] = [];
  const items = input.existing.map((item) => ({ ...item }));
  const tracked = input.tracked.filter((entry) => items.some((item) => item.id === entry.itemId)).map((entry) => ({ ...entry }));
  let changed = tracked.length !== input.tracked.length;

  for (const row of input.rows) {
    const index = items.findIndex((item) => item.productCode === row.code);
    if (index >= 0) {
      const next = patchItem(items[index]!, row.input, row.product);
      if (changedFields(items[index]!, next).length > 0) changed = true;
      items[index] = next;
      const entry = tracked.find((candidate) => candidate.itemId === next.id);
      const url = row.product.imageUrl;
      if (entry && url && url !== entry.imageUrl && entry.imageKey === next.image.key) {
        fetches.push({
          kind: 'item',
          label: `ảnh món ${row.code}`,
          fetchUrl: url,
          drive: false,
          blocksOutfit: false,
          onStored: (image) => {
            const at = items.findIndex((item) => item.id === next.id);
            if (at >= 0) items[at] = { ...items[at]!, image };
            Object.assign(entry, { imageUrl: url, imageKey: image.key });
            input.onImageChange();
          },
          onUnavailable: () => undefined,
        });
      }
      continue;
    }
    if (!row.product.imageUrl) {
      issues.push(rowWarning('outfitProduct', row.row, `${input.outfitKey}/${row.code}`, `SP ${row.code} chưa có ảnh nên chưa tạo được món`));
      continue;
    }
    if (items.length >= MAX_ITEMS_PER_OUTFIT) {
      issues.push(rowWarning('outfitProduct', row.row, `${input.outfitKey}/${row.code}`, `Outfit đã có ${MAX_ITEMS_PER_OUTFIT} món, bỏ qua SP ${row.code}`));
      continue;
    }
    const item = buildNewItem(row.input, row.product, PLACEHOLDER_ITEM_IMAGE, items);
    const entry: TrackedItem = { productCode: row.code, itemId: item.id };
    items.push(item);
    tracked.push(entry);
    fetches.push({
      kind: 'item',
      label: `ảnh món ${row.code}`,
      fetchUrl: row.product.imageUrl,
      drive: false,
      blocksOutfit: false,
      onStored: (image) => {
        const at = items.findIndex((candidate) => candidate.id === item.id);
        if (at >= 0) items[at] = { ...items[at]!, image };
        Object.assign(entry, { imageUrl: row.product.imageUrl, imageKey: image.key });
        input.onImageChange();
      },
      onUnavailable: () => {
        removeWhere(items, (candidate) => candidate.id === item.id);
        removeWhere(tracked, (candidate) => candidate.itemId === item.id);
      },
    });
  }

  if (input.canRemove) {
    const gone = new Set(tracked.filter((entry) => !input.listedCodes.has(entry.productCode)).map((entry) => entry.itemId));
    if (gone.size > 0) {
      removeWhere(items, (item) => gone.has(item.id));
      removeWhere(tracked, (entry) => gone.has(entry.itemId));
      changed = true;
    }
  }
  return { items, tracked, changed, fetches, issues };
};
