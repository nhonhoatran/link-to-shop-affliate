import { DEFAULT_PRODUCT_IMAGE_SETTINGS } from '@under30ss/shared';
import { AdminFormField } from '../admin-form-field';
import { AdminPanel } from '../admin-panel';
import type { FieldErrors } from '../validation-messages';
import type { ProductImageValues } from './settings-form-state';

interface SettingsProductImageFieldsProps {
  values: ProductImageValues;
  errors: FieldErrors;
  onChange: (patch: Partial<ProductImageValues>) => void;
}

const HOSTS_ERROR = 'Ghi từ 1 đến 20 tên miền, mỗi dòng một tên. Ví dụ media.routine.vn hoặc *.ibyteimg.com';

export function SettingsProductImageFields({ values, errors, onChange }: SettingsProductImageFieldsProps) {
  const hostsError = Object.keys(errors).some((key) => key.startsWith('productImages.allowedHosts')) ? HOSTS_ERROR : undefined;
  return (
    <AdminPanel id="settings-product-images" title="Cách lấy ảnh sản phẩm">
      <AdminFormField
        id="settings-product-image-column"
        label="Tên cột chứa ảnh"
        hint={`Tên cột trong tab sản phẩm của Sheet. Để trống để dùng “${DEFAULT_PRODUCT_IMAGE_SETTINGS.columnName}”.`}
        error={errors['productImages.columnName']}
      >
        {(control) => <input {...control} value={values.columnName} onChange={(event) => onChange({ columnName: event.target.value })} />}
      </AdminFormField>
      <AdminFormField
        id="settings-product-image-hosts"
        label="Nguồn ảnh được phép"
        hint="Mỗi dòng một tên miền. Dấu *. ở đầu là nhận mọi tên miền con. Ảnh từ nguồn khác sẽ bị báo lỗi."
        error={hostsError}
      >
        {(control) => <textarea {...control} rows={3} spellCheck={false} value={values.allowedHosts} onChange={(event) => onChange({ allowedHosts: event.target.value })} />}
      </AdminFormField>
      <AdminFormField
        id="settings-product-image-quality"
        label="Chất lượng JPG"
        hint={`Từ 50 đến 100, chỉ áp dụng khi ảnh gốc chưa phải JPG. Để trống để dùng ${DEFAULT_PRODUCT_IMAGE_SETTINGS.jpegQuality}.`}
        error={errors['productImages.jpegQuality']}
      >
        {(control) => <input {...control} inputMode="numeric" value={values.jpegQuality} onChange={(event) => onChange({ jpegQuality: event.target.value })} />}
      </AdminFormField>
      <AdminFormField
        id="settings-product-image-concurrency"
        label="Số ảnh xử lý cùng lúc"
        hint={`Từ 1 đến 10. Để trống để dùng ${DEFAULT_PRODUCT_IMAGE_SETTINGS.concurrency}.`}
        error={errors['productImages.concurrency']}
      >
        {(control) => <input {...control} inputMode="numeric" value={values.concurrency} onChange={(event) => onChange({ concurrency: event.target.value })} />}
      </AdminFormField>
    </AdminPanel>
  );
}
