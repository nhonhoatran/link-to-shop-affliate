import Link from 'next/link';
import { SYNC_TABS, type SyncRunDto, type SyncTabCounts } from '@under30ss/shared';
import { ADMIN_PATHS } from '@/lib/admin-paths';
import { formatAdminDate } from '@/lib/format-admin-date';
import adminStyles from '../admin.module.css';
import listStyles from '../admin-list.module.css';
import { StatusTag } from '../field-error';
import { NO_MATCHING_RUNS, NO_RUNS, RUN_KIND_LABELS, RUN_STATUS_LABELS, RUN_TRIGGER_LABELS } from './alerts-copy';
import { formatDuration } from './alerts-format';
import { PastEndMessage } from './past-end-message';

const COUNT = new Intl.NumberFormat('vi-VN');
const COLUMN_COUNT = 6;

/** Sum of one counter over every tab the run read. */
export const sumTabs = (run: Pick<SyncRunDto, 'tabs'>, key: keyof SyncTabCounts): number =>
  SYNC_TABS.reduce((sum, tab) => sum + (run.tabs[tab]?.[key] ?? 0), 0);

export function RunStatus({ run }: { run: Pick<SyncRunDto, 'status'> }) {
  const label = RUN_STATUS_LABELS[run.status];
  if (run.status === 'failed') return <StatusTag tone="error">{label}</StatusTag>;
  if (run.status === 'partial') return <StatusTag tone="warning">{label}</StatusTag>;
  return <span className={`${listStyles.badge} ${run.status === 'ok' ? listStyles.badgeOk : ''}`}>{label}</span>;
}

export const runKindText = (run: Pick<SyncRunDto, 'kind' | 'apply'>): string =>
  `${RUN_KIND_LABELS[run.kind]}${run.kind === 'sync' && !run.apply ? ' (chạy thử)' : ''}`;

interface SyncRunListProps {
  items: SyncRunDto[];
  timeZone: string;
  filtered: boolean;
  /** Set when an empty page lies past the last one. */
  firstPageHref?: string | undefined;
}

export function SyncRunList({ items, timeZone, filtered, firstPageHref }: SyncRunListProps) {
  return (
    <table className={listStyles.table} role="table">
      <caption className={adminStyles.srOnly}>Lịch sử lượt chạy</caption>
      <thead role="rowgroup">
        <tr role="row">
          <th scope="col" role="columnheader">Bắt đầu</th>
          <th scope="col" role="columnheader">Loại</th>
          <th scope="col" role="columnheader">Kích hoạt</th>
          <th scope="col" role="columnheader">Thời lượng</th>
          <th scope="col" role="columnheader">Trạng thái</th>
          <th scope="col" role="columnheader">Tạo / sửa / lỗi</th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        {items.length === 0 ? (
          <tr role="row">
            <td colSpan={COLUMN_COUNT} role="cell" className={listStyles.emptyRow}>
              {firstPageHref ? <PastEndMessage firstPageHref={firstPageHref} /> : filtered ? NO_MATCHING_RUNS : NO_RUNS}
            </td>
          </tr>
        ) : (
          items.map((run) => (
            <tr key={run.id} role="row">
              <td role="cell" data-label="">
                <Link href={ADMIN_PATHS.alertRun(run.id)} className={listStyles.titleLink}>
                  <time dateTime={run.startedAt}>{formatAdminDate(run.startedAt, timeZone, true)}</time>
                </Link>
              </td>
              <td role="cell" data-label="Loại">{runKindText(run)}</td>
              <td role="cell" data-label="Kích hoạt">{RUN_TRIGGER_LABELS[run.trigger]}</td>
              <td role="cell" data-label="Thời lượng">{formatDuration(run.startedAt, run.finishedAt)}</td>
              <td role="cell" data-label="Trạng thái">
                <RunStatus run={run} />
              </td>
              <td role="cell" data-label="Tạo / sửa / lỗi">
                {COUNT.format(sumTabs(run, 'create'))} / {COUNT.format(sumTabs(run, 'update'))} / {COUNT.format(sumTabs(run, 'error'))}
                {run.issueCount > 0 ? <span className={adminStyles.hint}> · {COUNT.format(run.issueCount)} vấn đề</span> : null}
              </td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}
