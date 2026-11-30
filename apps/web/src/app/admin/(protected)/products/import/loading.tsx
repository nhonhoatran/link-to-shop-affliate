import { AdminSkeleton } from '@/components/admin/shell/admin-skeleton';
import styles from '@/components/admin/admin.module.css';

export default function AdminProductImportLoading() {
  return (
    <div className={styles.container}>
      <AdminSkeleton variant="cards" count={2} />
    </div>
  );
}
