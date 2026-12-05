import {
  DEFAULT_GOOGLE_SHEET_COLLECTION_OUTFIT_RANGE,
  DEFAULT_GOOGLE_SHEET_COLLECTION_RANGE,
  DEFAULT_GOOGLE_SHEET_MAPPING_RANGE,
  DEFAULT_GOOGLE_SHEET_OUTFIT_RANGE,
  DEFAULT_GOOGLE_SHEET_PRODUCT_RANGE,
  MAX_GOOGLE_SHEET_RANGE_LENGTH,
} from '@under30ss/shared';
import styles from '../admin.module.css';
import { AdminFormField } from '../admin-form-field';
import { AdminPanel } from '../admin-panel';
import type { FieldErrors } from '../validation-messages';
import { GOOGLE_SHEET_RANGE_KEYS, type GoogleSheetRangeKey, type GoogleSheetValues } from './settings-form-state';

interface SettingsGoogleSheetFieldsProps {
  values: GoogleSheetValues;
  errors: FieldErrors;
  onChange: (patch: Partial<GoogleSheetValues>) => void;
}

const RANGE_FIELDS: Record<GoogleSheetRangeKey, { id: string; label: string; fallback: string }> = {
  productRange: { id: 'settings-google-product-range', label: 'Tên tab danh mục sản phẩm', fallback: DEFAULT_GOOGLE_SHEET_PRODUCT_RANGE },
  outfitRange: { id: 'settings-google-outfit-range', label: 'Tên tab outfit', fallback: DEFAULT_GOOGLE_SHEET_OUTFIT_RANGE },
  mappingRange: { id: 'settings-google-mapping-range', label: 'Tên tab món của outfit', fallback: DEFAULT_GOOGLE_SHEET_MAPPING_RANGE },
  collectionRange: { id: 'settings-google-collection-range', label: 'Tên tab bộ sưu tập', fallback: DEFAULT_GOOGLE_SHEET_COLLECTION_RANGE },
  collectionOutfitRange: {
    id: 'settings-google-collection-outfit-range',
    label: 'Tên tab outfit của bộ sưu tập',
    fallback: DEFAULT_GOOGLE_SHEET_COLLECTION_OUTFIT_RANGE,
  },
};

const apiKeyHint = ({ apiKeyHint, removeApiKey }: GoogleSheetValues): string => {
  if (removeApiKey) return 'Key đang dùng sẽ bị xoá khi bấm Lưu, đồng bộ trực tiếp sẽ tắt.';
  if (apiKeyHint) return `Đang dùng key kết thúc bằng …${apiKeyHint}. Để trống để giữ nguyên, nhập key mới để thay.`;
  return 'Tạo ở Google Cloud > APIs & Services > Credentials, chỉ cho phép Google Sheets API.';
};

export function SettingsGoogleSheetFields({ values, errors, onChange }: SettingsGoogleSheetFieldsProps) {
  return (
    <AdminPanel id="settings-google-sheet" title="Đồng bộ Google Sheet">
      <p className={styles.hint}>
        Trang Nhập Sheet và đồng bộ tự động (tab Tự động &amp; cảnh báo) đọc trực tiếp Sheet này, không cần dán. Sheet phải chia sẻ “Bất kỳ ai có đường liên kết”, quyền Người xem.
      </p>
      <AdminFormField
        id="settings-google-sheet-id"
        label="Link Google Sheet"
        hint="Dán link Sheet hoặc ID. Để trống để tắt đồng bộ trực tiếp."
        error={errors['googleSheet.spreadsheetId']}
      >
        {(control) => (
          <input
            {...control}
            inputMode="url"
            placeholder="https://docs.google.com/spreadsheets/d/…"
            value={values.spreadsheetId}
            onChange={(e) => onChange({ spreadsheetId: e.target.value })}
          />
        )}
      </AdminFormField>
      <AdminFormField id="settings-google-api-key" label="API key" hint={apiKeyHint(values)} error={errors['googleSheet.apiKey']}>
        {(control) => (
          <input
            {...control}
            type="password"
            autoComplete="new-password"
            spellCheck={false}
            disabled={values.removeApiKey}
            placeholder={values.apiKeyHint ? `…${values.apiKeyHint}` : 'AIza…'}
            value={values.apiKey}
            onChange={(e) => onChange({ apiKey: e.target.value })}
          />
        )}
      </AdminFormField>
      {values.apiKeyHint ? (
        <div className={styles.btnGroup}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnSecondary}`}
            onClick={() => onChange({ removeApiKey: !values.removeApiKey, apiKey: '' })}
          >
            {values.removeApiKey ? 'Giữ lại key' : 'Xoá key đã lưu'}
          </button>
        </div>
      ) : null}
      {GOOGLE_SHEET_RANGE_KEYS.map((key) => (
        <AdminFormField
          key={key}
          id={RANGE_FIELDS[key].id}
          label={RANGE_FIELDS[key].label}
          hint={`Để trống để dùng “${RANGE_FIELDS[key].fallback}”.`}
          error={errors[`googleSheet.${key}`]}
        >
          {(control) => (
            <input
              {...control}
              maxLength={MAX_GOOGLE_SHEET_RANGE_LENGTH}
              placeholder={RANGE_FIELDS[key].fallback}
              value={values[key]}
              onChange={(e) => onChange({ [key]: e.target.value })}
            />
          )}
        </AdminFormField>
      ))}
    </AdminPanel>
  );
}
