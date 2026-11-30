import { ADMIN_PATHS } from '@/lib/admin-paths';
import styles from '../admin.module.css';
import listStyles from '../admin-list.module.css';
import { AdminFormField } from '../admin-form-field';
import { FLASH_SALE_FLAG_LABEL } from './product-copy';
import type { ProductListQuery } from './product-list-query';

/** Plain GET form: the server re-renders the list, no client state. */
export function ProductListFilters({ query }: { query: ProductListQuery }) {
  return (
    <form method="get" action={ADMIN_PATHS.products} role="search" className={listStyles.filters}>
      <AdminFormField id="filter-q" label="Tìm theo mã, tên hoặc link" compact>
        {(control) => <input {...control} type="search" name="q" defaultValue={query.q} maxLength={100} />}
      </AdminFormField>
      <AdminFormField id="filter-flash-sale" label="Giá flash sale" compact>
        {(control) => (
          <select {...control} name="flashSale" defaultValue={query.flashSale ? 'true' : ''}>
            <option value="">Tất cả</option>
            <option value="true">{FLASH_SALE_FLAG_LABEL}</option>
          </select>
        )}
      </AdminFormField>
      <button type="submit" className={`${styles.btn} ${styles.btnSecondary}`}>
        Tìm
      </button>
    </form>
  );
}
