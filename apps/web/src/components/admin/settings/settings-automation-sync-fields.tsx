import { DEFAULT_SHEET_SYNC_SETTINGS, REMOVED_ROW_ACTIONS, type RemovedRowAction, type SyncStatusValueDto } from '@under30ss/shared';
import { AdminFormField } from '../admin-form-field';
import formStyles from '../admin-form.module.css';
import { AdminPanel } from '../admin-panel';
import { REMOVED_ROW_ACTION_LABELS } from './settings-automation-copy';
import { SettingsAutomationNumberField, type SettingsAutomationFieldsProps } from './settings-automation-number-field';
import { SettingsAutomationStatusWordsField } from './settings-automation-status-words-field';
import { SettingsCheckboxField } from './settings-checkbox-field';

interface SettingsAutomationSyncFieldsProps extends SettingsAutomationFieldsProps {
  sheetStatusValues: readonly SyncStatusValueDto[];
}

export function SettingsAutomationSyncFields({ sheetStatusValues, ...props }: SettingsAutomationSyncFieldsProps) {
  const { values, errors, onChange } = props;
  return (
    <AdminPanel id="settings-sheet-sync" title="Đồng bộ tự động">
      <div className={formStyles.field}>
        <SettingsCheckboxField
          id="settings-sheet-sync-enabled"
          label="Tự động đồng bộ từ Sheet"
          hint="Bật để hệ thống tự đọc Sheet theo chu kỳ bên dưới và cập nhật sản phẩm, outfit, bộ sưu tập. Tắt thì không chạy lượt tự động nào nữa."
          checked={values.autoSyncEnabled}
          onChange={(autoSyncEnabled) => onChange({ autoSyncEnabled })}
        />
      </div>
      <SettingsAutomationNumberField name="syncIntervalMinutes" {...props} />
      <SettingsAutomationStatusWordsField
        rows={values.publishStatusWords}
        sheetValues={sheetStatusValues}
        errors={errors}
        onChange={(publishStatusWords) => onChange({ publishStatusWords })}
      />
      <AdminFormField
        id="settings-sheet-sync-removed-row-action"
        label="Khi một dòng bị xoá khỏi Sheet"
        hint={`Áp dụng cho outfit và bộ sưu tập đã tạo từ Sheet. Mặc định: ${REMOVED_ROW_ACTION_LABELS[DEFAULT_SHEET_SYNC_SETTINGS.removedRowAction]}.`}
        error={errors['sheetSync.removedRowAction']}
      >
        {(control) => (
          <select
            {...control}
            value={values.removedRowAction}
            onChange={(e) => onChange({ removedRowAction: e.target.value as RemovedRowAction })}
          >
            {REMOVED_ROW_ACTIONS.map((action) => (
              <option key={action} value={action}>
                {REMOVED_ROW_ACTION_LABELS[action]}
              </option>
            ))}
          </select>
        )}
      </AdminFormField>
      <SettingsAutomationNumberField name="maxUnpublishPerRun" {...props} />
      <SettingsAutomationNumberField name="maxImageFetchesPerRun" {...props} />
      <SettingsAutomationNumberField name="imageRetryHours" {...props} />
    </AdminPanel>
  );
}
