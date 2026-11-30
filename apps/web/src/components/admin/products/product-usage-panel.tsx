import Link from 'next/link';
import type { ProductUsageItemDto } from '@under30ss/shared';
import { ADMIN_PATHS } from '@/lib/admin-paths';
import styles from '../admin.module.css';
import listStyles from '../admin-list.module.css';
import { AdminPanel } from '../admin-panel';

const COLUMN_COUNT = 3;

export function ProductUsagePanel({ items }: { items: ProductUsageItemDto[] }) {
  return (
    <AdminPanel id="product-usage" title="Outfit đang dùng mã này">
      <table className={listStyles.table} role="table">
        <caption className={styles.srOnly}>Outfit đang dùng mã này</caption>
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col" role="columnheader">Tên</th>
            <th scope="col" role="columnheader">Trạng thái</th>
            <th scope="col" role="columnheader">Món</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {items.length === 0 ? (
            <tr role="row">
              <td colSpan={COLUMN_COUNT} role="cell" className={listStyles.emptyRow}>
                Chưa có outfit nào dùng mã này.
              </td>
            </tr>
          ) : (
            items.map((item) => (
              <tr key={item.outfitId} role="row">
                <td role="cell" data-label="">
                  <Link href={ADMIN_PATHS.outfitEdit(item.outfitId)} className={listStyles.titleLink}>
                    {item.number === undefined ? item.title : `#${item.number} ${item.title}`}
                  </Link>
                </td>
                <td role="cell" data-label="Trạng thái">
                  <span className={`${listStyles.badge} ${item.status === 'published' ? listStyles.badgeOk : ''}`}>
                    {item.status === 'published' ? 'Đã đăng' : 'Bản nháp'}
                  </span>
                </td>
                <td role="cell" data-label="Món">{item.itemNames.join(', ')}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </AdminPanel>
  );
}
