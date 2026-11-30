import type { Metadata } from 'next';
import Link from 'next/link';
import { CollectionPagination } from '@/components/admin/collections/collection-pagination';
import { PRODUCT_ADD_LABEL, PRODUCT_IMPORT_LABEL, PRODUCT_LIST_TITLE } from '@/components/admin/products/product-copy';
import { ProductListFilters } from '@/components/admin/products/product-list-filters';
import { buildProductListHref, parseProductListQuery } from '@/components/admin/products/product-list-query';
import { ProductListTable } from '@/components/admin/products/product-list-table';
import styles from '@/components/admin/admin.module.css';
import { ADMIN_PATHS } from '@/lib/admin-paths';
import { getAdminProductList } from '../../_lib/admin-product-api';

export const metadata: Metadata = { title: PRODUCT_LIST_TITLE };

export default async function AdminProductListPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = parseProductListQuery(await searchParams);
  const list = await getAdminProductList(query);
  const totalPages = Math.max(1, Math.ceil(list.total / list.size));
  const filtered = query.q !== '' || query.flashSale;

  return (
    <div className={styles.container}>
      <div className={styles.toolbar}>
        <h1 className={styles.title}>{PRODUCT_LIST_TITLE}</h1>
        <div className={styles.btnGroup}>
          <Link href={ADMIN_PATHS.productImport} className={`${styles.btn} ${styles.btnSecondary}`}>
            {PRODUCT_IMPORT_LABEL}
          </Link>
          <Link href={ADMIN_PATHS.productNew} className={`${styles.btn} ${styles.btnPrimary}`}>
            {PRODUCT_ADD_LABEL}
          </Link>
        </div>
      </div>
      <div className={styles.panel}>
        <ProductListFilters query={query} />
        <ProductListTable items={list.items} filtered={filtered} />
        <CollectionPagination
          page={list.page}
          totalPages={totalPages}
          hrefForPage={(target) => buildProductListHref(query, target)}
        />
      </div>
    </div>
  );
}
