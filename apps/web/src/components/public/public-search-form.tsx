import { Search } from 'lucide-react';
import { MAX_PUBLIC_SEARCH_LENGTH } from '@under30ss/shared';
import { DecorativeIcon } from '@/components/ui/decorative-icon';
import hidden from '@/styles/visually-hidden.module.css';
import { SEARCH_COPY } from './search-copy';
import styles from './public-search-form.module.css';

interface PublicSearchFormProps {
  id: string;
  action: string;
  query?: string;
  label: string;
  placeholder: string;
}

/** Native GET form: search and pagination keep working without JavaScript. */
export function PublicSearchForm({ id, action, query = '', label, placeholder }: PublicSearchFormProps) {
  return (
    <form action={action} method="get" role="search" aria-label={label} className={styles.form}>
      <label htmlFor={id} className={hidden.hidden}>{label}</label>
      <input id={id} name="q" type="search" defaultValue={query} placeholder={placeholder} maxLength={MAX_PUBLIC_SEARCH_LENGTH} className={styles.input} />
      <button type="submit" className={styles.submit} aria-label={SEARCH_COPY.submit}>
        <DecorativeIcon icon={Search} />
      </button>
    </form>
  );
}
