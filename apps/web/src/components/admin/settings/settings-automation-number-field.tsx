import { DEFAULT_SHEET_SYNC_SETTINGS } from '@under30ss/shared';
import { AdminFormField } from '../admin-form-field';
import type { FieldErrors } from '../validation-messages';
import {
  formatNumber,
  SHEET_SYNC_BLANK_HINT,
  SHEET_SYNC_NUMBER_FIELDS,
  sheetSyncNumberRange,
  type SheetSyncNumberKey,
} from './settings-automation-copy';
import type { SheetSyncValues } from './settings-automation-form-state';

export interface SettingsAutomationFieldsProps {
  values: SheetSyncValues;
  errors: FieldErrors;
  onChange: (patch: Partial<SheetSyncValues>) => void;
}

interface NumberFieldProps extends SettingsAutomationFieldsProps {
  name: SheetSyncNumberKey;
}

export function SettingsAutomationNumberField({ name, values, errors, onChange }: NumberFieldProps) {
  const { label, unit, hint } = SHEET_SYNC_NUMBER_FIELDS[name];
  const [min, max] = sheetSyncNumberRange(name);
  const fallback = DEFAULT_SHEET_SYNC_SETTINGS[name];
  const rangeHint = `${SHEET_SYNC_BLANK_HINT} (${formatNumber(fallback)} ${unit}). Cho phép từ ${formatNumber(min)} đến ${formatNumber(max)}.`;
  return (
    <AdminFormField
      id={`settings-sheet-sync-${name}`}
      label={`${label} (${unit})`}
      hint={hint ? `${hint} ${rangeHint}` : rangeHint}
      error={errors[`sheetSync.${name}`]}
    >
      {(control) => (
        <input
          {...control}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder={formatNumber(fallback)}
          value={values.numbers[name]}
          onChange={(e) => onChange({ numbers: { ...values.numbers, [name]: e.target.value } })}
        />
      )}
    </AdminFormField>
  );
}
