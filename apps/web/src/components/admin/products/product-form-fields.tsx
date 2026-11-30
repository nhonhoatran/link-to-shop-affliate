import { normalizeProductCode, type CommissionUnit } from '@under30ss/shared';
import adminListStyles from '../admin-list.module.css';
import { AdminFormField } from '../admin-form-field';
import { SettingsCheckboxField } from '../settings/settings-checkbox-field';
import { CODE_HINT, CODE_LOCKED_HINT, COMMISSION_UNIT_OPTIONS, FLASH_SALE_FLAG_LABEL, OPEN_IMAGE_LABEL } from './product-copy';
import type { ProductFormValues } from './product-form-state';
import styles from './products.module.css';

interface ProductFormFieldsProps {
  /** Edit page: the code is fixed, because outfit items keep the code they were filled with. */
  codeLocked?: boolean;
  values: ProductFormValues;
  errors: Record<string, string>;
  onChange: (change: Partial<ProductFormValues>) => void;
}

const isHttps = (value: string): boolean => {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
};

/** The controls of the product form; state and saving live in ProductForm. */
export function ProductFormFields({ values, errors, onChange, codeLocked = false }: ProductFormFieldsProps) {
  const imageUrl = values.imageUrl.trim();
  return (
    <>
      <AdminFormField id="product-code" label="Mã SP" hint={codeLocked ? CODE_LOCKED_HINT : CODE_HINT} error={errors.code}>
        {(control) => (
          <input
            {...control}
            value={values.code}
            maxLength={32}
            readOnly={codeLocked}
            onChange={(event) => onChange({ code: normalizeProductCode(event.target.value) })}
          />
        )}
      </AdminFormField>
      <AdminFormField id="product-name" label="Tên sản phẩm" error={errors.name}>
        {(control) => (
          <input {...control} value={values.name} maxLength={120} onChange={(event) => onChange({ name: event.target.value })} />
        )}
      </AdminFormField>
      <AdminFormField
        id="product-affiliate-url"
        label="Link affiliate"
        hint="Mỗi link chỉ dùng cho một mã"
        error={errors.affiliateUrl}
      >
        {(control) => (
          <input
            {...control}
            type="url"
            inputMode="url"
            value={values.affiliateUrl}
            maxLength={2048}
            onChange={(event) => onChange({ affiliateUrl: event.target.value })}
          />
        )}
      </AdminFormField>
      <AdminFormField id="product-image-url" label="Link ảnh shop" hint="Không bắt buộc" error={errors.imageUrl}>
        {(control) => (
          <input
            {...control}
            type="url"
            inputMode="url"
            value={values.imageUrl}
            maxLength={2048}
            onChange={(event) => onChange({ imageUrl: event.target.value })}
          />
        )}
      </AdminFormField>
      {imageUrl && isHttps(imageUrl) ? (
        <div className={styles.imagePreview}>
          <div className={adminListStyles.thumb}>
          {/* Plain img: the shop host is arbitrary, so it cannot be listed for next/image. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imageUrl} alt="Ảnh shop của sản phẩm" loading="lazy" referrerPolicy="no-referrer" />
          </div>
          <a href={imageUrl} target="_blank" rel="noopener noreferrer" className={adminListStyles.titleLink}>
            {OPEN_IMAGE_LABEL}
          </a>
        </div>
      ) : null}
      <div className={styles.fieldRow}>
        <AdminFormField id="product-price" label="Giá (đồng)" error={errors.price}>
          {(control) => (
            <input {...control} inputMode="numeric" value={values.price} onChange={(event) => onChange({ price: event.target.value })} />
          )}
        </AdminFormField>
        <AdminFormField id="product-stock" label="Tồn kho" error={errors.stock}>
          {(control) => (
            <input {...control} inputMode="numeric" value={values.stock} onChange={(event) => onChange({ stock: event.target.value })} />
          )}
        </AdminFormField>
        <AdminFormField id="product-sold-count" label="Đã bán" error={errors.soldCount}>
          {(control) => (
            <input
              {...control}
              inputMode="numeric"
              value={values.soldCount}
              onChange={(event) => onChange({ soldCount: event.target.value })}
            />
          )}
        </AdminFormField>
      </div>
      <SettingsCheckboxField
        id="product-flash-sale"
        label={FLASH_SALE_FLAG_LABEL}
        hint="Món cùng mã trong outfit sẽ nhận nhãn flash sale khi lưu"
        checked={values.isFlashSale}
        onChange={(isFlashSale) => onChange({ isFlashSale })}
      />
      <AdminFormField id="product-variants" label="Biến thể" hint="Như ghi trong Sheet, ví dụ: Đen, Kem / S–XL" error={errors.variants}>
        {(control) => (
          <input {...control} value={values.variants} maxLength={300} onChange={(event) => onChange({ variants: event.target.value })} />
        )}
      </AdminFormField>
      <div className={styles.fieldRow}>
        <AdminFormField id="product-commission-value" label="Hoa hồng" error={errors.commissionValue}>
          {(control) => (
            <input
              {...control}
              inputMode="decimal"
              value={values.commissionValue}
              onChange={(event) => onChange({ commissionValue: event.target.value })}
            />
          )}
        </AdminFormField>
        <AdminFormField id="product-commission-unit" label="Đơn vị hoa hồng" error={errors.commissionUnit}>
          {(control) => (
            <select
              {...control}
              value={values.commissionUnit}
              onChange={(event) => onChange({ commissionUnit: event.target.value as '' | CommissionUnit })}
            >
              {COMMISSION_UNIT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          )}
        </AdminFormField>
      </div>
      <AdminFormField id="product-note" label="Ghi chú" error={errors.note}>
        {(control) => (
          <textarea {...control} rows={3} value={values.note} maxLength={500} onChange={(event) => onChange({ note: event.target.value })} />
        )}
      </AdminFormField>
    </>
  );
}
