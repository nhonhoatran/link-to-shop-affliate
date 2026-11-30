import { ADMIN_PATHS } from '@/lib/admin-paths';
import { parsePageParam } from '../collections/collection-list-query';

export interface ProductListQuery {
  q: string;
  flashSale: boolean;
  page: number;
}

type RawParam = string | string[] | undefined;
const first = (value: RawParam): string => (Array.isArray(value) ? (value[0] ?? '') : (value ?? ''));

/** Lenient like the other admin lists: a GET form submits empty params and URLs get edited by hand. */
export const parseProductListQuery = (raw: Record<string, RawParam>): ProductListQuery => {
  return {
    q: first(raw.q).trim().slice(0, 100),
    flashSale: first(raw.flashSale) === 'true',
    page: parsePageParam(raw.page),
  };
};

export const buildProductListHref = (query: ProductListQuery, page: number): string => {
  const params = new URLSearchParams();
  if (query.q) params.set('q', query.q);
  if (query.flashSale) params.set('flashSale', 'true');
  if (page > 1) params.set('page', String(page));
  const search = params.toString();
  return search ? `${ADMIN_PATHS.products}?${search}` : ADMIN_PATHS.products;
};
