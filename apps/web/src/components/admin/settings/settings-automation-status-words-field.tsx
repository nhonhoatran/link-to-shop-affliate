import { isPublishStatus, type SyncStatusValueDto } from '@under30ss/shared';
import adminStyles from '../admin.module.css';
import formStyles from '../admin-form.module.css';
import listStyles from '../admin-list.module.css';
import type { FieldErrors } from '../validation-messages';
import type { WordRow } from './settings-automation-form-state';
import { SettingsAutomationWordList } from './settings-automation-word-list';

interface SettingsAutomationStatusWordsFieldProps {
  rows: WordRow[];
  /** "Trạng thái" values met by the last sync; empty hides the preview. */
  sheetValues: readonly SyncStatusValueDto[];
  errors: FieldErrors;
  onChange: (rows: WordRow[]) => void;
}

const countByValue = (values: readonly SyncStatusValueDto[]): [string, number][] => {
  const counts = new Map<string, number>();
  for (const { value, count } of values) counts.set(value, (counts.get(value) ?? 0) + count);
  return [...counts];
};

/** Reads each Sheet value against the words being typed, so the effect shows before saving. */
function StatusWordsPreview({ words, sheetValues }: { words: string[]; sheetValues: readonly SyncStatusValueDto[] }) {
  return (
    <div className={formStyles.field}>
      <h3 id="settings-sheet-sync-status-preview-title" className={adminStyles.panelTitle}>
        Giá trị đang có trong Sheet
      </h3>
      <p className={adminStyles.hint}>Theo lượt đồng bộ gần nhất. Kết quả đổi ngay khi sửa danh sách chữ ở trên, kể cả khi chưa lưu.</p>
      <ul aria-labelledby="settings-sheet-sync-status-preview-title">
        {countByValue(sheetValues).map(([value, count]) => {
          const published = isPublishStatus(value, words);
          return (
            <li key={value}>
              “{value}” ({count} dòng) →{' '}
              <span className={`${listStyles.badge} ${published ? listStyles.badgeOk : ''}`}>{published ? 'Đã đăng' : 'Bản nháp'}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function SettingsAutomationStatusWordsField({ rows, sheetValues, errors, onChange }: SettingsAutomationStatusWordsFieldProps) {
  return (
    <>
      <SettingsAutomationWordList name="publishStatusWords" rows={rows} errors={errors} required onChange={onChange} />
      {sheetValues.length > 0 ? <StatusWordsPreview words={rows.map((row) => row.value)} sheetValues={sheetValues} /> : null}
    </>
  );
}
