import { SHEET_ROW_ACTIONS, type SheetImportResult, type SheetImportRowResult, type SheetRowAction } from '@under30ss/shared';
import type { SheetTable } from './sheet-table';

export const summarize = (rows: SheetImportRowResult[]): Record<SheetRowAction, number> => {
  const summary = Object.fromEntries(SHEET_ROW_ACTIONS.map((action) => [action, 0])) as Record<SheetRowAction, number>;
  for (const row of rows) summary[row.action] += 1;
  return summary;
};

export const buildResult = (
  table: SheetTable,
  rows: SheetImportRowResult[],
  extra: { applied?: boolean; messages?: string[]; propagatedOutfits?: number } = {},
): SheetImportResult => ({
  applied: extra.applied ?? false,
  headerRow: table.headerRow,
  columns: table.columns,
  unknownHeaders: table.unknownHeaders,
  missingRequired: table.missingRequired,
  rows,
  summary: summarize(rows),
  messages: extra.messages ?? [],
  propagatedOutfits: extra.propagatedOutfits ?? 0,
});

/** The sheet has no usable header or lacks a required column: nothing can be read or applied. */
export const isUnreadable = (table: SheetTable): boolean => table.headerRow === 0 || table.missingRequired.length > 0;

// Words of the sheet for the required columns; `missingRequired` itself keeps the field keys for the client.
const REQUIRED_COLUMN_LABELS: Record<string, string> = { code: 'Mã SP', productCode: 'Mã SP', outfitNumber: 'Mã outfit' };

export const unreadableMessages = (table: SheetTable): string[] =>
  table.headerRow === 0
    ? ['Không tìm thấy hàng tiêu đề (cần ít nhất 2 cột có tên quen thuộc trong 10 dòng đầu)']
    : [`Thiếu cột bắt buộc: ${table.missingRequired.map((field) => REQUIRED_COLUMN_LABELS[field] ?? field).join(', ')}`];
