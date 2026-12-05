import { isPublishStatus, OUTFIT_TITLE_MAX, outfitNumberSchema, type SyncRunIssueDto, type SyncStatusValueDto } from '@under30ss/shared';
import { plainTextCell } from '../sheet-import/sheet-cell-parsers';
import type { SheetTable } from '../sheet-import/sheet-table';
import { BAD_IMAGE_LINK, parseImageSource, type ImageSource } from './sheet-drive-link';
import { outfitKey, rowError } from './sheet-outfit-issues';

export interface OutfitRow {
  row: number;
  number: number;
  key: string;
  title: string;
  /** Undefined when the cell is blank or not a usable link; `imageProblem` then says why. */
  image?: ImageSource;
  imageProblem?: string;
  pagePath: string;
  statusText: string;
  wantsPublished: boolean;
  itemCountCell: string;
}

export interface ParsedOutfitTab {
  /** Rows that passed the row rules. */
  rows: OutfitRow[];
  /** Every readable code in the tab, including rows dropped by a rule: a dropped row is not a removed row. */
  presentNumbers: Set<number>;
  issues: SyncRunIssueDto[];
  statusValues: SyncStatusValueDto[];
  errorRows: number;
  /** Rows whose code cannot be read (they may belong to any outfit). */
  unreadableRows: number;
}

/** "#14" or "14"; null when it is not an outfit number. */
export const parseOutfitCode = (cell: string): number | null => {
  const match = /^#?\s*(\d+)$/.exec(cell.trim());
  if (!match) return null;
  const parsed = outfitNumberSchema.safeParse(Number(match[1]));
  return parsed.success ? parsed.data : null;
};

export const parseOutfitTab = (table: SheetTable, publishWords: readonly string[]): ParsedOutfitTab => {
  const issues: SyncRunIssueDto[] = [];
  const presentNumbers = new Set<number>();
  const byNumber = new Map<number, number[]>();
  const candidates: OutfitRow[] = [];
  const statusCounts = new Map<string, { count: number; published: boolean }>();
  let errorRows = 0;
  let unreadableRows = 0;
  const fail = (row: number, key: string, message: string): void => {
    errorRows += 1;
    issues.push(rowError('outfit', row, key, message));
  };

  for (const entry of table.rows) {
    const text = (field: string): string => plainTextCell(table.cell(entry, field) ?? '');
    const code = text('outfitNumber');
    const number = parseOutfitCode(code);
    if (number === null) {
      unreadableRows += 1;
      fail(entry.row, '', code ? `Mã outfit "${code}" không hợp lệ (ví dụ #14)` : 'Thiếu mã outfit');
      continue;
    }
    presentNumbers.add(number);
    byNumber.set(number, [...(byNumber.get(number) ?? []), entry.row]);
    const statusText = text('status');
    const wantsPublished = isPublishStatus(statusText, publishWords);
    if (statusText) {
      const seen = statusCounts.get(statusText) ?? { count: 0, published: wantsPublished };
      statusCounts.set(statusText, { ...seen, count: seen.count + 1 });
    }
    const imageCell = (table.cell(entry, 'modelImage') ?? '').trim();
    const image = parseImageSource(imageCell);
    candidates.push({
      row: entry.row,
      number,
      key: outfitKey(number),
      title: text('title'),
      ...(image ? { image } : {}),
      ...(!image && imageCell ? { imageProblem: BAD_IMAGE_LINK } : {}),
      pagePath: text('pagePath'),
      statusText,
      wantsPublished,
      itemCountCell: text('itemCount'),
    });
  }

  const rows = candidates.filter((candidate) => {
    const rowNumbers = byNumber.get(candidate.number)!;
    if (rowNumbers.length > 1) {
      if (candidate.row === rowNumbers[0]) fail(candidate.row, candidate.key, `Mã outfit ${candidate.key} trùng ở các dòng ${rowNumbers.join(', ')} — bỏ qua tất cả`);
      else errorRows += 1;
      return false;
    }
    if (candidate.title.length > OUTFIT_TITLE_MAX) {
      fail(candidate.row, candidate.key, `Tên outfit dài quá ${OUTFIT_TITLE_MAX} ký tự`);
      return false;
    }
    return true;
  });

  const statusValues = [...statusCounts].map(([value, info]): SyncStatusValueDto => ({ tab: 'outfit', value, ...info }));
  return { rows, presentNumbers, issues, statusValues, errorRows, unreadableRows };
};
