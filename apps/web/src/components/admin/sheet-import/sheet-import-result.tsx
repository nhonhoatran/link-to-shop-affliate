import { SHEET_ROW_ACTIONS, type SheetImportResult } from '@under30ss/shared';
import styles from '../admin.module.css';
import listStyles from '../admin-list.module.css';
import { AdminPanel } from '../admin-panel';
import { FormError, StatusTag } from '../field-error';
import { SHEET_ACTION_LABELS, fieldLabel } from '../products/product-copy';
import { SheetImportRowsTable } from './sheet-import-rows-table';
import importStyles from './sheet-import.module.css';

/** Preview or applied result: recognised columns, problems with the header, per-action totals and the rows. */
export function SheetImportResultPanel({ result }: { result: SheetImportResult }) {
  return (
    <AdminPanel id="sheet-import-result" title={result.applied ? 'Kết quả áp dụng' : 'Kết quả xem trước'}>
      {result.messages.map((message, index) => (
        <FormError key={`${index}:${message}`} message={message} tone={result.applied ? 'warning' : 'error'} />
      ))}
      <div className={importStyles.summary}>
        {SHEET_ROW_ACTIONS.map((action) => (
          <span
            key={action}
            className={`${listStyles.badge} ${(action === 'create' || action === 'update') && result.summary[action] > 0 ? listStyles.badgeOk : ''}`}
          >
            {SHEET_ACTION_LABELS[action]}: {result.summary[action]}
          </span>
        ))}
        {result.applied ? (
          <span className={`${listStyles.badge} ${listStyles.badgeOk}`}>
            Đã cập nhật giá/link cho {result.propagatedOutfits} outfit
          </span>
        ) : null}
      </div>
      <div className={importStyles.columns}>
        <h3 className={styles.panelTitle}>Cột đã nhận</h3>
        {result.columns.length === 0 ? (
          <p className={styles.hint}>Chưa nhận được cột nào{result.headerRow === 0 ? ' (không thấy hàng tiêu đề)' : ''}.</p>
        ) : (
          <ul className={importStyles.columnList}>
            {result.columns.map((column) => (
              <li key={`${column.field}:${column.header}`}>
                {fieldLabel(column.field)} ← {column.header}
              </li>
            ))}
          </ul>
        )}
        {result.missingRequired.length > 0 ? (
          <div className={importStyles.tags}>
            <span className={styles.hint}>Thiếu cột bắt buộc:</span>
            {result.missingRequired.map((field) => (
              <StatusTag key={field} tone="error">
                {fieldLabel(field)}
              </StatusTag>
            ))}
          </div>
        ) : null}
        {result.unknownHeaders.length > 0 ? (
          <p className={styles.hint}>Tiêu đề không nhận ra (bỏ qua): {result.unknownHeaders.join(', ')}</p>
        ) : null}
      </div>
      <SheetImportRowsTable rows={result.rows} />
    </AdminPanel>
  );
}
