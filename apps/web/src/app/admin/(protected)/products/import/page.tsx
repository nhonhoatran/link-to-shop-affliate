import type { Metadata } from 'next';
import Link from 'next/link';
import { BACK_TO_LIST_LABEL, IMPORT_TITLE } from '@/components/admin/products/product-copy';
import { SheetImportForm } from '@/components/admin/sheet-import/sheet-import-form';
import styles from '@/components/admin/admin.module.css';
import { ADMIN_PATHS } from '@/lib/admin-paths';
import { getGoogleSheetSyncStatus } from '../../../_lib/admin-product-api';

export const metadata: Metadata = { title: IMPORT_TITLE };

export default async function AdminProductImportPage() {
  const googleStatus = await getGoogleSheetSyncStatus();
  return (
    <div className={styles.container}>
      <div className={styles.toolbar}>
        <h1 className={styles.title}>{IMPORT_TITLE}</h1>
        <Link href={ADMIN_PATHS.products} className={`${styles.btn} ${styles.btnSecondary}`}>
          {BACK_TO_LIST_LABEL}
        </Link>
      </div>
      <SheetImportForm googleStatus={googleStatus} />
    </div>
  );
}
