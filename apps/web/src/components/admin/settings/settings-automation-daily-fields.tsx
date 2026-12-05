import { AdminPanel } from '../admin-panel';
import { SettingsAutomationNumberField, type SettingsAutomationFieldsProps } from './settings-automation-number-field';
import { SettingsCheckboxField } from './settings-checkbox-field';

export function SettingsAutomationDailyFields(props: SettingsAutomationFieldsProps) {
  const { values, onChange } = props;
  return (
    <AdminPanel id="settings-sheet-daily" title="Báo cáo hằng ngày">
      <SettingsAutomationNumberField name="dailyReportHour" {...props} />
      <SettingsCheckboxField
        id="settings-sheet-sync-health-check"
        label="Kiểm link và ảnh"
        hint="Mỗi ngày kiểm link sản phẩm và ảnh để báo link chết, ảnh hỏng."
        checked={values.healthCheckEnabled}
        onChange={(healthCheckEnabled) => onChange({ healthCheckEnabled })}
      />
      <SettingsAutomationNumberField name="healthCheckDelayMs" {...props} />
      <SettingsAutomationNumberField name="deadAfterFailedDays" {...props} />
    </AdminPanel>
  );
}
