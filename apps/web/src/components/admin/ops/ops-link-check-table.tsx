import type { LinkCheckItemStatus, LinkCheckResult } from '@under30ss/shared';
import adminStyles from '../admin.module.css';
import listStyles from '../admin-list.module.css';
import { LINK_CHECK_COLUMNS, LINK_CHECK_ITEM_LABELS, LINK_CHECK_NO_ITEMS } from './ops-copy';

const COLUMN_COUNT = 4;

function ItemStatus({ status }: { status: LinkCheckItemStatus }) {
  const label = LINK_CHECK_ITEM_LABELS[status];
  return <span className={`${listStyles.badge} ${status === 'ok' ? listStyles.badgeOk : ''}`}>{label}</span>;
}

/** One row per visible item of the last run. */
export function OpsLinkCheckTable({ linkCheck }: { linkCheck: LinkCheckResult }) {
  const { page, items } = linkCheck;
  return (
    <>
      {page.message ? <p className={adminStyles.hint}>{page.message}</p> : null}
      <table className={listStyles.table} role="table">
        <caption className={adminStyles.srOnly}>Kết quả kiểm tra đích đến của từng món</caption>
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col" role="columnheader">{LINK_CHECK_COLUMNS.item}</th>
            <th scope="col" role="columnheader">{LINK_CHECK_COLUMNS.result}</th>
            <th scope="col" role="columnheader">{LINK_CHECK_COLUMNS.destination}</th>
            <th scope="col" role="columnheader">{LINK_CHECK_COLUMNS.note}</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {items.length === 0 ? (
            <tr role="row">
              <td colSpan={COLUMN_COUNT} role="cell" className={listStyles.emptyRow}>
                {LINK_CHECK_NO_ITEMS}
              </td>
            </tr>
          ) : (
            items.map((item) => (
              <tr key={item.itemId} role="row">
                <td role="cell" data-label={LINK_CHECK_COLUMNS.item}>{item.name}</td>
                <td role="cell" data-label={LINK_CHECK_COLUMNS.result}>
                  <ItemStatus status={item.status} />
                </td>
                <td role="cell" data-label={LINK_CHECK_COLUMNS.destination}>
                  {[item.finalHost, item.httpStatus?.toString()].filter(Boolean).join(' · ')}
                </td>
                <td role="cell" data-label={LINK_CHECK_COLUMNS.note}>{item.message ?? ''}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </>
  );
}
