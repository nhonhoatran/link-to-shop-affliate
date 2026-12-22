import { isPublishStatus, type SyncRunIssueDto, type SyncStatusValueDto } from '@under30ss/shared';
import { plainTextCell } from '../sheet-import/sheet-cell-parsers';
import type { SheetTable } from '../sheet-import/sheet-table';
import { rowError, rowInfo, rowWarning } from './sheet-outfit-issues';
import { parseOutfitCode } from './sheet-outfit-rows';

const COLLECTION_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/;

export const collectionKeyOf = (code: string): string => `sheet:collection:${code}`;

/** "C01" (case-insensitive, normalised to upper case); null when the cell is not a collection code. */
export const parseCollectionCode = (cell: string): string | null => {
  const text = cell.trim();
  return COLLECTION_CODE_PATTERN.test(text) ? text.toUpperCase() : null;
};

export interface CollectionRow {
  row: number;
  code: string;
  name: string;
  description: string;
  pagePath: string;
  statusText: string;
  wantsPublished: boolean;
  countCell: string;
}

export interface ParsedCollectionTab {
  rows: CollectionRow[];
  /** Every readable code in the tab, including rows dropped by a rule: a dropped row is not a removed row. */
  presentCodes: Set<string>;
  issues: SyncRunIssueDto[];
  statusValues: SyncStatusValueDto[];
  errorRows: number;
  /** Rows whose code cannot be read (they may belong to any collection). */
  unreadableRows: number;
}

/** `publishAll` makes every row want to be published, whatever its status cell says. */
export const parseCollectionTab = (table: SheetTable, publishWords: readonly string[], publishAll = false): ParsedCollectionTab => {
  const issues: SyncRunIssueDto[] = [];
  const presentCodes = new Set<string>();
  const byCode = new Map<string, number[]>();
  const candidates: CollectionRow[] = [];
  const statusCounts = new Map<string, { count: number; published: boolean }>();
  let errorRows = 0;
  let unreadableRows = 0;

  for (const entry of table.rows) {
    const text = (field: string): string => plainTextCell(table.cell(entry, field) ?? '');
    const cell = text('code');
    const code = parseCollectionCode(cell);
    if (code === null) {
      unreadableRows += 1;
      errorRows += 1;
      issues.push(rowError('collection', entry.row, '', cell ? `Mã collection "${cell}" không hợp lệ (ví dụ C01)` : 'Thiếu mã collection'));
      continue;
    }
    presentCodes.add(code);
    byCode.set(code, [...(byCode.get(code) ?? []), entry.row]);
    const statusText = text('status');
    const wantsPublished = publishAll || isPublishStatus(statusText, publishWords);
    if (statusText) {
      const seen = statusCounts.get(statusText) ?? { count: 0, published: wantsPublished };
      statusCounts.set(statusText, { ...seen, count: seen.count + 1 });
    }
    candidates.push({ row: entry.row, code, name: text('name'), description: text('description'), pagePath: text('pagePath'), statusText, wantsPublished, countCell: text('outfitCount') });
  }

  const rows = candidates.filter((candidate) => {
    const rowNumbers = byCode.get(candidate.code)!;
    if (rowNumbers.length === 1) return true;
    errorRows += 1;
    if (candidate.row === rowNumbers[0]) issues.push(rowError('collection', candidate.row, candidate.code, `Mã collection ${candidate.code} trùng ở các dòng ${rowNumbers.join(', ')} — bỏ qua tất cả`));
    return false;
  });
  const statusValues = [...statusCounts].map(([value, info]): SyncStatusValueDto => ({ tab: 'collection', value, ...info }));
  return { rows, presentCodes, issues, statusValues, errorRows, unreadableRows };
};

export interface MembershipRow {
  row: number;
  outfitNumber: number;
  order: number;
}

export interface ParsedMembershipTab {
  /** Usable rows per collection code, sorted by "Thứ tự" (Sheet order breaks ties). */
  byCollection: Map<string, MembershipRow[]>;
  /** Every row naming a readable collection code, usable or not (what the Sheet's own count formula sees). */
  rowsPerCode: Map<string, number>;
  validRows: number;
  issues: SyncRunIssueDto[];
  errorRows: number;
  /** Rows whose collection or outfit code cannot be read: they may be the very membership that looks "removed". */
  unreadableRows: number;
}

export interface MembershipContext {
  /** Every code readable in the collection tab. */
  collectionCodes: ReadonlySet<string>;
  outfitExists: (number: number) => boolean;
}

export const parseMembershipTab = (table: SheetTable, { collectionCodes, outfitExists }: MembershipContext): ParsedMembershipTab => {
  const byCollection = new Map<string, MembershipRow[]>();
  const rowsPerCode = new Map<string, number>();
  const issues: SyncRunIssueDto[] = [];
  const seenPairs = new Set<string>();
  let errorRows = 0;
  let unreadableRows = 0;
  let validRows = 0;

  for (const entry of table.rows) {
    const codeCell = (table.cell(entry, 'code') ?? '').trim();
    const outfitCell = (table.cell(entry, 'outfitNumber') ?? '').trim();
    const code = parseCollectionCode(codeCell);
    const number = parseOutfitCode(outfitCell);
    const key = code && number !== null ? `${code}/#${number}` : `membership-row-${entry.row}`;
    const fail = (message: string, unreadable = false): void => {
      errorRows += 1;
      if (unreadable) unreadableRows += 1;
      issues.push(rowError('collectionOutfit', entry.row, key, message));
    };
    if (code === null) {
      fail(codeCell ? `Mã collection "${codeCell}" không hợp lệ (ví dụ C01)` : 'Thiếu mã collection', true);
      continue;
    }
    rowsPerCode.set(code, (rowsPerCode.get(code) ?? 0) + 1);
    if (number === null) {
      fail(outfitCell ? `Mã outfit "${outfitCell}" không hợp lệ (ví dụ #14)` : 'Thiếu mã outfit', true);
      continue;
    }
    if (!collectionCodes.has(code)) {
      fail(`Mã collection ${code} không có trong tab collection`);
      continue;
    }
    if (!outfitExists(number)) {
      fail(`Outfit #${number} chưa có trên web (không có trong tab outfit hoặc chưa tạo được)`);
      continue;
    }
    if (seenPairs.has(key)) {
      fail(`Outfit #${number} đã được liệt kê trong ${code} ở dòng trên — bỏ qua dòng này`);
      continue;
    }
    seenPairs.add(key);
    const orderCell = (table.cell(entry, 'order') ?? '').trim();
    const order = /^\d+$/.test(orderCell) ? Number(orderCell) : Number.POSITIVE_INFINITY;
    if (!Number.isFinite(order)) issues.push(rowWarning('collectionOutfit', entry.row, key, 'Thứ tự trong collection thiếu hoặc không phải số — xếp cuối danh sách'));
    byCollection.set(code, [...(byCollection.get(code) ?? []), { row: entry.row, outfitNumber: number, order }]);
    validRows += 1;
  }
  for (const rows of byCollection.values()) rows.sort((a, b) => (a.order === b.order ? a.row - b.row : a.order - b.order));
  return { byCollection, rowsPerCode, validRows, issues, errorRows, unreadableRows };
};

/** Info when the formula-filled "Số outfit (tự đếm)" disagrees with the membership tab. */
export const countMismatch = (row: CollectionRow, counted: number): SyncRunIssueDto[] =>
  /^\d+$/.test(row.countCell) && Number(row.countCell) !== counted
    ? [rowInfo('collection', row.row, row.code, `"Số outfit (tự đếm)" ghi ${row.countCell} nhưng tab collection_outfit có ${counted} dòng ${row.code}`)]
    : [];
