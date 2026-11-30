import Link from 'next/link';
import type { AdminMetricsDueItemDto } from '@under30ss/shared';
import { ADMIN_PATHS } from '@/lib/admin-paths';
import { formatAdminDate } from '@/lib/format-admin-date';
import { AdminPanel } from '../admin-panel';
import listStyles from '../admin-list.module.css';
import styles from './overview.module.css';

/** Posted outfits whose metrics are due for review (SOP step 6). Hidden when nothing is due. */
/** postedAt is a calendar date: formatted in UTC so the day never shifts with the admin time zone. */
export function OverviewMetricsDueList({ items }: { items: AdminMetricsDueItemDto[] }) {
  if (items.length === 0) return null;
  return (
    <div className={styles.metricsDue}>
      <AdminPanel id="overview-metrics-due" title="Cần xem số liệu">
        <ul className={styles.recentList}>
          {items.map((item) => (
            <li key={item.id} className={styles.recentRow}>
              <Link href={ADMIN_PATHS.outfitOps(item.id)} className={styles.recentTitle}>
                {item.number !== undefined ? `#${item.number} · ${item.title}` : item.title}
              </Link>
              {item.overdue ? <span className={listStyles.badge}>Quá hạn</span> : null}
              <time dateTime={item.postedAt} className={styles.recentDate}>
                Đăng {formatAdminDate(item.postedAt, 'UTC')}
              </time>
            </li>
          ))}
        </ul>
      </AdminPanel>
    </div>
  );
}
