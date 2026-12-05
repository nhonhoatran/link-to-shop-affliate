import { memo } from 'react';
import type { FieldErrors } from '../validation-messages';
import { SettingsAiFeatureFields } from './settings-ai-feature-fields';
import type { AiValues } from './settings-ai-form-state';
import { SettingsAiLimitFields } from './settings-ai-limit-fields';
import { SettingsAiProviderFields } from './settings-ai-provider-fields';

interface SettingsAiTabProps {
  values: AiValues;
  errors: FieldErrors;
  /** Must not close over the current values: a re-render is skipped while values and errors are unchanged. */
  onChange: (patch: Partial<AiValues>) => void;
}

const sameErrors = (a: FieldErrors, b: FieldErrors): boolean => {
  const keys = Object.keys(a).filter((key) => key.startsWith('ai.'));
  const other = Object.keys(b).filter((key) => key.startsWith('ai.'));
  return keys.length === other.length && keys.every((key) => a[key] === b[key]);
};

// The tab holds long prompt textareas and stays mounted, so typing in another tab should not re-render it.
export const SettingsAiTab = memo(
  function SettingsAiTab({ values, errors, onChange }: SettingsAiTabProps) {
    return (
      <>
        <SettingsAiProviderFields values={values} errors={errors} onChange={onChange} />
        <SettingsAiFeatureFields values={values} errors={errors} onChange={onChange} />
        <SettingsAiLimitFields values={values} errors={errors} onChange={onChange} />
      </>
    );
  },
  (prev, next) => prev.values === next.values && sameErrors(prev.errors, next.errors),
);
