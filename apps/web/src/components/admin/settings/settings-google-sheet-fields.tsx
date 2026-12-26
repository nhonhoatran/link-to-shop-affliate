import {
  DEFAULT_GOOGLE_SHEET_COLLECTION_OUTFIT_RANGE,
  DEFAULT_GOOGLE_SHEET_COLLECTION_RANGE,
  DEFAULT_GOOGLE_SHEET_OUTFIT_RANGE,
  DEFAULT_POSTER_SUBFOLDER_NAME,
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
  outfitRange: { id: 'settings-google-outfit-range', label: 'Tên tab outfit', fallback: DEFAULT_GOOGLE_SHEET_OUTFIT_RANGE },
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
        Đồng bộ tự động lấy outfit từ cột “Bản HTML” và ghép bộ sưu tập theo mã outfit. Chia sẻ Sheet và file HTML trên Drive với quyền Người xem cho bất kỳ ai có đường liên kết.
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
      <AdminFormField
        id="settings-google-poster-folder"
        label="Thư mục Drive ảnh đại diện"
        hint="Dán link thư mục chứa các thư mục outfit (#15, #16…). Ảnh trong đó làm ảnh đại diện bộ sưu tập và hiện ngay khi khách mở outfit. Để trống để tắt."
        error={errors['googleSheet.posterFolderId']}
      >
        {(control) => (
          <input
            {...control}
            inputMode="url"
            placeholder="https://drive.google.com/drive/folders/…"
            value={values.posterFolderId}
            onChange={(e) => onChange({ posterFolderId: e.target.value })}
          />
        )}
      </AdminFormField>
      <AdminFormField
        id="settings-google-poster-subfolder"
        label="Tên thư mục con chứa ảnh"
        hint={`Lấy ảnh trong thư mục con có tên chứa chữ này. Để trống để dùng “${DEFAULT_POSTER_SUBFOLDER_NAME}”.`}
        error={errors['googleSheet.posterSubfolderName']}
      >
        {(control) => (
          <input
            {...control}
            maxLength={MAX_GOOGLE_SHEET_RANGE_LENGTH}
            placeholder={DEFAULT_POSTER_SUBFOLDER_NAME}
            value={values.posterSubfolderName}
            onChange={(e) => onChange({ posterSubfolderName: e.target.value })}
          />
        )}
      </AdminFormField>
    </AdminPanel>
  );
}
