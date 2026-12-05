import formStyles from '../admin-form.module.css';
import { AdminPanel } from '../admin-panel';
import { SettingsAutomationNumberField, type SettingsAutomationFieldsProps } from './settings-automation-number-field';
import { SettingsCheckboxField } from './settings-checkbox-field';

export function SettingsAutomationDailyFields(props: SettingsAutomationFieldsProps) {
  const { values, onChange } = props;
  return (
    <AdminPanel id="settings-sheet-daily" title="Báo cáo hằng ngày">
      <div className={formStyles.field}>
        <SettingsCheckboxField
          id="settings-sheet-daily-enabled"
          label="Bật báo cáo & cảnh báo hằng ngày"
          hint="Bật để mỗi ngày, sau giờ bên dưới, hệ thống tự chụp số liệu sản phẩm, lập báo cáo và báo giá đổi, sắp hết hàng, link chết. Chạy được cả khi đồng bộ tự động đang tắt."
          checked={values.dailyReportEnabled}
          onChange={(dailyReportEnabled) => onChange({ dailyReportEnabled })}
        />
      </div>
      <SettingsAutomationNumberField name="dailyReportHour" {...props} />
      <div className={formStyles.field}>
        <SettingsCheckboxField
          id="settings-sheet-sync-health-check"
          label="Kiểm link và ảnh"
          hint="Mỗi ngày kiểm link sản phẩm và ảnh để báo link chết, ảnh hỏng."
          checked={values.healthCheckEnabled}
          onChange={(healthCheckEnabled) => onChange({ healthCheckEnabled })}
        />
      </div>
      <SettingsAutomationNumberField name="healthCheckDelayMs" {...props} />
      <SettingsAutomationNumberField name="deadAfterFailedDays" {...props} />
    </AdminPanel>
  );
}
