import { DEFAULT_AI_BASE_URL, DEFAULT_AI_SETTINGS } from '@under30ss/shared';
import styles from '../admin.module.css';
import { AdminFormField } from '../admin-form-field';
import { AdminPanel } from '../admin-panel';
import { SettingsAiConnectionTest } from './settings-ai-connection-test';
import type { FieldErrors } from '../validation-messages';
import type { AiValues } from './settings-ai-form-state';

interface SettingsAiProviderFieldsProps {
  values: AiValues;
  errors: FieldErrors;
  onChange: (patch: Partial<AiValues>) => void;
}

const apiKeyHint = ({ apiKeyHint, removeApiKey }: AiValues): string => {
  if (removeApiKey) return 'Key đang dùng sẽ bị xoá khi bấm Lưu, các tính năng AI sẽ dừng.';
  if (apiKeyHint) return `Đang dùng key kết thúc bằng …${apiKeyHint}. Để trống để giữ nguyên, nhập key mới để thay.`;
  return 'Chưa có key. Các tính năng AI chỉ chạy sau khi nhập key.';
};

export function SettingsAiProviderFields({ values, errors, onChange }: SettingsAiProviderFieldsProps) {
  return (
    <AdminPanel id="settings-ai-provider" title="Kết nối">
      <AdminFormField
        id="settings-ai-base-url"
        label="Link máy chủ AI"
        hint={`Chỉ nhận link https://. Để trống để dùng ${DEFAULT_AI_BASE_URL}.`}
        error={errors['ai.provider.baseUrl']}
      >
        {(control) => (
          <input
            {...control}
            inputMode="url"
            placeholder={DEFAULT_AI_BASE_URL}
            value={values.baseUrl}
            onChange={(e) => onChange({ baseUrl: e.target.value })}
          />
        )}
      </AdminFormField>
      <AdminFormField
        id="settings-ai-model"
        label="Model"
        hint={`Để trống để dùng “${DEFAULT_AI_SETTINGS.provider.model}”.`}
        error={errors['ai.provider.model']}
      >
        {(control) => (
          <input
            {...control}
            spellCheck={false}
            placeholder={DEFAULT_AI_SETTINGS.provider.model}
            value={values.model}
            onChange={(e) => onChange({ model: e.target.value })}
          />
        )}
      </AdminFormField>
      <AdminFormField id="settings-ai-api-key" label="API key máy chủ AI" hint={apiKeyHint(values)} error={errors['ai.provider.apiKey']}>
        {(control) => (
          <input
            {...control}
            type="password"
            autoComplete="new-password"
            spellCheck={false}
            disabled={values.removeApiKey}
            placeholder={values.apiKeyHint ? `…${values.apiKeyHint}` : 'Nhập API key'}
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
      <SettingsAiConnectionTest />
    </AdminPanel>
  );
}
