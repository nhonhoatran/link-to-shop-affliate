// Plain digits, or thousands grouped by "." or "," in threes ("289.000", "1,234,567").
const WHOLE_DONG = /^(?:\d+|\d{1,3}(?:[.,]\d{3})+)$/;

/**
 * Reads text typed as whole Vietnamese dong ("289.000", "289,000", "289 000", "289000đ", "289.000 ₫").
 * Spaces and currency marks are stripped; separators must group thousands, so "289.5" is invalid rather than 2895.
 * Returns null for empty or invalid text (callers decide how to report it) so "289.000" is never read as 289.
 */
export const parseWholeVndText = (raw: string): number | null => {
  const text = raw.replace(/\s+/g, '').replace(/vnd$/i, '').replace(/[đĐ₫]$/, '');
  if (!WHOLE_DONG.test(text)) return null;
  const value = Number(text.replace(/[.,]/g, ''));
  return Number.isSafeInteger(value) ? value : null;
};
