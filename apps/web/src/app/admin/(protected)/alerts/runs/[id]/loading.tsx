import { AdminSkeleton } from '@/components/admin/shell/admin-skeleton';
import styles from '@/components/admin/admin.module.css';

export default function AdminAlertRunLoading() {
  return (
    <div className={styles.container}>
      <AdminSkeleton variant="table" count={6} />
    </div>
  );
}
