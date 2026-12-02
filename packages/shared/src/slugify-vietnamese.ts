const MAX_SLUG_LENGTH = 80;

/** Lower-cases and strips Vietnamese diacritics; `đ` is a separate letter, not a mark, so it is mapped explicitly. */
export const foldVietnamese = (input: string): string =>
  input
    .replace(/[đĐ]/g, 'd')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

export const slugifyVietnamese = (input: string): string =>
  foldVietnamese(input)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/g, '');
