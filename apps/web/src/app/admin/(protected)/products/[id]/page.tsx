import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { BACK_TO_LIST_LABEL } from '@/components/admin/products/product-copy';
import { ProductDeleteAction } from '@/components/admin/products/product-delete-action';
import { ProductForm } from '@/components/admin/products/product-form';
import { ProductUsagePanel } from '@/components/admin/products/product-usage-panel';
import styles from '@/components/admin/admin.module.css';
import { ADMIN_PATHS } from '@/lib/admin-paths';
import { getAdminProduct, getAdminProductUsage } from '../../../_lib/admin-product-api';

export const metadata: Metadata = { title: 'Sửa sản phẩm' };

export default async function AdminProductEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (id === 'import') notFound();
  const [product, usage] = await Promise.all([getAdminProduct(id), getAdminProductUsage(id)]);

  return (
    <div className={styles.narrow}>
      <div className={styles.toolbar}>
        <h1 className={styles.title}>{product.name}</h1>
        <div className={styles.btnGroup}>
          <Link href={ADMIN_PATHS.products} className={`${styles.btn} ${styles.btnSecondary}`}>
            {BACK_TO_LIST_LABEL}
          </Link>
          <ProductDeleteAction id={product.id} name={product.name} usageCount={usage.items.length} />
        </div>
      </div>
      <div className={styles.stack}>
        <ProductForm key={product.id} initial={product} />
        <ProductUsagePanel items={usage.items} />
      </div>
    </div>
  );
}
