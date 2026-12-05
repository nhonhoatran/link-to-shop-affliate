import type { z } from 'zod';
import { formatNumber, isSheetSyncNumberKey, sheetSyncNumberRange } from './settings-automation-copy';

export const BLANK_WORD_MESSAGE = 'Dòng trống — nhập chữ hoặc xoá dòng';
export const DUPLICATE_WORDS_MESSAGE = 'Các dòng đang trùng nhau (không tính hoa thường và dấu): xoá dòng trùng';

type Issue = z.core.$ZodIssue;

/** Settings › Tự động & cảnh báo field messages; the shared fallbacks talk about characters, which would mislead here. */
export const sheetSyncIssueMessage = (issue: Issue): string | undefined => {
  const [root, field, index] = issue.path.map(String);
  if (root !== 'sheetSync' || !field) return undefined;
  if (field === 'publishStatusWords' || field === 'virtualStockKeywords') {
    if (index !== undefined) {
      return issue.code === 'too_big' ? `Tối đa ${String(issue.maximum)} ký tự` : BLANK_WORD_MESSAGE;
    }
    if (issue.code === 'too_small') return 'Cần ít nhất một chữ';
    if (issue.code === 'too_big') return `Tối đa ${String(issue.maximum)} dòng`;
    return DUPLICATE_WORDS_MESSAGE;
  }
  if (isSheetSyncNumberKey(field)) {
    const [min, max] = sheetSyncNumberRange(field);
    return `Nhập số nguyên từ ${formatNumber(min)} đến ${formatNumber(max)}`;
  }
  return undefined;
};
