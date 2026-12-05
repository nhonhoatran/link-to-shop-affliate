import { AI_PROMPT_FEATURES, type AiPromptFeature } from '@under30ss/shared';
import styles from '../admin.module.css';
import { AdminFormField } from '../admin-form-field';
import { AdminPanel } from '../admin-panel';
import type { FieldErrors } from '../validation-messages';
import { AI_FEATURE_TITLES } from './settings-ai-copy';
import { defaultAiPrompt, isDefaultAiPrompt, type AiFeatureValues, type AiValues } from './settings-ai-form-state';
import { SettingsCheckboxField } from './settings-checkbox-field';

interface SettingsAiFeatureFieldsProps {
  values: AiValues;
  errors: FieldErrors;
  onChange: (patch: Partial<AiValues>) => void;
}

interface FeaturePanelProps extends SettingsAiFeatureFieldsProps {
  feature: AiPromptFeature;
}

function SettingsAiFeaturePanel({ feature, values, errors, onChange }: FeaturePanelProps) {
  const title = AI_FEATURE_TITLES[feature];
  const current = values.features[feature];
  const patch = (change: Partial<AiFeatureValues>) => onChange({ features: { ...values.features, [feature]: { ...current, ...change } } });
  const isDefault = current.prompt.trim() === '' || isDefaultAiPrompt(feature, current.prompt);
  return (
    <AdminPanel id={`settings-ai-${feature}`} title={title}>
      <SettingsCheckboxField
        id={`settings-ai-${feature}-enabled`}
        label={`Bật “${title}”`}
        hint="Tắt để ẩn tính năng này khỏi admin."
        checked={current.enabled}
        onChange={(enabled) => patch({ enabled })}
      />
      {feature === 'imagePrompts' ? (
        <SettingsCheckboxField
          id="settings-ai-include-item-images"
          label="Gửi kèm ảnh món"
          hint="Gửi ảnh từng món của outfit cho AI để viết prompt sát món thật."
          checked={values.includeItemImages}
          onChange={(includeItemImages) => onChange({ includeItemImages })}
        />
      ) : null}
      <AdminFormField
        id={`settings-ai-${feature}-prompt`}
        label={`Prompt (${title})`}
        hint="Sửa prompt để đổi cách AI làm việc. Để trống hoặc bấm Khôi phục mặc định để dùng prompt chuẩn."
        error={errors[`ai.features.${feature}.prompt`]}
      >
        {(control) => (
          <textarea {...control} rows={10} spellCheck={false} value={current.prompt} onChange={(e) => patch({ prompt: e.target.value })} />
        )}
      </AdminFormField>
      <p className={styles.hint}>{isDefault ? 'Đang dùng prompt mặc định.' : 'Đang dùng prompt tự viết.'}</p>
      <div className={styles.btnGroup}>
        <button
          type="button"
          className={`${styles.btn} ${styles.btnSecondary}`}
          aria-label={`Khôi phục mặc định, ${title}`}
          disabled={isDefault && current.prompt.trim() !== ''}
          onClick={() => patch({ prompt: defaultAiPrompt(feature) })}
        >
          Khôi phục mặc định
        </button>
      </div>
    </AdminPanel>
  );
}

export function SettingsAiFeatureFields(props: SettingsAiFeatureFieldsProps) {
  return (
    <>
      {AI_PROMPT_FEATURES.map((feature) => (
        <SettingsAiFeaturePanel key={feature} feature={feature} {...props} />
      ))}
    </>
  );
}
