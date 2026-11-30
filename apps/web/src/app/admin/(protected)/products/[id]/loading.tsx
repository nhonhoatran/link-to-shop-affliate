import { AdminSkeleton } from '@/components/admin/shell/admin-skeleton';
import styles from '@/components/admin/admin.module.css';

export default function AdminProductEditLoading() {
  return (
    <div className={styles.narrow}>
      <AdminSkeleton variant="cards" count={4} />
    </div>
  );
}
