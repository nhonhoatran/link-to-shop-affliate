import Link from 'next/link';
import type { AdminProductListItemDto } from '@under30ss/shared';
import { ADMIN_PATHS } from '@/lib/admin-paths';
import { formatVnd } from '@/lib/format-vnd';
import styles from '../admin.module.css';
import { StatusTag } from '../field-error';
import listStyles from '../admin-list.module.css';
import { formatCommission } from './format-commission';
import { EMPTY_ALL, EMPTY_FILTERED, FLASH_SALE_LABEL, OPEN_SHOP_LABEL, openShopLabel } from './product-copy';

const COLUMN_COUNT = 8;
const COUNT = new Intl.NumberFormat('vi-VN');
const count = (value: number | undefined): string => (value === undefined ? '' : COUNT.format(value));

export function ProductListTable({ items, filtered }: { items: AdminProductListItemDto[]; filtered: boolean }) {
  return (
    <table className={listStyles.table} role="table">
      <caption className={styles.srOnly}>Danh sách sản phẩm</caption>
      <thead role="rowgroup">
        <tr role="row">
          <th scope="col" role="columnheader">Mã</th>
          <th scope="col" role="columnheader">Tên</th>
          <th scope="col" role="columnheader">Giá</th>
          <th scope="col" role="columnheader">Tồn kho</th>
          <th scope="col" role="columnheader">Đã bán</th>
          <th scope="col" role="columnheader">Hoa hồng</th>
          <th scope="col" role="columnheader">Số outfit</th>
          <th scope="col" role="columnheader">
            <span className={styles.srOnly}>Link affiliate</span>
          </th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        {items.length === 0 ? (
          <tr role="row">
            <td colSpan={COLUMN_COUNT} role="cell" className={listStyles.emptyRow}>
              {filtered ? EMPTY_FILTERED : EMPTY_ALL}
            </td>
          </tr>
        ) : (
          items.map((item) => (
            <tr key={item.id} role="row">
              <td role="cell" data-label="">
                <Link href={ADMIN_PATHS.productEdit(item.id)} className={listStyles.titleLink}>
                  {item.code}
                </Link>
              </td>
              <td role="cell" data-label="Tên">{item.name}</td>
              <td role="cell" data-label="Giá">
                {item.price === undefined ? '' : formatVnd(item.price)}{' '}
                {item.isFlashSale ? (
                  <StatusTag tone="warning">{FLASH_SALE_LABEL}</StatusTag>
                ) : null}
              </td>
              <td role="cell" data-label="Tồn kho">{count(item.stock)}</td>
              <td role="cell" data-label="Đã bán">{count(item.soldCount)}</td>
              <td role="cell" data-label="Hoa hồng">{formatCommission(item)}</td>
              <td role="cell" data-label="Số outfit">{item.usageCount}</td>
              <td role="cell" data-label="">
                <a
                  href={item.affiliateUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={listStyles.titleLink}
                  aria-label={openShopLabel(item.name)}
                >
                  {OPEN_SHOP_LABEL}
                </a>
              </td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}
