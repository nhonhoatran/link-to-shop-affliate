import Link from 'next/link';
import type { DailyReportRowDto, DailyReportSort } from '@under30ss/shared';
import { formatVnd } from '@/lib/format-vnd';
import adminStyles from '../admin.module.css';
import listStyles from '../admin-list.module.css';
import { buildProductListHref } from '../products/product-list-query';
import { POTENTIAL_COMMISSION_LABEL, SORT_LABELS, UNKNOWN_COMMISSION_UNIT } from './alerts-copy';
import styles from './alerts.module.css';
import { PastEndMessage } from './past-end-message';

const COUNT = new Intl.NumberFormat('vi-VN');
const COLUMN_COUNT = 6;

const price = (row: DailyReportRowDto): string => {
  const after = row.priceAfter === undefined ? '' : formatVnd(row.priceAfter);
  if (row.priceBefore === undefined || row.priceBefore === row.priceAfter) return after;
  const percent = row.priceChangePercent === undefined ? '' : ` (${row.priceChangePercent > 0 ? '+' : ''}${row.priceChangePercent}%)`;
  return `${formatVnd(row.priceBefore)} → ${after}${percent}`;
};

const sold = (row: DailyReportRowDto): string => {
  if (row.soldAfter === undefined) return '';
  const delta = row.soldDelta ? ` (${row.soldDelta > 0 ? '+' : ''}${COUNT.format(row.soldDelta)})` : '';
  return row.soldBefore === undefined ? COUNT.format(row.soldAfter) : `${COUNT.format(row.soldBefore)} → ${COUNT.format(row.soldAfter)}${delta}`;
};

const stock = (row: DailyReportRowDto): string => (row.stockVirtual ? 'ảo' : row.stock === undefined ? '' : COUNT.format(row.stock));

/** Absent figure with sales gained and no unit on the product: say why instead of leaving the cell blank. */
export const potentialCommissionText = (row: DailyReportRowDto): string => {
  if (row.potentialCommission !== undefined) return formatVnd(row.potentialCommission);
  return row.commissionUnit === undefined && (row.soldDelta ?? 0) > 0 ? UNKNOWN_COMMISSION_UNIT : '';
};

interface DailyReportTableProps {
  rows: DailyReportRowDto[];
  sort: DailyReportSort;
  hrefForSort: (sort: DailyReportSort) => string;
  /** Set when an empty page lies past the last one. */
  firstPageHref?: string | undefined;
}

function SortHeader({ column, sort, hrefForSort, label }: { column: DailyReportSort; sort: DailyReportSort; hrefForSort: DailyReportTableProps['hrefForSort']; label: string }) {
  const active = column === sort;
  return (
    <th scope="col" role="columnheader" aria-sort={active ? (column === 'code' ? 'ascending' : 'descending') : undefined}>
      <Link href={hrefForSort(column)} className={styles.sortLink} aria-current={active ? 'true' : undefined}>
        {label}
        {active ? <span aria-hidden="true">{column === 'code' ? ' ▴' : ' ▾'}</span> : null}
      </Link>
    </th>
  );
}

/** Rows come sorted and paged by the API; the column titles are links that ask the server for another order. */
export function DailyReportTable({ rows, sort, hrefForSort, firstPageHref }: DailyReportTableProps) {
  return (
    <table className={listStyles.table} role="table">
      <caption className={adminStyles.srOnly}>Số liệu sản phẩm trong ngày</caption>
      <thead role="rowgroup">
        <tr role="row">
          <SortHeader column="code" sort={sort} hrefForSort={hrefForSort} label={SORT_LABELS.code} />
          <th scope="col" role="columnheader">Tên</th>
          <SortHeader column="priceChange" sort={sort} hrefForSort={hrefForSort} label={`${SORT_LABELS.priceChange} trước → sau`} />
          <SortHeader column="soldDelta" sort={sort} hrefForSort={hrefForSort} label={`${SORT_LABELS.soldDelta} trước → sau`} />
          <th scope="col" role="columnheader">Tồn kho</th>
          <th scope="col" role="columnheader">{POTENTIAL_COMMISSION_LABEL}</th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        {rows.length === 0 ? (
          <tr role="row">
            <td colSpan={COLUMN_COUNT} role="cell" className={listStyles.emptyRow}>
              {firstPageHref ? <PastEndMessage firstPageHref={firstPageHref} /> : 'Báo cáo này không có sản phẩm nào'}
            </td>
          </tr>
        ) : (
          rows.map((row) => (
            <tr key={row.code} role="row">
              <td role="cell" data-label="">
                <Link href={buildProductListHref({ q: row.code, flashSale: false, page: 1 }, 1)} className={listStyles.titleLink}>
                  {row.code}
                </Link>
              </td>
              <td role="cell" data-label="Tên">{row.name}</td>
              <td role="cell" data-label="Giá">{price(row)}</td>
              <td role="cell" data-label="Đã bán">{sold(row)}</td>
              <td role="cell" data-label="Tồn kho">{stock(row)}</td>
              <td role="cell" data-label={POTENTIAL_COMMISSION_LABEL}>{potentialCommissionText(row)}</td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}
