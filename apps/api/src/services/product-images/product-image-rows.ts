import type { ProductImageSettings } from '@under30ss/shared';
import { badRequest } from '../../lib/app-error';
import { PRODUCT_ALIASES } from '../sheet-import/sheet-aliases';
import { extractImageUrl, normalizeHeader } from '../sheet-import/sheet-cell-parsers';
import { readSheetTable } from '../sheet-import/sheet-table';

export interface ProductImageRow {
  code: string;
  url?: string;
  error?: string;
}

// The code becomes the file name.
const FILE_SAFE_CODE = /^[A-Za-z0-9_-]+$/;

export const isAllowedHost = (url: string, allowed: readonly string[]): boolean => {
  const host = URL.canParse(url) ? new URL(url).hostname : '';
  return allowed.some((entry) => (entry.startsWith('*.') ? host.endsWith(entry.slice(1)) : host === entry));
};

/** One entry per product code; a bad or repeated code only fails its own entry. */
export const readProductImageRows = (values: string[][], { columnName, allowedHosts }: ProductImageSettings, tab: string): ProductImageRow[] => {
  const table = readSheetTable(values, { code: PRODUCT_ALIASES.code!, image: [normalizeHeader(columnName)] }, ['code', 'image']);
  if (table.headerRow === 0 || table.missingRequired.length > 0) {
    throw badRequest(`Tab "${tab}" thiếu cột "Mã SP" hoặc cột "${columnName}". Kiểm tra tên cột trong Cài đặt`);
  }
  const rows = new Map<string, ProductImageRow>();
  for (const row of table.rows) {
    const code = table.cell(row, 'code');
    if (!code) continue;
    if (rows.has(code)) {
      rows.set(code, { code, error: 'Mã này có nhiều dòng trong Sheet. Giữ lại một dòng rồi chạy lại' });
      continue;
    }
    const cell = table.cell(row, 'image') ?? '';
    const url = extractImageUrl(cell);
    if (!FILE_SAFE_CODE.test(code)) rows.set(code, { code, error: 'Mã SP chỉ được có chữ không dấu, số, dấu gạch ngang và gạch dưới' });
    else if (!cell) rows.set(code, { code, error: `Ô "${columnName}" đang trống. Thêm link ảnh rồi chạy lại` });
    else if (!url) rows.set(code, { code, error: `Ô "${columnName}" không phải link ảnh https` });
    else if (!isAllowedHost(url, allowedHosts)) {
      rows.set(code, { code, error: `Nguồn ảnh ${new URL(url).hostname} chưa được phép. Thêm vào "Nguồn ảnh được phép" trong Cài đặt` });
    } else rows.set(code, { code, url });
  }
  return [...rows.values()];
};
