import type { Metadata } from 'next';
import { DRIVE_CONNECT_RESULTS } from '@under30ss/shared';
import { SettingsForm } from '@/components/admin/settings-form';
import styles from '@/components/admin/admin.module.css';
import { parseSettingsTab } from '@/components/admin/settings/settings-tabs';
import { getAdminSettings } from '../../_lib/admin-api';
import { getDriveConnection } from '../../_lib/admin-product-api';

export const metadata: Metadata = { title: 'Cài đặt' };

export default async function AdminSettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [settings, connection, params] = await Promise.all([getAdminSettings(), getDriveConnection(), searchParams]);
  const result = DRIVE_CONNECT_RESULTS.find((entry) => entry === params.drive) ?? null;
  return (
    <div className={styles.narrow}>
      <div className={styles.toolbar}>
        <h1 className={styles.title}>Cài đặt</h1>
      </div>
      <SettingsForm
        initial={settings}
        initialTab={parseSettingsTab(params.tab)}
        drive={{ connection, result }}
      />
    </div>
  );
}
