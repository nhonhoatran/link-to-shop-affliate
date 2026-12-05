import { normalizeStatusWord } from './sheet-status-words';

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * True when the product note contains one of the keywords as a whole word or phrase (accent-folded), so "số ảo"
 * matches "Có thể là số ảo" but a bare "ảo" (folded to "ao") never matches inside "bao" or "cao".
 */
export const noteMarksVirtualStock = (note: string | undefined | null, keywords: readonly string[]): boolean => {
  if (typeof note !== 'string') return false;
  const folded = normalizeStatusWord(note);
  return keywords.some((keyword) => {
    const needle = normalizeStatusWord(keyword);
    return needle !== '' && new RegExp(`(^|[^a-z0-9])${escapeRegExp(needle)}($|[^a-z0-9])`).test(folded);
  });
};
