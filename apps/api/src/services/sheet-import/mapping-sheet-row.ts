import { randomUUID } from 'node:crypto';
import { catalogueItemFields, type Anchor, type ImageRef, type OutfitItem, type ProductInput } from '@under30ss/shared';
import { parseBool, parseCount, parseRatio, parseSide, plainTextCell } from './sheet-cell-parsers';
import type { SheetDataRow, SheetTable } from './sheet-table';

export const ITEM_NAME_MAX = 80;

export interface MappingRowInput {
  code: string;
  variant?: string;
  order?: number;
  displayName?: string;
  onLookbook?: boolean;
  side?: 'left' | 'right';
  anchor?: Anchor;
}

/**
 * Reads the optional columns of one mapping row. Blank cells leave the item as it is, except a blank
 * "Có trên lookbook" (when that column exists): it hides the item, by design.
 */
export const parseMappingRow = (table: SheetTable, row: SheetDataRow, code: string): { input: MappingRowInput; errors: string[]; warnings: string[] } => {
  const errors: string[] = [];
  const warnings: string[] = [];
  const raw = (field: string): string => table.cell(row, field) ?? '';
  // Text columns never keep a formula (Google sync keeps =HYPERLINK( / =IMAGE( cells for the link columns).
  const text = (field: string): string => plainTextCell(raw(field));
  const input: MappingRowInput = { code };

  if (text('variant')) input.variant = text('variant');
  const displayName = text('displayName');
  if (displayName) {
    if (displayName.length > ITEM_NAME_MAX) errors.push(`Tên hiển thị dài quá ${ITEM_NAME_MAX} ký tự`);
    else input.displayName = displayName;
  }
  const order = parseCount(raw('order'));
  if (order.error) errors.push(order.error);
  else if (order.value !== undefined) input.order = order.value;
  if (table.has('onLookbook')) {
    const shown = parseBool(raw('onLookbook'));
    if (shown.error) errors.push(shown.error);
    else input.onLookbook = shown.value;
  }
  const side = parseSide(raw('side'));
  if (side.error) errors.push(side.error);
  else if (side.value) input.side = side.value;

  const x = parseRatio(raw('x'));
  const y = parseRatio(raw('y'));
  if (x.error || y.error) errors.push((x.error ?? y.error)!);
  else if (x.value !== undefined && y.value !== undefined) input.anchor = { x: Math.round(x.value * 10_000) / 100, y: Math.round(y.value * 10_000) / 100 };
  else if (x.value !== undefined || y.value !== undefined) warnings.push('Cần nhập cả X và Y mới đặt được điểm neo');
  return { input, errors, warnings };
};

const setOrDelete = <K extends keyof OutfitItem>(item: OutfitItem, key: K, value: OutfitItem[K] | undefined | false): void => {
  if (value === undefined || value === false) delete item[key];
  else item[key] = value;
};

/** Catalogue data wins: the one shared rule (`catalogueItemFields`), same as propagation. */
const applyCatalogue = (item: OutfitItem, product: ProductInput | undefined): void => {
  if (!product) return;
  const fields = catalogueItemFields(product);
  setOrDelete(item, 'price', fields.price);
  setOrDelete(item, 'isFlashSale', fields.isFlashSale);
  if (fields.affiliateUrl !== undefined) item.affiliateUrl = fields.affiliateUrl;
};

// Percent units. Exports round ratios to 3 decimals, so a round trip may drift by less than this.
const ANCHOR_TOLERANCE = 0.05;

const sameAnchor = (a: Anchor | undefined, b: Anchor | undefined): boolean =>
  a === undefined || b === undefined ? a === b : Math.abs(a.x - b.x) < ANCHOR_TOLERANCE && Math.abs(a.y - b.y) < ANCHOR_TOLERANCE;

const patchFields = (item: OutfitItem, input: MappingRowInput): void => {
  if (input.displayName) item.name = input.displayName;
  if (input.variant) item.variant = input.variant;
  if (input.side) item.side = input.side;
  if (input.order !== undefined) item.order = input.order;
  if (input.anchor && !sameAnchor(item.anchor, input.anchor)) item.anchor = input.anchor;
  if (input.onLookbook !== undefined) setOrDelete(item, 'hidden', input.onLookbook ? undefined : true);
};

export const patchItem = (item: OutfitItem, input: MappingRowInput, product: ProductInput | undefined): OutfitItem => {
  const next: OutfitItem = { ...item };
  patchFields(next, input);
  applyCatalogue(next, product);
  return next;
};

const TRACKED: (keyof OutfitItem)[] = ['name', 'variant', 'side', 'order', 'anchor', 'hidden', 'price', 'isFlashSale', 'affiliateUrl'];

export const changedFields = (before: OutfitItem, after: OutfitItem): string[] =>
  TRACKED.filter((key) => (key === 'anchor' ? !sameAnchor(before.anchor, after.anchor) : JSON.stringify(before[key]) !== JSON.stringify(after[key])));

/** Where a new item goes: the sheet's side/order when given, else the emptier side and the end of that side. */
export const placeNewItem = (items: OutfitItem[], input: MappingRowInput): { side: 'left' | 'right'; order: number } => {
  const left = items.filter((item) => item.side === 'left').length;
  const side = input.side ?? (left <= items.length - left ? 'left' : 'right');
  const orders = items.filter((item) => item.side === side).map((item) => item.order);
  return { side, order: input.order ?? (orders.length > 0 ? Math.max(...orders) + 1 : 0) };
};

export const buildNewItem = (input: MappingRowInput, product: ProductInput, image: ImageRef, items: OutfitItem[]): OutfitItem => {
  const item: OutfitItem = {
    id: randomUUID(),
    name: (input.displayName ?? product.name).slice(0, ITEM_NAME_MAX),
    image,
    ...placeNewItem(items, input),
    affiliateUrl: '',
    productCode: input.code,
  };
  patchFields(item, { ...input, displayName: undefined, side: undefined, order: undefined });
  applyCatalogue(item, product);
  return item;
};
