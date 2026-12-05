import { AdminPanel } from '../admin-panel';
import { SettingsAutomationNumberField, type SettingsAutomationFieldsProps } from './settings-automation-number-field';
import { SettingsAutomationWordList } from './settings-automation-word-list';

export function SettingsAutomationThresholdFields(props: SettingsAutomationFieldsProps) {
  const { values, errors, onChange } = props;
  return (
    <AdminPanel id="settings-sheet-thresholds" title="Ngưỡng cảnh báo">
      <SettingsAutomationNumberField name="lowStockThreshold" {...props} />
      <SettingsAutomationNumberField name="virtualStockThreshold" {...props} />
      <SettingsAutomationWordList
        name="virtualStockKeywords"
        rows={values.virtualStockKeywords}
        errors={errors}
        required={false}
        onChange={(virtualStockKeywords) => onChange({ virtualStockKeywords })}
      />
      <SettingsAutomationNumberField name="priceChangeAlertPercent" {...props} />
    </AdminPanel>
  );
}

export function SettingsAutomationRetentionFields(props: SettingsAutomationFieldsProps) {
  return (
    <AdminPanel id="settings-sheet-retention" title="Lưu trữ">
      <SettingsAutomationNumberField name="snapshotRetentionDays" {...props} />
      <SettingsAutomationNumberField name="resolvedAlertRetentionDays" {...props} />
      <SettingsAutomationNumberField name="syncRunRetentionDays" {...props} />
    </AdminPanel>
  );
}
