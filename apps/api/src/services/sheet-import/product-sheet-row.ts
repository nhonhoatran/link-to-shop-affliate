import { productInputSchema, type ProductInput } from '@under30ss/shared';
import {
  UNVERIFIED_COMMISSION_WARNING,
  extractImageUrl,
  extractLinkUrl,
  parseBool,
  parseCommission,
  parseCount,
  parseVnd,
  plainTextCell,
} from './sheet-cell-parsers';
import type { SheetDataRow, SheetTable } from './sheet-table';

export interface ProductRowPlan {
  candidate?: ProductInput;
  changes: string[];
  errors: string[];
  warnings: string[];
}

const FLASH_HINT = /flash/i;
// "Flash 199k" or "199k (flash sale)": the word marks the deal, the rest is the price.
const FLASH_WORDS = /\(?\s*flash(?:\s*sale)?\s*\)?/gi;
const FIELD_LABELS: Record<string, string> = {
  code: 'Mã SP',
  name: 'Tên',
  affiliateUrl: 'Link affiliate (phải là https)',
  imageUrl: 'Ảnh (phải là https)',
  price: 'Giá',
  variants: 'Biến thể',
  note: 'Ghi chú',
  commissionValue: 'Hoa hồng',
};

const diff = (candidate: ProductInput, existing: ProductInput | undefined): string[] => {
  const keys = new Set([...Object.keys(candidate), ...Object.keys(existing ?? {})]);
  keys.delete('code');
  const record = (value: ProductInput | undefined) => (value ?? {}) as Record<string, unknown>;
  return [...keys].filter((key) => record(candidate)[key] !== record(existing)[key] && (existing || record(candidate)[key] !== ''));
};

/**
 * Merges one sheet row over the stored product: empty cells keep the old value, so a partial sheet never
 * wipes data. A new product needs a name. Returns the merged input plus what changed.
 */
export const planProductRow = (table: SheetTable, row: SheetDataRow, code: string, existing: ProductInput | undefined): ProductRowPlan => {
  const errors: string[] = [];
  const warnings: string[] = [];
  const raw = (field: string): string => table.cell(row, field) ?? '';
  const text = (field: string): string => plainTextCell(raw(field));
  const candidate: ProductInput = { ...(existing ?? { code, name: '', affiliateUrl: '' }) };

  if (text('name')) candidate.name = text('name');
  if (!candidate.name) errors.push('Thiếu tên sản phẩm (bắt buộc khi tạo mới)');
  if (raw('affiliateUrl')) candidate.affiliateUrl = extractLinkUrl(raw('affiliateUrl'));
  if (text('variants')) candidate.variants = text('variants');
  if (text('note')) candidate.note = text('note');

  if (raw('imageUrl')) {
    const url = extractImageUrl(raw('imageUrl'));
    if (url) candidate.imageUrl = url;
    else warnings.push('Không đọc được link ảnh: bật "Hiện công thức" trong Google Sheets rồi copy lại ô =IMAGE("…")');
  }

  const price = parseVnd(raw('price').replace(FLASH_WORDS, ' '));
  if (price.error) errors.push(price.error);
  else if (price.value !== undefined) candidate.price = price.value;
  for (const field of ['soldCount', 'stock'] as const) {
    const count = parseCount(raw(field));
    if (count.error) errors.push(count.error);
    else if (count.value !== undefined) candidate[field] = count.value;
  }

  const commission = parseCommission(raw('commission'));
  if (commission.error) errors.push(commission.error);
  else if (commission.value) {
    const { value, unit, unverified } = commission.value;
    // The same number again must not drop a unit somebody verified earlier.
    if (!(unverified && existing?.commissionValue === value)) {
      candidate.commissionValue = value;
      if (unit) candidate.commissionUnit = unit;
      else delete candidate.commissionUnit;
      if (unverified) warnings.push(UNVERIFIED_COMMISSION_WARNING);
    }
  }

  let flash: boolean | undefined;
  if (table.has('flashSale')) {
    const parsed = parseBool(raw('flashSale'));
    if (parsed.error) errors.push(parsed.error);
    else flash = parsed.value;
  } else if (raw('price').trim() || text('note')) {
    // No flash column: "flash" in this row's price/note decides, so the flag can also be cleared. When both
    // cells are empty nothing is known about the deal and the stored flag stays (empty cells keep old values).
    flash = FLASH_HINT.test(raw('price')) || FLASH_HINT.test(text('note'));
  }
  if (flash === true) candidate.isFlashSale = true;
  else if (flash === false) delete candidate.isFlashSale;

  const parsed = productInputSchema.safeParse(candidate);
  if (!parsed.success && errors.length === 0) {
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0] ?? '');
      errors.push(`${(FIELD_LABELS[field] ?? field) || 'Dữ liệu'} không hợp lệ: ${issue.message}`);
    }
  }
  return { candidate: errors.length === 0 ? candidate : undefined, changes: errors.length === 0 ? diff(candidate, existing) : [], errors, warnings };
};
