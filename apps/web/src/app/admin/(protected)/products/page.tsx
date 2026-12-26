import type { Metadata } from 'next';
import { CollectionPagination } from '@/components/admin/collections/collection-pagination';
import { PRODUCT_LIST_TITLE } from '@/components/admin/products/product-copy';
import { ProductImageDrivePanel } from '@/components/admin/products/product-image-drive-panel';
import { ProductListFilters } from '@/components/admin/products/product-list-filters';
import { buildProductListHref, parseProductListQuery } from '@/components/admin/products/product-list-query';
import { ProductListTable } from '@/components/admin/products/product-list-table';
import styles from '@/components/admin/admin.module.css';
import { getWebEnv } from '@/lib/web-env';
import { getAdminProductList, getDriveConnection, getLatestProductImageRun } from '../../_lib/admin-product-api';

export const metadata: Metadata = { title: PRODUCT_LIST_TITLE };

export default async function AdminProductListPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = parseProductListQuery(await searchParams);
  const [list, connection, { run }] = await Promise.all([getAdminProductList(query), getDriveConnection(), getLatestProductImageRun()]);
  const totalPages = Math.max(1, Math.ceil(list.total / list.size));
  const filtered = query.q !== '' || query.flashSale;

  return (
    <div className={styles.container}>
      <div className={styles.toolbar}>
        <h1 className={styles.title}>{PRODUCT_LIST_TITLE}</h1>
      </div>
      <ProductImageDrivePanel connection={connection} initialRun={run} timeZone={getWebEnv().ADMIN_TIME_ZONE} />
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
