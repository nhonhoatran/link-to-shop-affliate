'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import type { GoogleSheetSyncStatus } from '@under30ss/shared';
import { ADMIN_PATHS } from '@/lib/admin-paths';
import styles from '../admin.module.css';
import formStyles from '../admin-form.module.css';
import { AdminFormField } from '../admin-form-field';
import { AdminPanel } from '../admin-panel';
import { FormError } from '../field-error';
import {
  IMPORT_FILE_HINT,
  IMPORT_GOOGLE_LABEL,
  IMPORT_GOOGLE_PENDING_LABEL,
  IMPORT_GOOGLE_SETTINGS_LINK,
  IMPORT_GOOGLE_SOURCE_NOTE,
  IMPORT_GOOGLE_UNCONFIGURED_HINT,
  IMPORT_KIND_OPTIONS,
  IMPORT_TEXT_HINT,
  OUTFIT_NUMBER_MAX_DIGITS,
  importGoogleRangeHint,
} from '../products/product-copy';
import { StatusMessage } from '../save-status-text';
import { SheetImportResultPanel } from './sheet-import-result';
import { useSheetImport, type SheetImportKind } from './use-sheet-import';

interface SheetImportFormProps {
  /** Null when the status could not be read: treated like "not configured". */
  googleStatus: GoogleSheetSyncStatus | null;
}

export function SheetImportForm({ googleStatus }: SheetImportFormProps) {
  const [kind, setKind] = useState<SheetImportKind>('products');
  const [outfitNumber, setOutfitNumber] = useState('');
  const [text, setText] = useState('');
  const { result, pending, formError, fieldErrors, blockedReason, source, pendingSource, preview, previewGoogle, apply, readFile } = useSheetImport({
    kind,
    outfitNumber,
    text,
  });

  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (Object.keys(fieldErrors).length > 0) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [fieldErrors]);

  const googleReady = googleStatus?.configured === true;
  const googleRange = kind === 'mapping' ? googleStatus?.mappingRange : googleStatus?.productRange;

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    const content = await readFile(file);
    if (content !== null) setText(content);
    input.value = '';
  };

  return (
    <div className={styles.stack}>
      <AdminPanel id="sheet-import-input" title="Dữ liệu từ Sheet">
        <form
          ref={formRef}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void preview();
          }}
        >
          <FormError message={formError} />
          <p className={styles.hint}>
            {googleReady && googleRange ? (
              importGoogleRangeHint(googleRange)
            ) : (
              <>
                {IMPORT_GOOGLE_UNCONFIGURED_HINT} <Link href={`${ADMIN_PATHS.settings}#settings-google-sheet-title`}>{IMPORT_GOOGLE_SETTINGS_LINK}</Link>.
              </>
            )}
          </p>
          <AdminFormField id="sheet-import-kind" label="Loại dữ liệu">
            {(control) => (
              <select {...control} value={kind} onChange={(event) => setKind(event.target.value as SheetImportKind)}>
                {IMPORT_KIND_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            )}
          </AdminFormField>
          {kind === 'mapping' ? (
            <AdminFormField
              id="sheet-import-outfit-number"
              label="Mã outfit"
              hint="Chỉ lấy các hàng của outfit này; hàng của outfit khác sẽ bị bỏ qua"
              error={fieldErrors.outfitNumber}
            >
              {(control) => (
                <input
                  {...control}
                  inputMode="numeric"
                  value={outfitNumber}
                  maxLength={OUTFIT_NUMBER_MAX_DIGITS}
                  onChange={(event) => setOutfitNumber(event.target.value.replace(/[^0-9]/g, ''))}
                />
              )}
            </AdminFormField>
          ) : null}
          <AdminFormField id="sheet-import-text" label="Dán dữ liệu" hint={IMPORT_TEXT_HINT} error={fieldErrors.text}>
            {(control) => (
              <textarea {...control} rows={8} spellCheck={false} value={text} onChange={(event) => setText(event.target.value)} />
            )}
          </AdminFormField>
          <AdminFormField id="sheet-import-file" label="Chọn tệp" hint={IMPORT_FILE_HINT} error={fieldErrors.file}>
            {(control) => <input {...control} type="file" accept=".csv,.tsv,.txt" onChange={(event) => void onFile(event)} />}
          </AdminFormField>
          <div className={formStyles.formActions}>
            <StatusMessage>{result && blockedReason ? blockedReason : result && source === 'google' ? IMPORT_GOOGLE_SOURCE_NOTE : ''}</StatusMessage>
            <button type="submit" className={`${styles.btn} ${styles.btnSecondary}`} disabled={pending !== null}>
              {pending === 'preview' && pendingSource === 'text' ? 'Đang xem trước…' : 'Xem trước'}
            </button>
            {googleReady ? (
              <button
                type="button"
                className={`${styles.btn} ${styles.btnSecondary}`}
                disabled={pending !== null}
                onClick={() => void previewGoogle()}
              >
                {pending === 'preview' && pendingSource === 'google' ? IMPORT_GOOGLE_PENDING_LABEL : IMPORT_GOOGLE_LABEL}
              </button>
            ) : null}
            <button
              type="button"
              className={`${styles.btn} ${styles.btnPrimary}`}
              disabled={pending !== null || blockedReason !== null}
              onClick={() => void apply()}
            >
              {pending === 'apply' ? 'Đang áp dụng…' : 'Áp dụng'}
            </button>
          </div>
        </form>
      </AdminPanel>
      {result ? <SheetImportResultPanel result={result} /> : null}
    </div>
  );
}
