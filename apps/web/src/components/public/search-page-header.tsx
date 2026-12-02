import Link from 'next/link';
import { PublicSearchForm } from './public-search-form';
import { SEARCH_COPY } from './search-copy';
import styles from './search-page-header.module.css';

interface SearchPageHeaderProps {
  title: string;
  formId: string;
  action: string;
  query: string;
  label: string;
  placeholder: string;
  /** Shown only while a keyword is active. */
  summary?: string;
}

/** Title, search form, clear link and result count shared by the list pages that can be searched. */
export function SearchPageHeader({ title, formId, action, query, label, placeholder, summary }: SearchPageHeaderProps) {
  return (
    <>
      <h1 className={styles.title}>{title}</h1>
      <div className={styles.search}>
        <PublicSearchForm key={query} id={formId} action={action} query={query} label={label} placeholder={placeholder} />
        {query ? <Link className={styles.clear} href={action}>{SEARCH_COPY.clear}</Link> : null}
      </div>
      {query && summary ? <p className={styles.summary}>{summary}</p> : null}
    </>
  );
}
