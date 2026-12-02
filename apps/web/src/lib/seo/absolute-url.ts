import { COLLECTIONS_PAGE_PATH, LOOKS_PAGE_PATH, SEARCH_PAGE_PATH } from '@under30ss/shared';

/** Resolves a path or URL against the public site URL; already-absolute URLs pass through. */
export const absoluteUrl = (siteUrl: string, pathOrUrl: string): string => {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  return `${siteUrl.replace(/\/+$/, '')}/${pathOrUrl.replace(/^\/+/, '')}`;
};

export const outfitPath = (slug: string): string => `/look/${encodeURIComponent(slug)}`;

const withPage = (path: string, page: number): string => (page <= 1 ? path : `${path}?page=${page}`);

export const looksPagePath = (page: number): string => withPage(LOOKS_PAGE_PATH, page);

const withSearchQuery = (path: string, page: number, q: string): string => {
  const query = new URLSearchParams({ ...(page > 1 ? { page: String(page) } : {}), ...(q ? { q } : {}) });
  return query.size ? `${path}?${query}` : path;
};

export const collectionsPagePath = (page: number, q = ''): string => withSearchQuery(COLLECTIONS_PAGE_PATH, page, q);

export const searchPagePath = (q: string, page = 1): string => withSearchQuery(SEARCH_PAGE_PATH, page, q);

export const collectionPath = (slug: string): string => `${COLLECTIONS_PAGE_PATH}/${encodeURIComponent(slug)}`;

export const collectionPagePath = (slug: string, page: number): string => withPage(collectionPath(slug), page);
