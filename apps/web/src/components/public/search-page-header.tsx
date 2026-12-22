import Link from 'next/link';
import { SEARCH_COPY } from './search-copy';
import styles from './search-page-header.module.css';

interface SearchPageHeaderProps {
  title: string;
  /** Where the clear link goes: the same list without a keyword. */
  clearHref: string;
  query: string;
  /** Shown only while a keyword is active. */
  summary?: string;
}

/** Title, result count and clear link of a list filtered by keyword; the search box itself lives in the site header. */
export function SearchPageHeader({ title, clearHref, query, summary }: SearchPageHeaderProps) {
  return (
    <>
      <h1 className={styles.title}>{title}</h1>
      {query ? (
        <div className={styles.result}>
          {summary ? <p className={styles.summary}>{summary}</p> : null}
          <Link className={styles.clear} href={clearHref}>{SEARCH_COPY.clear}</Link>
        </div>
      ) : null}
    </>
  );
}
