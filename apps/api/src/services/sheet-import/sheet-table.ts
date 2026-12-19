import type { SheetImportColumn } from '@under30ss/shared';
import { normalizeHeader } from './sheet-cell-parsers';

/** Field name -> accepted headers, already normalised (see normalizeHeader). */
export type AliasTable = Record<string, readonly string[]>;

const HEADER_SCAN_ROWS = 10;
const MIN_HEADER_MATCHES = 2;

/** RFC 4180 records: quoted cells may hold the delimiter, newlines and "" for a quote. */
export const parseDelimited = (input: string): string[][] => {
  const text = input.replace(/^\uFEFF/, '');
  // A title row above the header may hold no tab, so look at the first few non-empty lines.
  const head = text.split(/\r?\n/).filter((line) => line.trim() !== '').slice(0, HEADER_SCAN_ROWS);
  const delimiter = head.some((line) => line.includes('\t')) ? '\t' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const endCell = () => {
    row.push(cell);
    cell = '';
  };
  const endRow = () => {
    endCell();
    rows.push(row);
    row = [];
  };
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]!;
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else quoted = false;
    } else if (char === '"' && cell === '') quoted = true;
    else if (char === delimiter) endCell();
    else if (char === '\n') endRow();
    else if (char !== '\r') cell += char;
  }
  if (cell !== '' || row.length > 0) endRow();
  while (rows.length > 0 && rows[rows.length - 1]!.every((value) => value.trim() === '')) rows.pop();
  return rows;
};

export interface SheetDataRow {
  /** 1-based record number in the pasted text (header row included). */
  row: number;
  cells: string[];
}

export interface SheetTable {
  /** 0 when no header row was recognised. */
  headerRow: number;
  columns: SheetImportColumn[];
  unknownHeaders: string[];
  missingRequired: string[];
  rows: SheetDataRow[];
  /** Trimmed cell of a row for a field; undefined when the sheet has no such column. */
  cell: (row: SheetDataRow, field: string) => string | undefined;
  has: (field: string) => boolean;
}

const matchRow = (cells: string[], lookup: Map<string, string>): number =>
  new Set(cells.map((value) => lookup.get(normalizeHeader(value))).filter(Boolean)).size;

/** Finds the header row (most distinct known headers among the first rows) and maps fields to columns. */
export const readSheetTable = (input: string | string[][], aliases: AliasTable, required: readonly string[]): SheetTable => {
  const lookup = new Map<string, string>();
  for (const [field, names] of Object.entries(aliases)) for (const name of names) lookup.set(name, field);

  // Pasted/uploaded text is parsed; rows read straight from the Google Sheet are used as they are.
  const records = typeof input === 'string' ? parseDelimited(input) : input.map((cells) => cells.map(String));
  let headerIndex = -1;
  let best = Math.min(MIN_HEADER_MATCHES, Object.keys(aliases).length) - 1;
  records.slice(0, HEADER_SCAN_ROWS).forEach((cells, index) => {
    const matches = matchRow(cells, lookup);
    if (matches > best) {
      best = matches;
      headerIndex = index;
    }
  });

  const fieldColumn = new Map<string, number>();
  const columns: SheetImportColumn[] = [];
  const unknownHeaders: string[] = [];
  if (headerIndex >= 0) {
    records[headerIndex]!.forEach((header, column) => {
      if (header.trim() === '') return;
      const field = lookup.get(normalizeHeader(header));
      if (field && !fieldColumn.has(field)) {
        fieldColumn.set(field, column);
        columns.push({ field, header: header.trim() });
      } else unknownHeaders.push(header.trim());
    });
  }

  const rows = headerIndex < 0 ? [] : records
    .slice(headerIndex + 1)
    .map((cells, offset) => ({ row: headerIndex + offset + 2, cells }))
    .filter((entry) => entry.cells.some((value) => value.trim() !== ''));

  return {
    headerRow: headerIndex + 1,
    columns,
    unknownHeaders,
    missingRequired: required.filter((field) => !fieldColumn.has(field)),
    rows,
    has: (field) => fieldColumn.has(field),
    cell: (row, field) => {
      const column = fieldColumn.get(field);
      return column === undefined ? undefined : (row.cells[column] ?? '').trim();
    },
  };
};
