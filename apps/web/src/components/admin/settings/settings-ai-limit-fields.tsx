import { AI_LIMIT_RANGES, DEFAULT_AI_LIMITS } from '@under30ss/shared';
import { AdminFormField } from '../admin-form-field';
import { AdminPanel } from '../admin-panel';
import type { FieldErrors } from '../validation-messages';
import { AI_DEFAULT_HINT, AI_LIMIT_FIELDS } from './settings-ai-copy';
import { formatNumber } from './settings-automation-copy';
import { AI_LIMIT_KEYS, type AiValues } from './settings-ai-form-state';

interface SettingsAiLimitFieldsProps {
  values: AiValues;
  errors: FieldErrors;
  onChange: (patch: Partial<AiValues>) => void;
}

export function SettingsAiLimitFields({ values, errors, onChange }: SettingsAiLimitFieldsProps) {
  return (
    <AdminPanel id="settings-ai-limits" title="Giới hạn">
      {AI_LIMIT_KEYS.map((key) => {
        const { label, unit } = AI_LIMIT_FIELDS[key];
        const [min, max] = AI_LIMIT_RANGES[key];
        return (
          <AdminFormField
            key={key}
            id={`settings-ai-limit-${key}`}
            label={`${label} (${unit})`}
            hint={`${AI_DEFAULT_HINT} (${formatNumber(DEFAULT_AI_LIMITS[key])} ${unit}). Cho phép từ ${formatNumber(min)} đến ${formatNumber(max)}.`}
            error={errors[`ai.limits.${key}`]}
          >
            {(control) => (
              <input
                {...control}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder={formatNumber(DEFAULT_AI_LIMITS[key])}
                value={values.limits[key]}
                onChange={(e) => onChange({ limits: { ...values.limits, [key]: e.target.value } })}
              />
            )}
          </AdminFormField>
        );
      })}
    </AdminPanel>
  );
}
