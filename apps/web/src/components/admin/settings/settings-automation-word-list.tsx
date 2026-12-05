import { normalizeStatusWord, SHEET_SYNC_MAX_WORDS } from '@under30ss/shared';
import adminStyles from '../admin.module.css';
import formStyles from '../admin-form.module.css';
import { AdminFormField } from '../admin-form-field';
import { FieldError } from '../field-error';
import type { FieldErrors } from '../validation-messages';
import { sheetSyncWordMaxLength, WORD_LIST_COPY, type SheetSyncWordListKey } from './settings-automation-copy';
import { newWordRow, type WordRow } from './settings-automation-form-state';
import { DUPLICATE_WORDS_MESSAGE } from './settings-automation-messages';
import styles from './settings-repeatable-list.module.css';

interface SettingsAutomationWordListProps {
  name: SheetSyncWordListKey;
  rows: WordRow[];
  errors: FieldErrors;
  /** The last row cannot be removed when the list needs at least one word. */
  required: boolean;
  onChange: (rows: WordRow[]) => void;
}

const hasDuplicateWords = (rows: WordRow[]): boolean => {
  const words = rows.map((row) => normalizeStatusWord(row.value)).filter((word) => word !== '');
  return new Set(words).size !== words.length;
};

export function SettingsAutomationWordList({ name, rows, errors, required, onChange }: SettingsAutomationWordListProps) {
  const copy = WORD_LIST_COPY[name];
  const idPrefix = `settings-sheet-sync-${name}`;
  const maxLength = sheetSyncWordMaxLength(name);
  const keepLast = required && rows.length <= 1;
  const full = rows.length >= SHEET_SYNC_MAX_WORDS;
  const listErrorId = `${idPrefix}-error`;
  const savedListError = errors[`sheetSync.${name}`];
  // The shared check also counts blank rows as duplicates of each other; those already carry their own row error.
  const listError = savedListError === DUPLICATE_WORDS_MESSAGE && !hasDuplicateWords(rows) ? undefined : savedListError;
  return (
    <div role="group" aria-labelledby={`${idPrefix}-title`} className={formStyles.field}>
      <h3 id={`${idPrefix}-title`} className={adminStyles.panelTitle}>
        {copy.title}
      </h3>
      <p className={adminStyles.hint}>{copy.hint}</p>
      {rows.map((row, index) => (
        <div key={row.key} className={styles.row}>
          <div className={styles.rowFields}>
            <AdminFormField id={`${idPrefix}-${index}`} label={`${copy.item} ${index + 1}`} error={errors[`sheetSync.${name}.${index}`]}>
              {(control) => (
                <input
                  {...control}
                  // A whole-list error (e.g. duplicates) marks every row, so the failed save focuses the list.
                  aria-invalid={control['aria-invalid'] ?? (listError ? true : undefined)}
                  aria-describedby={[control['aria-describedby'], listError ? listErrorId : null].filter(Boolean).join(' ') || undefined}
                  maxLength={maxLength}
                  value={row.value}
                  onChange={(e) => onChange(rows.map((item) => (item.key === row.key ? { ...item, value: e.target.value } : item)))}
                />
              )}
            </AdminFormField>
          </div>
          <div className={styles.rowActions}>
            <button
              type="button"
              className={`${adminStyles.btn} ${adminStyles.btnSecondary}`}
              aria-label={`Xoá ${copy.item.toLowerCase()} ${index + 1}`}
              disabled={keepLast}
              onClick={() => onChange(rows.filter((item) => item.key !== row.key))}
            >
              Xoá
            </button>
          </div>
        </div>
      ))}
      <FieldError id={listErrorId} message={listError} />
      <div className={adminStyles.btnGroup}>
        <button
          type="button"
          className={`${adminStyles.btn} ${adminStyles.btnSecondary}`}
          disabled={full}
          onClick={() => onChange([...rows, newWordRow()])}
        >
          {copy.add}
        </button>
        {full ? <p className={adminStyles.hint}>Tối đa {SHEET_SYNC_MAX_WORDS} dòng</p> : null}
      </div>
    </div>
  );
}
