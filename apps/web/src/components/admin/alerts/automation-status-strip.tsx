import Link from 'next/link';
import type { ReactNode } from 'react';
import type { AutomationStatusDto, SyncRunDto } from '@under30ss/shared';
import { ADMIN_PATHS } from '@/lib/admin-paths';
import adminStyles from '../admin.module.css';
import formStyles from '../admin-form.module.css';
import { FormError } from '../field-error';
import { RUN_STATUS_LABELS, STATUS_UNAVAILABLE } from './alerts-copy';
import { formatAgo, formatMoment, googleSheetHref } from './alerts-format';
import styles from './alerts.module.css';

interface AutomationStatusStripProps {
  status: AutomationStatusDto | null;
  timeZone: string;
  now: Date;
  runsHref: string;
  /** The run buttons, shown under the status so their note and outcome sit with it. */
  children?: ReactNode;
}

const SETTINGS_AUTOMATION_HREF = `${ADMIN_PATHS.settings}?tab=automation`;

function RunMoment({ iso, timeZone, now }: { iso: string; timeZone: string; now: Date }) {
  return (
    <>
      <time dateTime={iso}>{formatMoment(iso, timeZone, now)}</time> ({formatAgo(iso, now)})
    </>
  );
}

const runOutcome = (run: SyncRunDto): string => `${RUN_STATUS_LABELS[run.status]}${run.apply || run.status === 'dry-run' ? '' : ' (chạy thử)'}`;

/** Top of every view: when the Sheet was last read, whether automation is on, and whether the data is stale. */
export function AutomationStatusStrip({ status, timeZone, now, runsHref, children }: AutomationStatusStripProps) {
  if (!status) {
    return (
      <div className={styles.status}>
        <FormError tone="warning" message={STATUS_UNAVAILABLE} />
        <div className={styles.actions}>{children}</div>
      </div>
    );
  }
  const { lastSync, lastDaily, sheetLinks, nextSyncAt } = status;
  const sheetHref = googleSheetHref(sheetLinks?.editUrl);
  return (
    <section aria-label="Trạng thái đồng bộ" className={styles.status}>
      {status.staleSync ? (
        <p role="alert" className={formStyles.formError}>
          Dữ liệu từ Sheet đã cũ: lâu rồi chưa có lượt đồng bộ thành công. Xem lỗi ở <Link href={runsHref}>Lịch sử đồng bộ</Link>{' '}
          rồi bấm “Chạy ngay”.
        </p>
      ) : null}
      {!status.autoSyncEnabled ? (
        <p className={`${formStyles.formError} ${formStyles.formWarning}`}>
          Đang tắt tự động đồng bộ — <Link href={SETTINGS_AUTOMATION_HREF}>bật trong Cài đặt</Link>
        </p>
      ) : null}
      <p className={styles.statusLine}>
        {lastSync ? (
          <span>
            Đồng bộ lần cuối <RunMoment iso={lastSync.startedAt} timeZone={timeZone} now={now} /> · {runOutcome(lastSync)}
          </span>
        ) : (
          <span>Chưa có lượt đồng bộ nào</span>
        )}
        {status.autoSyncEnabled && nextSyncAt ? (
          <span>
            · Lượt tới khoảng <time dateTime={nextSyncAt}>{formatMoment(nextSyncAt, timeZone, now)}</time>
          </span>
        ) : null}
        {status.running ? <strong>· Đang có lượt chạy…</strong> : null}
      </p>
      <p className={`${styles.statusLine} ${adminStyles.hint}`}>
        {lastDaily ? (
          <span>
            Báo cáo ngày gần nhất <RunMoment iso={lastDaily.startedAt} timeZone={timeZone} now={now} /> · {runOutcome(lastDaily)}
          </span>
        ) : null}
        {!status.dailyReportEnabled ? (
          <span>
            Báo cáo ngày tự động đang tắt — <Link href={SETTINGS_AUTOMATION_HREF}>bật trong Cài đặt</Link>
          </span>
        ) : null}
        {sheetHref ? (
          <a href={sheetHref} target="_blank" rel="noopener noreferrer">
            Mở Google Sheet
          </a>
        ) : null}
      </p>
      <div className={styles.actions}>{children}</div>
    </section>
  );
}
