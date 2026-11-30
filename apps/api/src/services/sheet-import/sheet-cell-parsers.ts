import type { CommissionUnit } from '@under30ss/shared';

/** A parsed cell: `value` is undefined for an empty cell; `error` is set when the text is not understood. */
export interface CellResult<T> {
  value?: T;
  error?: string;
}

const removeDiacritics = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd');

/** Lower-case, accent-free, runs of non-alphanumerics collapsed to one space: "Mã SP" -> "ma sp". */
export const normalizeHeader = (text: string): string =>
  removeDiacritics(text).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const IMAGE_FORMULA = /^=\s*(?:IMAGE|HYPERLINK)\s*\(\s*"([^"]+)"/i;
const HYPERLINK_FORMULA = /^=\s*HYPERLINK\s*\(\s*"([^"]+)"/i;

/** `=IMAGE("https://...")` / `=HYPERLINK("https://...", "label")` (formulas shown) or a bare https URL; anything else gives undefined. */
export const extractImageUrl = (cell: string): string | undefined => {
  const text = cell.trim();
  const formula = IMAGE_FORMULA.exec(text);
  const candidate = formula ? formula[1]!.trim() : text;
  return /^https:\/\/\S+$/i.test(candidate) ? candidate : undefined;
};

/** The URL of `=HYPERLINK("url", "label")`; any other text is returned as typed (the schema validates it). */
export const extractLinkUrl = (cell: string): string => {
  const text = cell.trim();
  const formula = HYPERLINK_FORMULA.exec(text);
  return formula ? formula[1]!.trim() : text;
};

// Both argument separators: "," (English locale) and ";" (Vietnamese and other comma-decimal locales).
const HYPERLINK_WITH_LABEL = /^=\s*HYPERLINK\s*\(\s*"([^"]*)"\s*(?:[,;]\s*"([^"]*)"\s*)?\)\s*$/i;
const IMAGE_ONLY = /^=\s*IMAGE\s*\(/i;

/**
 * Text columns (name, display name, variant, note): the sheet may hold kept formulas, which must never be
 * stored as text. `=HYPERLINK("url", "label")` becomes its label (the URL when there is none); `=IMAGE(…)` is empty.
 */
export const plainTextCell = (cell: string): string => {
  const text = cell.trim();
  if (IMAGE_ONLY.test(text)) return '';
  const link = HYPERLINK_WITH_LABEL.exec(text);
  return link ? (link[2] ?? link[1] ?? '').trim() : text;
};

const SCALE: Record<string, number> = { k: 1_000, nghin: 1_000, ngan: 1_000, tr: 1_000_000, trieu: 1_000_000, m: 1_000_000 };
const CURRENCY_SUFFIX = /\s*(vnd|dong|d|₫)$/;
const THOUSANDS = /^\d{1,3}(?:[.,]\d{3})+$/;

/** Integer from "289.000", "289,000", "289k", "1,2tr"; null when not understood. */
const parseScaledInteger = (raw: string): number | null => {
  const text = removeDiacritics(raw).toLowerCase().replace(/\s+/g, ' ').trim().replace(CURRENCY_SUFFIX, '').trim();
  const scaled = /^(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|tr|trieu|m)$/.exec(text);
  if (scaled) return Math.round(Number(scaled[1]!.replace(',', '.')) * SCALE[scaled[2]!]!);
  if (/^\d+$/.test(text)) return Number(text);
  if (THOUSANDS.test(text)) return Number(text.replace(/[.,]/g, ''));
  return null;
};

export const parseVnd = (cell: string): CellResult<number> => {
  if (!cell.trim()) return {};
  const value = parseScaledInteger(cell);
  if (value === null) return { error: `Không hiểu giá "${cell.trim()}"` };
  if (value < 1) return { error: 'Giá phải lớn hơn 0' };
  return { value };
};

export const parseCount = (cell: string): CellResult<number> => {
  if (!cell.trim()) return {};
  const value = parseScaledInteger(cell);
  return value === null ? { error: `Không hiểu số "${cell.trim()}"` } : { value };
};

const TRUE_WORDS = new Set(['x', 'co', 'yes', 'true', '1', '✓', '✔', 'y']);
const FALSE_WORDS = new Set(['', 'khong', 'no', 'false', '0', 'n']);

/** Empty counts as "no". */
export const parseBool = (cell: string): CellResult<boolean> => {
  const text = removeDiacritics(cell).toLowerCase().trim();
  if (TRUE_WORDS.has(text)) return { value: true };
  if (FALSE_WORDS.has(text)) return { value: false };
  return { error: `Không hiểu giá trị Có/Không "${cell.trim()}"` };
};

/** Ratio 0-1. "50%" and numbers above 1 (up to 100) are percentages; the decimal comma is accepted. */
export const parseRatio = (cell: string): CellResult<number> => {
  const text = cell.trim();
  if (!text) return {};
  const match = /^(\d+(?:[.,]\d+)?)\s*(%)?$/.exec(text);
  if (!match) return { error: `Không hiểu tọa độ "${text}"` };
  const number = Number(match[1]!.replace(',', '.'));
  const ratio = match[2] || number > 1 ? number / 100 : number;
  if (ratio > 1) return { error: `Tọa độ "${text}" phải từ 0 đến 1 (hoặc 0–100%)` };
  return { value: ratio };
};

export const parseSide = (cell: string): CellResult<'left' | 'right'> => {
  const text = removeDiacritics(cell).toLowerCase().trim();
  if (!text) return {};
  if (['trai', 'left', 'l', 't'].includes(text)) return { value: 'left' };
  if (['phai', 'right', 'r', 'p'].includes(text)) return { value: 'right' };
  return { error: `Không hiểu bên "${cell.trim()}" (trái/phải)` };
};

export interface Commission {
  value?: number;
  unit?: CommissionUnit;
  /** True when a number was given without a unit. */
  unverified?: boolean;
}

export const UNVERIFIED_COMMISSION_WARNING = 'Chưa xác minh đơn vị hoa hồng (% hay đ), giá trị chưa dùng để tính';

/** "10%" is percent; "15.000đ"/"15k" is dong; a plain number keeps no unit until someone verifies it. */
export const parseCommission = (cell: string): CellResult<Commission> => {
  const text = cell.trim();
  if (!text) return {};
  const percent = /^(\d+(?:[.,]\d+)?)\s*%$/.exec(text);
  if (percent) {
    const value = Number(percent[1]!.replace(',', '.'));
    return value > 100 ? { error: 'Hoa hồng phần trăm không quá 100%' } : { value: { value, unit: 'percent' } };
  }
  if (/[^\d\s.,]/.test(text)) {
    const vnd = parseScaledInteger(text);
    return vnd === null ? { error: `Không hiểu hoa hồng "${text}"` } : { value: { value: vnd, unit: 'vnd' } };
  }
  const plain = THOUSANDS.test(text) ? Number(text.replace(/[.,]/g, '')) : Number(text.replace(',', '.'));
  if (!Number.isFinite(plain)) return { error: `Không hiểu hoa hồng "${text}"` };
  return { value: { value: plain, unverified: true } };
};
