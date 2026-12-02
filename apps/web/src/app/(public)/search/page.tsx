import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { DEFAULT_COLLECTIONS_LABEL, LOOKS_PAGE_PATH, parseOutfitNumberQuery, SEARCH_PAGE_PATH } from '@under30ss/shared';
import { parseLooksPageParam } from '@/components/public/parse-looks-page-param';
import { parseSearchQueryParam } from '@/components/public/parse-search-query-param';
import { PublicMessage } from '@/components/public/public-message';
import { PublicPage } from '@/components/public/public-page';
import { SEARCH_COPY } from '@/components/public/search-copy';
import { SearchPageHeader } from '@/components/public/search-page-header';
import { SearchResults } from '@/components/public/search-results';
import { outfitPath } from '@/lib/seo/absolute-url';
import { buildSearchMetadata } from '@/lib/seo/build-search-metadata';
import { getPublicCollectionPage } from '@/lib/seo/public-collection-loaders';
import { findOutfitByNumberFresh, getPublicSettings, searchPublicOutfits } from '@/lib/seo/public-data-loaders';

interface SearchPageProps {
  searchParams: Promise<{ page?: string | string[]; q?: string | string[] }>;
}

const LOOKS_LINK = { href: LOOKS_PAGE_PATH, label: SEARCH_COPY.viewAllLooks };

export async function generateMetadata({ searchParams }: SearchPageProps): Promise<Metadata> {
  const [{ q }, settings] = await Promise.all([searchParams, getPublicSettings()]);
  return buildSearchMetadata({ settings, query: parseSearchQueryParam(q) });
}

// redirect() works by throwing, so it must stay outside any try/catch.
const redirectToNumberedOutfit = async (query: string): Promise<void> => {
  const outfitNumber = parseOutfitNumberQuery(query);
  if (outfitNumber === null) return;
  const outfit = await findOutfitByNumberFresh(outfitNumber);
  if (outfit) redirect(outfitPath(outfit.slug));
};

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const [params, settings] = await Promise.all([searchParams, getPublicSettings()]);
  const query = parseSearchQueryParam(params.q);
  const page = parseLooksPageParam(params.page);
  const header = (summary?: string) => (
    <SearchPageHeader
      title={SEARCH_COPY.title}
      formId="search-page-query"
      action={SEARCH_PAGE_PATH}
      query={query}
      label={SEARCH_COPY.resultsLabel}
      placeholder={SEARCH_COPY.label}
      summary={summary}
    />
  );

  if (!query) {
    return (
      <PublicPage>
        {header()}
        <PublicMessage title={SEARCH_COPY.prompt} message={SEARCH_COPY.promptMessage} headingLevel="h2" link={LOOKS_LINK} />
      </PublicPage>
    );
  }

  await redirectToNumberedOutfit(query);
  // Collections are fetched on every page so the summary count stays the same; only page 1 shows them.
  const [outfits, collections] = await Promise.all([
    searchPublicOutfits(query, page, settings.looksPageSize),
    getPublicCollectionPage(1, settings.looksPageSize, query),
  ]);
  const totalPages = Math.max(1, Math.ceil(outfits.total / outfits.size));
  if (page > totalPages) notFound();
  const collectionsLabel = settings.collectionsLabel ?? DEFAULT_COLLECTIONS_LABEL;

  if (outfits.total === 0 && collections.total === 0) {
    return (
      <PublicPage>
        {header()}
        <PublicMessage title={SEARCH_COPY.noResults} message={SEARCH_COPY.tryAgain} headingLevel="h2" link={LOOKS_LINK} />
      </PublicPage>
    );
  }

  return (
    <PublicPage>
      {header(SEARCH_COPY.summary(outfits.total, collections.total, query, collectionsLabel))}
      <SearchResults
        query={query}
        page={page}
        totalPages={totalPages}
        outfits={outfits.items}
        collections={page === 1 ? collections : null}
        collectionsLabel={collectionsLabel}
      />
    </PublicPage>
  );
}
