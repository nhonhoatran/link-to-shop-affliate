import type { Metadata } from 'next';
import Link from 'next/link';
import { BACK_TO_LIST_LABEL, PRODUCT_ADD_LABEL } from '@/components/admin/products/product-copy';
import { ProductForm } from '@/components/admin/products/product-form';
import styles from '@/components/admin/admin.module.css';
import { ADMIN_PATHS } from '@/lib/admin-paths';

export const metadata: Metadata = { title: PRODUCT_ADD_LABEL };

export default function AdminProductNewPage() {
  return (
    <div className={styles.narrow}>
      <div className={styles.toolbar}>
        <h1 className={styles.title}>{PRODUCT_ADD_LABEL}</h1>
        <Link href={ADMIN_PATHS.products} className={`${styles.btn} ${styles.btnSecondary}`}>
          {BACK_TO_LIST_LABEL}
        </Link>
      </div>
      <ProductForm />
    </div>
  );
}
