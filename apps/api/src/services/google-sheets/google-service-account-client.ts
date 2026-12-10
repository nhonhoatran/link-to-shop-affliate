import { createSign } from 'node:crypto';
import type { Env } from '../../config/env-config';
import { AppError } from '../../lib/app-error';
import type { ExternalIo } from '../../lib/external-io';

// Fixed hosts only: nothing from the request or the sheet content decides where these calls go.
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SHEETS_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';
// The affiliate refresh also writes sparse metric cells. This client targets only the configured spreadsheet ID.
const SCOPE = 'https://www.googleapis.com/auth/spreadsheets';
const REQUEST_TIMEOUT_MS = 15_000;
const TOKEN_LIFETIME_S = 3600;
const TOKEN_SAFETY_MS = 60_000;
// A tab is a few hundred rows by a dozen columns; anything far beyond that is the wrong range or a hostile response.
export const MAX_SHEET_ROWS = 5_000;
export const MAX_SHEET_COLUMNS = 60;
export const MAX_RESPONSE_BYTES = 8 * 1024 * 1024;
const TOO_BIG = 'Vùng đọc quá lớn (tối đa 5.000 hàng và 60 cột) — thu hẹp vùng GOOGLE_SHEETS_*_RANGE';

export interface GoogleSheetsConfig {
  spreadsheetId: string;
  serviceAccountEmail: string;
  privateKey: string;
}

export interface GoogleSheetsClient {
  /** Cells of an A1 range (or whole tab) as text; `=IMAGE(` and `=HYPERLINK(` formulas are kept, everything else is the displayed value. */
  readRange(range: string): Promise<string[][]>;
  readFirstSheet(): Promise<{ sheetId: number; title: string; values: string[][]; formulas: string[][]; rawValues: Array<Array<string | number | boolean>> }>;
  writeValues(data: Array<{ range: string; values: Array<Array<string | number>> }>): Promise<void>;
}

const fail = (message: string): AppError => new AppError(502, 'INTERNAL_ERROR', message);

/** Null when Google sync is not configured (the three variables are all-or-none, see env-config). */
export const getGoogleSheetsConfig = (env: Pick<Env, 'GOOGLE_SHEETS_SPREADSHEET_ID' | 'GOOGLE_SERVICE_ACCOUNT_EMAIL' | 'GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY'>): GoogleSheetsConfig | null =>
  env.GOOGLE_SHEETS_SPREADSHEET_ID && env.GOOGLE_SERVICE_ACCOUNT_EMAIL && env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY
    ? {
        spreadsheetId: env.GOOGLE_SHEETS_SPREADSHEET_ID,
        serviceAccountEmail: env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
        privateKey: env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY,
      }
    : null;

const base64Url = (value: string | Buffer): string => Buffer.from(value).toString('base64url');

/** Signed service-account assertion (RS256) for the token endpoint. */
export const signServiceAccountJwt = (config: GoogleSheetsConfig, nowMs: number): string => {
  const issuedAt = Math.floor(nowMs / 1000);
  const unsigned = [
    base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' })),
    base64Url(JSON.stringify({ iss: config.serviceAccountEmail, scope: SCOPE, aud: TOKEN_URL, iat: issuedAt, exp: issuedAt + TOKEN_LIFETIME_S })),
  ].join('.');
  try {
    return `${unsigned}.${base64Url(createSign('RSA-SHA256').update(unsigned).sign(config.privateKey))}`;
  } catch {
    // The underlying message can echo key details; keep it out of logs and responses.
    throw fail('Khoá riêng của tài khoản dịch vụ Google không đọc được — kiểm tra GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY');
  }
};

const sheetErrorMessage = (status: number, range: string): string => {
  if (status === 403) return 'Tài khoản dịch vụ chưa được chia sẻ Sheet (quyền Người chỉnh sửa) hoặc chưa bật Google Sheets API';
  if (status === 404 || status === 400) return `Không tìm thấy Sheet hoặc tab "${range}" — kiểm tra ID Sheet và tên tab`;
  if (status === 401) return 'Google từ chối phiên đăng nhập của tài khoản dịch vụ';
  if (status === 429) return 'Google đang giới hạn tần suất truy cập, vui lòng thử lại sau ít phút';
  return `Google Sheets báo lỗi (HTTP ${status})`;
};

const cellText = (value: unknown): string => (value === null || value === undefined ? '' : String(value));
const KEPT_FORMULA = /^\s*=(?:IMAGE|HYPERLINK)\(/i;

/**
 * A bare tab name ("0. product") is sent as a quoted A1 range ("'0. product'", quotes inside doubled), the form the
 * API documents for names with spaces or dots. A range with "!" or one that is already quoted is sent as given.
 */
export const quoteSheetTitle = (title: string): string => `'${title.replace(/'/g, "''")}'`;
export const toSheetRange = (range: string): string =>
  range.includes('!') || range.startsWith("'") ? range : quoteSheetTitle(range);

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
  const now = io.now ?? Date.now;
  let cached: { token: string; validUntil: number } | undefined;

  const send = async (url: string, init: RequestInit): Promise<Response> => {
    try {
      return await doFetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    } catch {
      throw fail('Không kết nối được Google Sheets — kiểm tra mạng của máy chủ');
    }
  };

  const accessToken = async (): Promise<string> => {
    if (cached && cached.validUntil > now()) return cached.token;
    const assertion = signServiceAccountJwt(config, now());
    const response = await send(TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
    });
    const body = (await response.json().catch(() => null)) as { access_token?: unknown; expires_in?: unknown } | null;
    if (!response.ok || typeof body?.access_token !== 'string') {
      throw fail('Google từ chối tài khoản dịch vụ — kiểm tra email và khoá riêng (hoặc tài khoản đã bị xoá)');
    }
    const lifetimeMs = (typeof body.expires_in === 'number' ? body.expires_in : TOKEN_LIFETIME_S) * 1000;
    cached = { token: body.access_token, validUntil: now() + lifetimeMs - TOKEN_SAFETY_MS };
    return cached.token;
  };

  /** Sends the sheets request; a 401 drops the cached token and retries once with a fresh one. */
  const sendAuthorizedRequest = async (url: string, init: RequestInit = {}): Promise<Response> => {
    const token = await accessToken();
    const headers = new Headers(init.headers);
    headers.set('authorization', `Bearer ${token}`);
    const response = await send(url, { ...init, headers });
    if (response.status !== 401) return response;
    if (cached?.token === token) cached = undefined;
    headers.set('authorization', `Bearer ${await accessToken()}`);
    return send(url, { ...init, headers });
  };
  const sendAuthorized = (url: string): Promise<Response> => sendAuthorizedRequest(url);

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
    const response = await sendAuthorized(url);
    if (!response.ok) throw fail(sheetErrorMessage(response.status, range));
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

  const readJson = async (response: Response): Promise<unknown> => {
    try {
      return JSON.parse(await readCappedText(response));
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw fail('Google trả về dữ liệu không hợp lệ');
    }
  };

  return {
    async readRange(range) {
      await accessToken(); // one token request even though the two reads run together
      const [formatted, formulas] = await Promise.all([fetchGrid(range, 'FORMATTED_VALUE'), fetchGrid(range, 'FORMULA')]);
      return mergeSheetValues(formatted, formulas);
    },
    async readFirstSheet() {
      const response = await sendAuthorized(`${SHEETS_BASE}/${encodeURIComponent(config.spreadsheetId)}?fields=spreadsheetId,sheets(properties(sheetId,title,index))`);
      if (!response.ok) throw fail(sheetErrorMessage(response.status, 'tab đầu tiên'));
      const body = (await readJson(response)) as { sheets?: Array<{ properties?: { sheetId?: unknown; title?: unknown; index?: unknown } }> };
      const props = (body.sheets ?? [])
        .map((sheet) => sheet.properties)
        .filter((value): value is { sheetId?: unknown; title?: unknown; index?: unknown } => Boolean(value))
        .sort((left, right) => Number(left.index) - Number(right.index))[0];
      if (typeof props?.sheetId !== 'number' || typeof props.title !== 'string' || !props.title) throw fail('Sheet không có tab đầu tiên để đọc');
      const range = `${quoteSheetTitle(props.title)}!A1:BH5000`;
      const [formatted, formulas] = await Promise.all([fetchGrid(range, 'FORMATTED_VALUE'), fetchGrid(range, 'FORMULA')]);
      const values = mergeSheetValues(formatted, formulas);
      const formulaGrid = formulas.map((row) => row.map(cellText));
      const rawValues = formulas.map((row) => row.map((value) => typeof value === 'number' || typeof value === 'boolean' ? value : cellText(value)));
      return { sheetId: props.sheetId, title: props.title, values, formulas: formulaGrid, rawValues };
    },
    async writeValues(data) {
      if (data.length === 0) return;
      const response = await sendAuthorizedRequest(
        `${SHEETS_BASE}/${encodeURIComponent(config.spreadsheetId)}/values:batchUpdate`,
        { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ valueInputOption: 'RAW', data }) },
      );
      if (!response.ok) throw fail(sheetErrorMessage(response.status, 'ghi dữ liệu'));
      await readCappedText(response);
    },
  };
};
