'use client';

import { normalizeProductCode } from '@under30ss/shared';
import type { EditorItem, ItemPatch } from '@/hooks/admin/editor-item';
import { useItemProductActions } from '@/hooks/admin/use-item-product-actions';
import styles from './admin.module.css';
import { AdminFormField } from './admin-form-field';
import { FormError } from './field-error';
import { StatusMessage } from './save-status-text';
import { SettingsCheckboxField } from './settings/settings-checkbox-field';
import type { FieldErrors } from './validation-messages';

interface ItemProductFieldsProps {
  item: EditorItem;
  errors: FieldErrors;
  onChange: (patch: ItemPatch) => void;
}

/** Operations data of one item: catalogue code, variant, price, flags and the English prompt hint. */
export function ItemProductFields({ item, errors, onChange }: ItemProductFieldsProps) {
  const actions = useItemProductActions(item, onChange);

  return (
    <>
      <AdminFormField
        id="item-product-code"
        label="Mã SP"
        hint="Ví dụ: P23. Dùng để điền nhanh link, giá từ danh mục sản phẩm"
        error={errors.productCode ?? actions.codeError}
      >
        {(control) => (
          <input
            {...control}
            value={item.productCode}
            maxLength={32}
            onChange={(e) => onChange({ productCode: normalizeProductCode(e.target.value) })}
          />
        )}
      </AdminFormField>
      <div>
        <div className={styles.btnGroup}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnSecondary}`}
            disabled={actions.filling}
            onClick={() => void actions.fillFromCatalogue()}
          >
            {actions.filling ? 'Đang điền…' : 'Điền từ danh mục'}
          </button>
          {actions.hasShopImage ? (
            <button
              type="button"
              className={`${styles.btn} ${styles.btnSecondary}`}
              disabled={actions.importing}
              onClick={() => void actions.useShopImage()}
            >
              {actions.importing ? 'Đang tải ảnh…' : 'Dùng ảnh shop'}
            </button>
          ) : null}
        </div>
        <FormError message={actions.error} />
        <StatusMessage>{actions.message}</StatusMessage>
      </div>
      <AdminFormField id="item-variant" label="Biến thể" hint="Màu, size… khách cần chọn trên trang bán" error={errors.variant}>
        {(control) => (
          <input {...control} value={item.variant} maxLength={80} onChange={(e) => onChange({ variant: e.target.value })} />
        )}
      </AdminFormField>
      <AdminFormField id="item-price" label="Giá (đồng)" hint="Số nguyên, để trống nếu chưa có giá" error={errors.price}>
        {(control) => (
          <input
            {...control}
            inputMode="numeric"
            value={item.price}
            onChange={(e) => onChange({ price: e.target.value })}
          />
        )}
      </AdminFormField>
      <SettingsCheckboxField
        id="item-flash-sale"
        label="Giá flash sale"
        checked={item.isFlashSale}
        onChange={(isFlashSale) => onChange({ isFlashSale })}
      />
      <SettingsCheckboxField
        id="item-hidden"
        label="Ẩn khỏi lookbook (giữ trong mapping)"
        hint="Món ẩn không hiện trên trang khách và không cần đặt điểm khi đăng"
        checked={item.hidden}
        onChange={(hidden) => onChange({ hidden })}
      />
      <AdminFormField
        id="item-prompt-hint"
        label="Mô tả cho prompt (tiếng Anh)"
        hint="Ví dụ: light cream blazer, worn open"
        error={errors.promptHint}
      >
        {(control) => (
          <input
            {...control}
            value={item.promptHint}
            maxLength={200}
            onChange={(e) => onChange({ promptHint: e.target.value })}
          />
        )}
      </AdminFormField>
    </>
  );
}
