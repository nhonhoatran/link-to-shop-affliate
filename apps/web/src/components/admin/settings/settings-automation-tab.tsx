import { memo } from 'react';
import type { SyncStatusValueDto } from '@under30ss/shared';
import type { FieldErrors } from '../validation-messages';
import { SettingsAutomationDailyFields } from './settings-automation-daily-fields';
import type { SheetSyncValues } from './settings-automation-form-state';
import { SettingsAutomationSyncFields } from './settings-automation-sync-fields';
import { SettingsAutomationRetentionFields, SettingsAutomationThresholdFields } from './settings-automation-threshold-fields';

interface SettingsAutomationTabProps {
  values: SheetSyncValues;
  errors: FieldErrors;
  sheetStatusValues: readonly SyncStatusValueDto[];
  /** Must not close over the current values: a re-render is skipped while values and errors are unchanged. */
  onChange: (patch: Partial<SheetSyncValues>) => void;
}

const sameErrors = (a: FieldErrors, b: FieldErrors): boolean => {
  const keys = Object.keys(a).filter((key) => key.startsWith('sheetSync.'));
  const other = Object.keys(b).filter((key) => key.startsWith('sheetSync.'));
  return keys.length === other.length && keys.every((key) => a[key] === b[key]);
};

// Groups run top to bottom by how often they are changed.
export const SettingsAutomationTab = memo(
  function SettingsAutomationTab({ values, errors, sheetStatusValues, onChange }: SettingsAutomationTabProps) {
    const props = { values, errors, onChange };
    return (
      <>
        <SettingsAutomationSyncFields {...props} sheetStatusValues={sheetStatusValues} />
        <SettingsAutomationDailyFields {...props} />
        <SettingsAutomationThresholdFields {...props} />
        <SettingsAutomationRetentionFields {...props} />
      </>
    );
  },
  (prev, next) =>
    prev.values === next.values && prev.sheetStatusValues === next.sheetStatusValues && sameErrors(prev.errors, next.errors),
);
