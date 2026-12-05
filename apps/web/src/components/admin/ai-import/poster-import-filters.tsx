import { POSTER_IMPORT_STATUSES } from '@under30ss/shared';
import { ADMIN_PATHS } from '@/lib/admin-paths';
import styles from '../admin.module.css';
import listStyles from '../admin-list.module.css';
import { AdminFormField } from '../admin-form-field';
import { POSTER_STATUS_LABEL } from './ai-import-copy';
import type { PosterImportQuery } from './poster-import-query';

/** Plain GET form: the server re-renders the list, no client state. */
export function PosterImportFilters({ query }: { query: PosterImportQuery }) {
  return (
    <form method="get" action={ADMIN_PATHS.aiImport} role="search" className={listStyles.filters}>
      <AdminFormField id="filter-poster-status" label="Trạng thái" compact>
        {(control) => (
          <select {...control} name="status" defaultValue={query.status ?? ''}>
            <option value="">Tất cả</option>
            {POSTER_IMPORT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {POSTER_STATUS_LABEL[status]}
              </option>
            ))}
          </select>
        )}
      </AdminFormField>
      <button type="submit" className={`${styles.btn} ${styles.btnSecondary}`}>
        Tìm
      </button>
    </form>
  );
}
