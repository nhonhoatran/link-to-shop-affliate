import { normalizeHeader, extractLinkUrl } from '../sheet-import/sheet-cell-parsers';
import { quoteSheetTitle } from '../google-sheets/google-service-account-client';
import { fetchTikTokMetrics } from './tiktok-metrics-extractor';
import type { AffiliateRefreshReport, AffiliateRefreshRow, AffiliateSheetClient, SheetCellWrite, SheetSnapshot } from './affiliate-metrics-types';
import type { ExternalIo } from '../../lib/external-io';

const MAX_CONCURRENCY = 3;
const COLUMN_NAMES = { code: 'ma sp', url: 'link affiliate', price: 'gia d', sold: 'da ban', stock: 'ton kho' } as const;
const columnName = (value: unknown): string => normalizeHeader(String(value ?? ''));
const columnLetter = (index: number): string => {
  let result = '';
  let value = index + 1;
  while (value > 0) {
    const remainder = (value - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    value = Math.floor((value - 1) / 26);
  }
  return result;
};
const cell = (snapshot: SheetSnapshot, row: number, column: number): string => String(snapshot.values[row]?.[column] ?? '').trim();
const rawCell = (snapshot: SheetSnapshot, row: number, column: number): string | number | boolean =>
  snapshot.rawValues ? snapshot.rawValues[row]?.[column] ?? '' : snapshot.formulas?.[row]?.[column] ?? snapshot.values[row]?.[column] ?? '';
const sameNumber = (value: string | number | boolean, expected: number): boolean =>
  typeof value === 'number' ? Number.isSafeInteger(value) && value === expected : typeof value === 'string' && /^\d+$/.test(value.trim()) && Number(value) === expected;
const formulaCell = (snapshot: SheetSnapshot, row: number, column: number): string => String(snapshot.formulas?.[row]?.[column] ?? '').trim();
const sameHeader = (left: SheetSnapshot, right: SheetSnapshot): boolean => {
  const a = left.values[0] ?? [];
  const b = right.values[0] ?? [];
  return a.length === b.length && a.every((value, index) => String(value ?? '').trim() === String(b[index] ?? '').trim());
};
const mapWithLimit = async <T>(values: T[], task: (value: T) => Promise<void>): Promise<void> => {
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < values.length) await task(values[next++]!);
  };
  await Promise.all(Array.from({ length: Math.min(MAX_CONCURRENCY, values.length) }, worker));
};
const headers = (snapshot: SheetSnapshot): Record<keyof typeof COLUMN_NAMES, number> => {
  const header = snapshot.values[0] ?? [];
  const result = {} as Record<keyof typeof COLUMN_NAMES, number>;
  for (const [key, expected] of Object.entries(COLUMN_NAMES) as Array<[keyof typeof COLUMN_NAMES, string]>) {
    const matches = header.flatMap((value, index) => columnName(value) === expected ? [index] : []);
    if (matches.length !== 1) throw new Error(`Cần đúng một cột "${expected}" trong tab đầu tiên`);
    const index = matches[0]!;
    result[key] = index;
  }
  return result;
};

export const refreshAffiliateSheet = async (
  client: AffiliateSheetClient,
  initial: SheetSnapshot,
  apply: boolean,
  io: ExternalIo = {},
  spreadsheetId = '',
): Promise<AffiliateRefreshReport> => {
  const startedAt = new Date().toISOString();
  const columns = headers(initial);
  const rows: AffiliateRefreshRow[] = [];
  const candidates = initial.values.slice(1).map((values, offset) => ({ values, row: offset + 1 })).filter(({ values }) => String(values[columns.url] ?? '').trim());
  await mapWithLimit(candidates, async ({ row }) => {
    const code = cell(initial, row, columns.code);
    const url = extractLinkUrl(cell(initial, row, columns.url));
    const result: AffiliateRefreshRow = { row: row + 1, code, url, status: 'error', messages: [], writes: [] };
    let host: string;
    try {
      host = new URL(url).hostname;
    } catch {
      result.messages.push('Link affiliate không phải URL hợp lệ.');
      rows.push(result);
      return;
    }
    if (!/^(?:www\.)?tiktok\.com$/i.test(host) && !/\.tiktok\.com$/i.test(host)) {
      result.messages.push('Chưa hỗ trợ nguồn này; không ghi đè dữ liệu hiện có.');
      rows.push(result);
      return;
    }
    try {
      const metrics = await fetchTikTokMetrics(url, io);
      result.metrics = metrics;
      result.status = metrics.warnings.length > 0 ? 'partial' : 'ready';
      result.messages.push(...metrics.warnings);
      const write = (column: number, value: number | null): void => {
        if (value === null) return;
        result.writes.push({ row: result.row, column, value });
      };
      write(columns.price, metrics.price);
      write(columns.sold, metrics.sold);
      write(columns.stock, metrics.stock);
    } catch (error) {
      result.messages.push(error instanceof Error ? error.message : 'Không đọc được dữ liệu sản phẩm');
    }
    rows.push(result);
  });
  rows.sort((left, right) => left.row - right.row);
  const ready = rows.filter((row) => row.writes.length > 0);
  if (apply && ready.length > 0) {
    const current = await client.readFirstSheet();
    const writes: SheetCellWrite[] = [];
    if (current.sheetId !== initial.sheetId || current.title !== initial.title || !sameHeader(initial, current)) {
      for (const row of ready) {
        row.status = 'conflict';
        row.writes = [];
        row.messages.push('Bỏ qua vì tab hoặc hàng tiêu đề đã thay đổi sau lần đọc đầu.');
      }
    }
    const currentColumns = columns;
    for (const row of ready) {
      if (row.status === 'conflict') continue;
      const currentRow = row.row - 1;
      if (cell(current, currentRow, currentColumns.code) !== row.code || extractLinkUrl(cell(current, currentRow, currentColumns.url)) !== row.url) {
        row.status = 'conflict';
        row.writes = [];
        row.messages.push('Bỏ qua vì mã SP hoặc link đã thay đổi sau lần đọc đầu.');
        continue;
      }
      const rowWrites: SheetCellWrite[] = [];
      let conflicted = false;
      for (const write of row.writes) {
        const currentValue = rawCell(current, currentRow, write.column);
        const initialFormula = formulaCell(initial, currentRow, write.column);
        if (initialFormula.startsWith('=') || formulaCell(current, currentRow, write.column).startsWith('=') || String(rawCell(initial, currentRow, write.column)).startsWith('=') || String(currentValue).startsWith('=')) {
          row.status = 'conflict';
          row.writes = [];
          row.messages.push(`Bỏ qua vì ô ${columnLetter(write.column)}${row.row} chứa công thức.`);
          conflicted = true;
          break;
        }
        if (currentValue !== rawCell(initial, currentRow, write.column) || cell(current, currentRow, write.column) !== cell(initial, currentRow, write.column)) {
          row.status = 'conflict';
          row.writes = [];
          row.messages.push(`Bỏ qua vì ô ${columnLetter(write.column)}${row.row} đã thay đổi sau lần đọc đầu.`);
          conflicted = true;
          break;
        }
        if (!sameNumber(currentValue, write.value)) rowWrites.push(write);
      }
      if (conflicted) continue;
      row.writes = rowWrites;
      writes.push(...rowWrites);
      row.status = rowWrites.length > 0 ? 'updated' : 'unchanged';
    }
    if (writes.length > 0) {
      const data = writes.map((write) => ({ range: `${quoteSheetTitle(current.title)}!${columnLetter(write.column)}${write.row}`, values: [[write.value]] }));
      await client.writeValues(data);
      const verified = await client.readFirstSheet();
      if (verified.sheetId !== current.sheetId || verified.title !== current.title || !sameHeader(current, verified)) throw new Error('Không xác minh được tab hoặc tiêu đề sau khi ghi');
      for (const row of ready.filter((entry) => entry.status === 'updated')) {
        if (cell(verified, row.row - 1, columns.code) !== row.code || extractLinkUrl(cell(verified, row.row - 1, columns.url)) !== row.url) throw new Error(`Không xác minh được mã SP hoặc link tại dòng ${row.row} sau khi ghi`);
        for (const write of row.writes) {
          if (!sameNumber(rawCell(verified, write.row - 1, write.column), write.value)) throw new Error(`Không xác minh được ô ${columnLetter(write.column)}${write.row} sau khi ghi`);
        }
      }
    }
  }
  const completedAt = new Date().toISOString();
  return {
    spreadsheetId,
    sheet: initial.title,
    startedAt,
    completedAt,
    applied: apply,
    writtenCells: rows.filter((row) => row.status === 'updated').reduce((sum, row) => sum + row.writes.length, 0),
    rows,
  };
};
