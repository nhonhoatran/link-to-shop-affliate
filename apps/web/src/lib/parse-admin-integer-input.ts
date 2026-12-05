// Optional minus, then plain digits or thousands grouped by "." in threes ("2.000.000", "1.500").
const WHOLE_NUMBER = /^-?(?:\d+|\d{1,3}(?:\.\d{3})+)$/;

/**
 * Reads a whole number typed into an admin settings field the Vietnamese way. Spaces and "." thousands separators
 * are dropped. Returns null for blank text (the caller falls back to the default) and 'invalid' for anything that is
 * not a whole number ("1,5", "1.5", "abc"). Ranges, including whether negatives are allowed, are left to the schema.
 */
export const parseAdminIntegerInput = (text: string): number | null | 'invalid' => {
  const compact = text.replace(/\s+/g, '');
  if (compact === '') return null;
  if (!WHOLE_NUMBER.test(compact)) return 'invalid';
  const value = Number(compact.replace(/\./g, ''));
  return Number.isSafeInteger(value) ? value : 'invalid';
};
