import type { SheetImportRowResult } from '@under30ss/shared';
import styles from '../admin.module.css';
import listStyles from '../admin-list.module.css';
import { StatusTag } from '../field-error';
import importStyles from './sheet-import.module.css';
import { IMPORT_ROWS_SHOWN_MAX, SHEET_ACTION_LABELS, fieldLabel, importRowsRemaining } from '../products/product-copy';

const COLUMN_COUNT = 5;

/** At most IMPORT_ROWS_SHOWN_MAX rows are drawn; the summary above always counts all of them. */
export function SheetImportRowsTable({ rows }: { rows: SheetImportRowResult[] }) {
  const shown = rows.slice(0, IMPORT_ROWS_SHOWN_MAX);
  const remaining = rows.length - shown.length;
  return (
    <table className={listStyles.table} role="table">
      <caption className={styles.srOnly}>Các hàng của dữ liệu nhập</caption>
      <thead role="rowgroup">
        <tr role="row">
          <th scope="col" role="columnheader">Hàng</th>
          <th scope="col" role="columnheader">Mã</th>
          <th scope="col" role="columnheader">Hành động</th>
          <th scope="col" role="columnheader">Trường đổi</th>
          <th scope="col" role="columnheader">Thông báo</th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        {shown.length === 0 ? (
          <tr role="row">
            <td colSpan={COLUMN_COUNT} role="cell" className={listStyles.emptyRow}>
              Không có hàng dữ liệu nào.
            </td>
          </tr>
        ) : (
          shown.map((row) => (
            <tr key={row.row} role="row">
              <td role="cell" data-label="Hàng">{row.row}</td>
              <td role="cell" data-label="Mã">{row.key}</td>
              <td role="cell" data-label="Hành động">
                <span className={`${listStyles.badge} ${row.action === 'create' || row.action === 'update' ? listStyles.badgeOk : ''}`}>
                  {SHEET_ACTION_LABELS[row.action]}
                </span>
              </td>
              <td role="cell" data-label="Trường đổi">{row.changes.map(fieldLabel).join(', ')}</td>
              <td role="cell" data-label="Thông báo">
                <div className={importStyles.tags}>
                  {row.messages.map((message, index) => (
                    <StatusTag key={`${index}:${message}`} tone={row.action === 'error' ? 'error' : 'warning'}>
                      {message}
                    </StatusTag>
                  ))}
                </div>
              </td>
            </tr>
          ))
        )}
        {remaining > 0 ? (
          <tr role="row">
            <td colSpan={COLUMN_COUNT} role="cell" className={listStyles.emptyRow}>
              {importRowsRemaining(remaining)}
            </td>
          </tr>
        ) : null}
      </tbody>
    </table>
  );
}
