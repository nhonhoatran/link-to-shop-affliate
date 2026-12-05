import { foldVietnamese } from './slugify-vietnamese';

/** Folds case, diacritics and whitespace so "  ĐÃ ĐĂNG " and "Đã đăng" compare equal. */
export const normalizeStatusWord = (value: string): string => foldVietnamese(value).replace(/\s+/g, ' ').trim();

/** Whole-value match only: "Chưa làm HTML, chưa đăng" must never count as "Đã đăng". */
export const isPublishStatus = (value: string, words: readonly string[]): boolean => {
  const normalized = normalizeStatusWord(value);
  return normalized !== '' && words.some((word) => normalizeStatusWord(word) === normalized);
};
