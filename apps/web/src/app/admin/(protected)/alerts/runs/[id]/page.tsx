import type { Metadata } from 'next';
import Link from 'next/link';
import styles from '@/components/admin/admin.module.css';
import { sheetTabNames } from '@/components/admin/alerts/alerts-format';
import { parseRunDetailQuery } from '@/components/admin/alerts/alerts-query';
import { SyncRunDetail } from '@/components/admin/alerts/sync-run-detail';
import { ADMIN_PATHS } from '@/lib/admin-paths';
import { getWebEnv } from '@/lib/web-env';
import { getAdminSettings } from '../../../../_lib/admin-api';
import { getAutomationStatus, getSyncRun } from '../../../../_lib/admin-automation-api';

export const metadata: Metadata = { title: 'Chi tiết lượt chạy' };

export default async function AdminAlertRunPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, raw] = await Promise.all([params, searchParams]);
  const query = parseRunDetailQuery(raw);
  const [run, status, settings] = await Promise.all([getSyncRun(id, query), getAutomationStatus(), getAdminSettings()]);

  return (
    <div className={styles.container}>
      <div className={styles.toolbar}>
        <h1 className={styles.title}>Chi tiết lượt chạy</h1>
        <Link href={`${ADMIN_PATHS.alerts}?view=runs`} className={`${styles.btn} ${styles.btnSecondary}`}>
          Quay lại lịch sử
        </Link>
      </div>
      <SyncRunDetail
        run={run}
        query={query}
        sheetLinks={status?.sheetLinks ?? null}
        tabNames={sheetTabNames(settings.googleSheet)}
        timeZone={getWebEnv().ADMIN_TIME_ZONE}
      />
    </div>
  );
}
