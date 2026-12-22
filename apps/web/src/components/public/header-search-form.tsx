'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { SEARCH_PAGE_PATH } from '@under30ss/shared';
import { PublicSearchForm } from './public-search-form';
import { SEARCH_COPY } from './search-copy';

export const HEADER_SEARCH_ID = 'header-site-search';

/** The only search box of the site: on the results page it keeps showing the keyword being searched. */
export function HeaderSearchForm() {
  const pathname = usePathname();
  const params = useSearchParams();
  const query = pathname === SEARCH_PAGE_PATH ? (params.get('q') ?? '').trim() : '';
  return <PublicSearchForm key={query} id={HEADER_SEARCH_ID} action={SEARCH_PAGE_PATH} query={query} label={SEARCH_COPY.label} placeholder={SEARCH_COPY.label} />;
}
