import { AppError } from '../../lib/app-error';
import type { ExternalIo } from '../../lib/external-io';

// Fixed host only: nothing from the request or the sheet content decides where these calls go.
const SHEETS_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';
const REQUEST_TIMEOUT_MS = 15_000;
// A tab is a few hundred rows by a dozen columns; anything far beyond that is the wrong range or a hostile response.
export const MAX_SHEET_ROWS = 5_000;
export const MAX_SHEET_COLUMNS = 60;
export const MAX_RESPONSE_BYTES = 8 * 1024 * 1024;
const TOO_BIG = 'Vùng đọc quá lớn (tối đa 5.000 hàng và 60 cột) — thu hẹp tên tab/vùng đọc trong Cài đặt > Đồng bộ Google Sheet';

/** The Sheet must be shared as "anyone with the link can view"; the API key only identifies the Cloud project. */
export interface GoogleSheetsConfig {
  spreadsheetId: string;
  apiKey: string;
}

export interface GoogleSheetsClient {
  /** Cells of an A1 range (or whole tab) as text; `=IMAGE(` and `=HYPERLINK(` formulas are kept, everything else is the displayed value. */
  readRange(range: string): Promise<string[][]>;
  /** Numeric id (`gid`) of every tab by title, for links that open a tab. */
  readTabIds(): Promise<Map<string, number>>;
}

const fail = (message: string): AppError => new AppError(502, 'INTERNAL_ERROR', message);

// Google answers 400 both for a bad key and for a bad range; only the error reason tells them apart.
const isInvalidKey = (body: unknown): boolean =>
  JSON.stringify((body as { error?: { details?: unknown } } | null)?.error?.details ?? []).includes('API_KEY_INVALID');

const sheetErrorMessage = (status: number, range: string, body: unknown): string => {
  if (status === 400 && isInvalidKey(body)) return 'Google từ chối API key — kiểm tra lại key trong Cài đặt > Đồng bộ Google Sheet';
  if (status === 403) return 'Sheet chưa mở quyền "Bất kỳ ai có đường liên kết" (Người xem), hoặc API key chưa được phép dùng Google Sheets API';
  if (status === 404 || status === 400) return `Không tìm thấy Sheet hoặc tab "${range}" — kiểm tra ID Sheet và tên tab`;
  if (status === 429) return 'Google đang giới hạn tần suất truy cập, vui lòng thử lại sau ít phút';
  return `Google Sheets báo lỗi (HTTP ${status})`;
};

const cellText = (value: unknown): string => (value === null || value === undefined ? '' : String(value));
const KEPT_FORMULA = /^\s*=(?:IMAGE|HYPERLINK)\(/i;

/**
 * A bare tab name ("0. product") is sent as a quoted A1 range ("'0. product'", quotes inside doubled), the form the
 * API documents for names with spaces or dots. A range with "!" or one that is already quoted is sent as given.
 */
export const toSheetRange = (range: string): string =>
  range.includes('!') || range.startsWith("'") ? range : `'${range.replace(/'/g, "''")}'`;

/** Tab title of a configured range: "0. product", "'0. product'!A1:Z" and "Tab!A:Z" all name their tab. */
export const tabTitleOfRange = (range: string): string => {
  const head = (range.includes('!') ? range.slice(0, range.lastIndexOf('!')) : range).trim();
  return head.length >= 2 && head.startsWith("'") && head.endsWith("'") ? head.slice(1, -1).replace(/''/g, "'") : head;
};

/**
 * Merges the displayed grid with the formula grid: a cell uses the formula only when it is an `=IMAGE(` or `=HYPERLINK(` one.
 * (FORMULA renders numbers and percentages raw, e.g. 10% as 0.1, so it cannot replace the displayed values.)
 */
export const mergeSheetValues = (formatted: unknown[][], formulas: unknown[][]): string[][] => {
  const height = Math.max(formatted.length, formulas.length);
  return Array.from({ length: height }, (_, row) => {
    const shown = formatted[row] ?? [];
    const raw = formulas[row] ?? [];
    return Array.from({ length: Math.max(shown.length, raw.length) }, (_, column) => {
      const formula = cellText(raw[column]);
      return KEPT_FORMULA.test(formula) ? formula : cellText(shown[column]);
    });
  });
};

export const createGoogleSheetsClient = (config: GoogleSheetsConfig, io: ExternalIo = {}): GoogleSheetsClient => {
  const doFetch = io.fetch ?? fetch;

  // The key goes in a header, not the query string, so it never lands in URL logs.
  const send = async (url: string): Promise<Response> => {
    try {
      return await doFetch(url, { headers: { 'x-goog-api-key': config.apiKey }, redirect: 'error', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    } catch {
      throw fail('Không kết nối được Google Sheets — kiểm tra mạng của máy chủ');
    }
  };

  /** Body text, refusing anything over MAX_RESPONSE_BYTES (declared or streamed). */
  const readCappedText = async (response: Response): Promise<string> => {
    if (Number(response.headers.get('content-length')) > MAX_RESPONSE_BYTES) throw fail(TOO_BIG);
    const reader = response.body?.getReader();
    if (!reader) return '';
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_RESPONSE_BYTES) {
          await reader.cancel().catch(() => undefined);
          throw fail(TOO_BIG);
        }
        chunks.push(value);
      }
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw fail('Không đọc được phản hồi từ Google Sheets');
    }
    return Buffer.concat(chunks).toString('utf8');
  };

  const fetchGrid = async (range: string, render: 'FORMATTED_VALUE' | 'FORMULA'): Promise<unknown[][]> => {
    const url = `${SHEETS_BASE}/${encodeURIComponent(config.spreadsheetId)}/values/${encodeURIComponent(toSheetRange(range))}?valueRenderOption=${render}&majorDimension=ROWS`;
    const response = await send(url);
    if (!response.ok) throw fail(sheetErrorMessage(response.status, range, await response.json().catch(() => null)));
    let body: { values?: unknown } | null = null;
    try {
      body = JSON.parse(await readCappedText(response)) as { values?: unknown } | null;
    } catch (error) {
      if (error instanceof AppError) throw error;
    }
    const values = Array.isArray(body?.values) ? (body.values as unknown[][]) : [];
    if (values.length > MAX_SHEET_ROWS || values.some((row) => Array.isArray(row) && row.length > MAX_SHEET_COLUMNS)) throw fail(TOO_BIG);
    return values;
  };

  return {
    async readRange(range) {
      const [formatted, formulas] = await Promise.all([fetchGrid(range, 'FORMATTED_VALUE'), fetchGrid(range, 'FORMULA')]);
      return mergeSheetValues(formatted, formulas);
    },
    async readTabIds() {
      const response = await send(`${SHEETS_BASE}/${encodeURIComponent(config.spreadsheetId)}?fields=${encodeURIComponent('sheets.properties(sheetId,title)')}`);
      if (!response.ok) throw fail(`Google Sheets báo lỗi (HTTP ${response.status})`);
      const body = JSON.parse(await readCappedText(response)) as { sheets?: { properties?: { sheetId?: unknown; title?: unknown } }[] } | null;
      const ids = new Map<string, number>();
      for (const { properties } of Array.isArray(body?.sheets) ? body.sheets : []) {
        if (typeof properties?.title === 'string' && Number.isSafeInteger(properties.sheetId) && (properties.sheetId as number) >= 0) ids.set(properties.title, properties.sheetId as number);
      }
      return ids;
    },
  };
};
