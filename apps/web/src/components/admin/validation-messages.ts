import type { z } from 'zod';
import { REQUIRED_MESSAGE } from './admin-copy';
import { aiIssueMessage } from './settings/settings-ai-messages';
import { sheetSyncIssueMessage } from './settings/settings-automation-messages';

export type FieldErrors = Record<string, string>;

type Issue = z.core.$ZodIssue;

const POSITIVE_INTEGER = 'Nhập số nguyên lớn hơn 0';
const COUNT = 'Nhập số nguyên từ 0 trở lên';

// Numbers, not text lengths: the generic "ký tự" messages below would be wrong for these fields.
const NUMBER_FIELD_MESSAGES: Record<string, string> = {
  uploadMaxMb: POSITIVE_INTEGER,
  looksPageSize: POSITIVE_INTEGER,
  relatedOutfitsCount: POSITIVE_INTEGER,
  number: 'Nhập mã outfit là số nguyên từ 1 đến 999999',
  outfitNumber: 'Nhập mã outfit là số nguyên từ 1 đến 999999',
  price: 'Nhập giá là số nguyên lớn hơn 0 (đồng)',
  soldCount: COUNT,
  stock: COUNT,
};

const CUSTOM_FIELD_MESSAGES: Record<string, string> = {
  anchor: 'Chưa đặt điểm trên người mẫu',
  affiliateUrl: 'Link phải là địa chỉ https:// hợp lệ',
  imageUrl: 'Link ảnh phải là địa chỉ https:// hợp lệ',
  tiktokUrl: 'Link phải là địa chỉ https:// của tiktok.com',
  postedAt: 'Ngày đăng không hợp lệ',
  commissionValue: 'Hoa hồng theo phần trăm không vượt quá 100',
  id: 'Mã món bị trùng',
};

// Pattern-checked fields whose generic invalid_format text would mislead.
const FORMAT_FIELD_MESSAGES: Record<string, string> = {
  spreadsheetId: 'Dán link Google Sheet (docs.google.com/spreadsheets/d/…) hoặc ID của Sheet',
  apiKey: 'API key không đúng dạng — copy lại key từ Google Cloud (thường bắt đầu bằng AIza)',
};

const translateIssue = (issue: Issue): string => {
  const scopedMessage = aiIssueMessage(issue) ?? sheetSyncIssueMessage(issue);
  if (scopedMessage) return scopedMessage;
  const last = String(issue.path[issue.path.length - 1] ?? '');
  if (FORMAT_FIELD_MESSAGES[last]) return FORMAT_FIELD_MESSAGES[last];
  if (issue.code === 'custom' && CUSTOM_FIELD_MESSAGES[last]) return CUSTOM_FIELD_MESSAGES[last];
  if (last === 'commissionValue') return 'Nhập số từ 0 trở lên';
  if (NUMBER_FIELD_MESSAGES[last]) return NUMBER_FIELD_MESSAGES[last];
  if (last === 'productCode' || (last === 'code' && issue.code === 'invalid_format')) {
    return 'Mã SP chỉ gồm chữ in hoa, số, dấu chấm, gạch ngang hoặc gạch dưới (tối đa 32 ký tự)';
  }
  if (issue.code === 'too_small') {
    return issue.minimum === 1 ? REQUIRED_MESSAGE : `Tối thiểu ${String(issue.minimum)} ký tự`;
  }
  if (issue.code === 'invalid_type') return REQUIRED_MESSAGE;
  if (issue.code === 'too_big') return `Tối đa ${String(issue.maximum)} ký tự`;
  if (issue.code === 'invalid_format') {
    return issue.format === 'email' ? 'Email không hợp lệ' : 'Chỉ dùng chữ thường, số và dấu gạch ngang';
  }
  return 'Giá trị không hợp lệ';
};

/** Flattens zod issues into `path.joined.by.dots -> Vietnamese message`, first issue per path wins. */
export const issuesToFieldErrors = (issues: readonly Issue[]): FieldErrors => {
  const errors: FieldErrors = {};
  for (const issue of issues) {
    const key = issue.path.join('.');
    if (!(key in errors)) errors[key] = translateIssue(issue);
  }
  return errors;
};

/** Picks `prefix + name` entries and strips the prefix: scopeErrors(e, 'items.2.') -> { name, ... }. */
export const scopeErrors = (errors: FieldErrors, prefix: string): FieldErrors =>
  Object.fromEntries(
    Object.entries(errors)
      .filter(([key]) => key.startsWith(prefix))
      .map(([key, message]) => [key.slice(prefix.length), message]),
  );
