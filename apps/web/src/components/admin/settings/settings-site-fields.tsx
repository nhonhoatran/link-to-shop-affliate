import styles from '../admin.module.css';
import { AdminFormField } from '../admin-form-field';
import { AdminPanel } from '../admin-panel';
import { MediaDropzone } from '../media-dropzone';
import { MediaThumb } from '../media-thumb';
import type { FieldErrors } from '../validation-messages';
import type { SettingsFormState } from './settings-form-state';

type SiteValues = Pick<SettingsFormState, 'siteName' | 'ga4MeasurementId' | 'seoTitle' | 'seoDescription' | 'uploadMaxMb' | 'ogImage'>;

interface SettingsSiteFieldsProps {
  values: SiteValues;
  errors: FieldErrors;
  onChange: (patch: Partial<SiteValues>) => void;
}

export function SettingsSiteFields({ values, errors, onChange }: SettingsSiteFieldsProps) {
  return (
    <AdminPanel id="settings-site" title="Thông tin site">
      <AdminFormField id="settings-site-name" label="Tên site" error={errors.siteName}>
        {(control) => <input {...control} value={values.siteName} maxLength={80} onChange={(e) => onChange({ siteName: e.target.value })} />}
      </AdminFormField>
      <AdminFormField
        id="settings-ga4"
        label="Mã đo lường Google Analytics 4"
        hint="Dán mã G-XXXXXXXXXX để đo lượt truy cập trang công khai. Để trống để tắt."
        error={errors.ga4MeasurementId}
      >
        {(control) => (
          <input
            {...control}
            autoComplete="off"
            value={values.ga4MeasurementId}
            onChange={(e) => onChange({ ga4MeasurementId: e.target.value })}
          />
        )}
      </AdminFormField>
      <AdminFormField id="settings-seo-title" label="Tiêu đề SEO mặc định" error={errors.seoTitle}>
        {(control) => <input {...control} value={values.seoTitle} maxLength={120} onChange={(e) => onChange({ seoTitle: e.target.value })} />}
      </AdminFormField>
      <AdminFormField id="settings-seo-description" label="Mô tả SEO mặc định" error={errors.seoDescription}>
        {(control) => (
          <textarea
            {...control}
            rows={3}
            value={values.seoDescription}
            maxLength={300}
            onChange={(e) => onChange({ seoDescription: e.target.value })}
          />
        )}
      </AdminFormField>
      <AdminFormField
        id="settings-upload-max"
        label="Giới hạn dung lượng ảnh tải lên (MB)"
        hint="Để trống để dùng giá trị mặc định của hệ thống"
        error={errors.uploadMaxMb}
      >
        {(control) => (
          <input
            {...control}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={values.uploadMaxMb}
            onChange={(e) => onChange({ uploadMaxMb: e.target.value })}
          />
        )}
      </AdminFormField>
      <MediaDropzone
        id="settings-og-image"
        kind="model"
        label="Ảnh chia sẻ (Facebook, Zalo)"
        error={errors.ogImage}
        onUploaded={(media) => onChange({ ogImage: media })}
      />
      {values.ogImage ? (
        <>
          <MediaThumb image={values.ogImage} alt="Ảnh chia sẻ hiện tại" />
          <div className={styles.btnGroup}>
            <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={() => onChange({ ogImage: undefined })}>
              Bỏ ảnh chia sẻ
            </button>
          </div>
        </>
      ) : null}
    </AdminPanel>
  );
}
