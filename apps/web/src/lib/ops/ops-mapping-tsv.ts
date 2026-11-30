import type { OutfitItem } from '@under30ss/shared';

export type MappingItem = Pick<OutfitItem, 'name' | 'side' | 'order' | 'anchor' | 'productCode' | 'variant' | 'hidden'>;

export const MAPPING_TSV_HEADER = ['Mã outfit', 'Mã SP', 'Biến thể', 'Thứ tự', 'Tên hiển thị', 'Có trên lookbook', 'X', 'Y'] as const;

/** Anchor is stored as percent (0-100); the Sheet keeps a 0-1 ratio with three decimals (SOP: 0.503). */
export const anchorToRatio = (percent: number): string => String(Math.round((percent / 100) * 1000) / 1000);

/** A tab or line break inside a cell would shift the columns when pasted into the Sheet. */
const cell = (value: string | undefined): string => (value ?? '').replace(/[\t\r\n]+/g, ' ').trim();

/** Free text that starts with = + - @ would run as a formula when pasted into Sheets, so it gets a leading apostrophe. */
const textCell = (value: string | undefined): string => {
  const clean = cell(value);
  return /^[=+\-@]/.test(clean) ? `'${clean}` : clean;
};

/**
 * TSV for the "outfit_product" tab: header plus one row per item (hidden ones too, flagged "Không").
 * Rows follow the poster's reading order — left column top to bottom, then the right column — and "Thứ tự"
 * counts 1..n across both columns, so the sheet (which has no side column) keeps one unambiguous order.
 */
export const buildMappingTsv = (outfitNumber: number | undefined, items: readonly MappingItem[]): string => {
  const ordered = (['left', 'right'] as const).flatMap((side) =>
    items
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => item.side === side)
      .sort((a, b) => a.item.order - b.item.order || a.index - b.index),
  );
  const rows = ordered.map(({ item }, position) => [
    outfitNumber === undefined ? '' : String(outfitNumber),
    textCell(item.productCode),
    textCell(item.variant),
    String(position + 1),
    textCell(item.name),
    item.hidden ? 'Không' : 'Có',
    item.anchor ? anchorToRatio(item.anchor.x) : '',
    item.anchor ? anchorToRatio(item.anchor.y) : '',
  ]);
  return [MAPPING_TSV_HEADER, ...rows].map((row) => row.join('\t')).join('\n');
};
