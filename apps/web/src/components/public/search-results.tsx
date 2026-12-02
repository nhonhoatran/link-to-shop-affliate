import Link from 'next/link';
import type { PublicCollectionCardDto, PublicOutfitCardDto } from '@under30ss/shared';
import { collectionsPagePath, searchPagePath } from '@/lib/seo/absolute-url';
import { CollectionCardGrid } from './collection-card-grid';
import { LooksPagination } from './looks-pagination';
import { OutfitCardGrid } from './outfit-card-grid';
import buttonStyles from './public-button.module.css';
import { SEARCH_COPY } from './search-copy';
import styles from './search-results.module.css';

interface SearchResultsProps {
  query: string;
  page: number;
  totalPages: number;
  outfits: readonly PublicOutfitCardDto[];
  /** Null hides the section (pages after the first). */
  collections: { items: readonly PublicCollectionCardDto[]; total: number } | null;
  collectionsLabel: string;
}

export function SearchResults({ query, page, totalPages, outfits, collections, collectionsLabel }: SearchResultsProps) {
  return (
    <>
      {outfits.length > 0 ? (
        <section className={styles.section} aria-labelledby="search-outfits-title">
          <h2 id="search-outfits-title" className={styles.title}>{SEARCH_COPY.outfitsHeading}</h2>
          <OutfitCardGrid items={outfits} headingLevel="h3" highPriorityFirstRow />
          <LooksPagination page={page} totalPages={totalPages} pathForPage={(nextPage) => searchPagePath(query, nextPage)} />
        </section>
      ) : null}
      {collections && collections.items.length > 0 ? (
        <section className={styles.section} aria-labelledby="search-collections-title">
          <h2 id="search-collections-title" className={styles.title}>{collectionsLabel}</h2>
          <CollectionCardGrid items={collections.items} headingLevel="h3" />
          {collections.total > collections.items.length ? (
            <div className={styles.actions}>
              <Link href={collectionsPagePath(1, query)} className={`${buttonStyles.button} ${buttonStyles.outline}`}>
                {SEARCH_COPY.seeAllCollections(collections.total, collectionsLabel)}
              </Link>
            </div>
          ) : null}
        </section>
      ) : null}
    </>
  );
}
