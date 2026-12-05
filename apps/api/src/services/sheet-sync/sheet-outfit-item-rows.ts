import { normalizeProductCode, productCodeSchema, type ProductInput, type SyncRunIssueDto } from '@under30ss/shared';
import { parseMappingRow, type MappingRowInput } from '../sheet-import/mapping-sheet-row';
import type { SheetTable } from '../sheet-import/sheet-table';
import { rowError, rowInfo, rowWarning } from './sheet-outfit-issues';
import { parseOutfitCode } from './sheet-outfit-rows';

export interface ItemRow {
  row: number;
  code: string;
  input: MappingRowInput;
  product: ProductInput;
}

export interface ParsedItemTab {
  /** Valid item rows per outfit number, in Sheet order. */
  byOutfit: Map<number, ItemRow[]>;
  /** Every product code the Sheet lists per outfit, valid or not: a code that is still listed is never "removed". */
  listedCodes: Map<number, Set<string>>;
  /** Number of rows per outfit regardless of validity (for the "Số món" cross-check). */
  rowCount: Map<number, number>;
  validRows: number;
  issues: SyncRunIssueDto[];
  errorRows: number;
}

const BOTH_MISSING = 'Thiếu X, Y nên chưa có điểm neo (outfit đã đăng cần điểm neo cho mọi món hiện)';

/** `outfitNumbers`: every outfit code readable in the outfit tab (valid rows or not). */
export const parseItemTab = (table: SheetTable, outfitNumbers: ReadonlySet<number>, validOutfits: ReadonlySet<number>, products: ReadonlyMap<string, ProductInput>): ParsedItemTab => {
  const byOutfit = new Map<number, ItemRow[]>();
  const listedCodes = new Map<number, Set<string>>();
  const rowCount = new Map<number, number>();
  const issues: SyncRunIssueDto[] = [];
  let errorRows = 0;
  let validRows = 0;

  for (const entry of table.rows) {
    const outfitCell = (table.cell(entry, 'outfitNumber') ?? '').trim();
    const code = normalizeProductCode(table.cell(entry, 'productCode') ?? '');
    const number = parseOutfitCode(outfitCell);
    const key = number !== null && code ? `#${number}/${code}` : `item-row-${entry.row}`;
    const fail = (message: string): void => {
      errorRows += 1;
      issues.push(rowError('outfitProduct', entry.row, key, message));
    };
    if (number === null) {
      fail(outfitCell ? `Mã outfit "${outfitCell}" không hợp lệ (ví dụ #14)` : 'Thiếu mã outfit');
      continue;
    }
    rowCount.set(number, (rowCount.get(number) ?? 0) + 1);
    if (!outfitNumbers.has(number)) {
      fail(`Mã outfit #${number} không có trong tab outfit`);
      continue;
    }
    if (!productCodeSchema.safeParse(code).success) {
      fail(code ? `Mã SP "${code}" không hợp lệ` : 'Thiếu mã SP');
      continue;
    }
    const listed = listedCodes.get(number) ?? new Set<string>();
    listedCodes.set(number, listed);
    const duplicate = listed.has(code);
    listed.add(code);
    if (duplicate) {
      fail(`Cặp outfit #${number} + SP ${code} xuất hiện nhiều lần — chỉ dùng dòng đầu`);
      continue;
    }
    const product = products.get(code);
    if (!product) {
      fail(`Mã SP ${code} không có trong danh mục (tab sản phẩm)`);
      continue;
    }
    const parsed = parseMappingRow(table, entry, code);
    if (parsed.errors.length > 0) {
      fail(parsed.errors.join('; '));
      continue;
    }
    if (!validOutfits.has(number)) {
      issues.push(rowInfo('outfitProduct', entry.row, key, `Outfit #${number} có lỗi ở tab outfit nên dòng món chưa được áp dụng`));
      continue;
    }
    for (const warning of parsed.warnings) issues.push(rowWarning('outfitProduct', entry.row, key, warning));
    if (!parsed.input.anchor && parsed.warnings.length === 0) issues.push(rowWarning('outfitProduct', entry.row, key, BOTH_MISSING));
    byOutfit.set(number, [...(byOutfit.get(number) ?? []), { row: entry.row, code, input: parsed.input, product }]);
    validRows += 1;
  }
  return { byOutfit, listedCodes, rowCount, validRows, issues, errorRows };
};
