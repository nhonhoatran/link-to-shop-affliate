import { MAX_PUBLIC_SEARCH_LENGTH } from '@under30ss/shared';

/** Bound manually edited URLs before forwarding them to the public API. */
export const parseSearchQueryParam = (value: string | string[] | undefined): string =>
  (typeof value === 'string' ? value : '').trim().slice(0, MAX_PUBLIC_SEARCH_LENGTH);
