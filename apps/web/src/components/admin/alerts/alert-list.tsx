import type { AdminAlertDto } from '@under30ss/shared';
import { formatAdminDate } from '@/lib/format-admin-date';
import adminStyles from '../admin.module.css';
import listStyles from '../admin-list.module.css';
import { NO_MATCHING_ALERTS, NOTHING_TO_FIX } from './alerts-copy';
import type { SheetTabNames } from './alerts-format';
import { AlertRow } from './alert-row';
import { PastEndMessage } from './past-end-message';

interface AlertListProps {
  items: AdminAlertDto[];
  filtered: boolean;
  /** Latest automation check, shown with the empty state so "nothing to fix" says since when. */
  lastCheckedAt: string | undefined;
  tabNames: SheetTabNames;
  timeZone: string;
  /** Set when an empty page lies past the last one. */
  firstPageHref?: string | undefined;
}

const COLUMN_COUNT = 4;

/** Rows arrive already filtered, sorted (critical first) and paged by the API. */
export function AlertList({ items, filtered, lastCheckedAt, tabNames, timeZone, firstPageHref }: AlertListProps) {
  return (
    <table className={listStyles.table} role="table">
      <caption className={adminStyles.srOnly}>Danh sách cảnh báo</caption>
      <thead role="rowgroup">
        <tr role="row">
          <th scope="col" role="columnheader">Mức</th>
          <th scope="col" role="columnheader">Vấn đề và cách sửa</th>
          <th scope="col" role="columnheader">Đối tượng</th>
          <th scope="col" role="columnheader">Thời gian</th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        {items.length === 0 ? (
          <tr role="row">
            <td colSpan={COLUMN_COUNT} role="cell" className={listStyles.emptyRow}>
              {firstPageHref ? <PastEndMessage firstPageHref={firstPageHref} /> : filtered ? NO_MATCHING_ALERTS : NOTHING_TO_FIX}
              {!firstPageHref && !filtered && lastCheckedAt ? (
                <>
                  {' '}
                  (kiểm tra gần nhất <time dateTime={lastCheckedAt}>{formatAdminDate(lastCheckedAt, timeZone, true)}</time>)
                </>
              ) : null}
            </td>
          </tr>
        ) : (
          items.map((alert) => <AlertRow key={alert.id} alert={alert} tabNames={tabNames} timeZone={timeZone} />)
        )}
      </tbody>
    </table>
  );
}
