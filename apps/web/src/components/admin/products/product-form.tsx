'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { PRODUCT_API_PATHS, productApiUrl, productInputSchema, type ProductDto, type ProductWriteResponse } from '@under30ss/shared';
import { useFormSubmit } from '@/hooks/admin/use-form-submit';
import type { SaveStatus } from '@/hooks/admin/use-outfit-actions';
import { useSaveShortcut } from '@/hooks/admin/use-save-shortcut';
import { useUnsavedChangesGuard } from '@/hooks/admin/use-unsaved-changes-guard';
import { ADMIN_PATHS } from '@/lib/admin-paths';
import { apiFetch } from '@/lib/api-client-browser';
import styles from '../admin.module.css';
import formStyles from '../admin-form.module.css';
import { ConfirmDialog } from '../confirm-dialog';
import { FormError } from '../field-error';
import { SaveStatusText } from '../save-status-text';
import { useAdminToast } from '../shell/use-admin-toast';
import { productCreatedMessage, productSavedMessage } from './product-copy';
import { ProductFormFields } from './product-form-fields';
import {
  emptyProductValues,
  fromProduct,
  snapshotOfProduct,
  toProductInput,
  type ProductFormValues,
} from './product-form-state';

export function ProductForm({ initial }: { initial?: ProductDto }) {
  const router = useRouter();
  const toast = useAdminToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState<ProductFormValues>(() => (initial ? fromProduct(initial) : emptyProductValues));
  const [saved, setSaved] = useState(() => snapshotOfProduct(values));
  const [everSaved, setEverSaved] = useState(false);
  const { pending, formError, fieldErrors, handle } = useFormSubmit();

  const dirty = snapshotOfProduct(values) !== saved;
  const guard = useUnsavedChangesGuard(dirty, (href) => router.push(href));
  useSaveShortcut(() => {
    if (!pending) formRef.current?.requestSubmit();
  });

  useEffect(() => {
    if (Object.keys(fieldErrors).length > 0) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [fieldErrors]);

  const onSubmit = handle(productInputSchema, () => toProductInput(values), async (data) => {
    if (initial) {
      const result = await apiFetch<ProductWriteResponse>(productApiUrl.byId(initial.id), { method: 'PUT', json: data });
      setSaved(snapshotOfProduct(values));
      setEverSaved(true);
      toast.success(productSavedMessage(result.propagatedOutfits));
      router.refresh();
      return;
    }
    const created = await apiFetch<ProductWriteResponse>(PRODUCT_API_PATHS.products, { method: 'POST', json: data });
    setSaved(snapshotOfProduct(values));
    toast.success(productCreatedMessage(created.propagatedOutfits));
    router.replace(ADMIN_PATHS.productEdit(created.product.id));
  });

  const failed = formError !== null || Object.keys(fieldErrors).length > 0;
  const saveStatus: SaveStatus = pending ? 'saving' : failed ? 'error' : everSaved ? 'saved' : 'idle';

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className={styles.panel}>
      <FormError message={formError} />
      <ProductFormFields
        codeLocked={Boolean(initial)}
        values={values}
        errors={fieldErrors}
        onChange={(change) => setValues((current) => ({ ...current, ...change }))}
      />
      <div className={formStyles.formActions}>
        <SaveStatusText status={saveStatus} dirty={dirty} />
        <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={pending}>
          Lưu
        </button>
      </div>
      <ConfirmDialog
        open={guard.pendingHref !== null}
        title="Rời trang khi chưa lưu?"
        message="Các thay đổi chưa lưu sẽ mất."
        confirmLabel="Rời trang"
        cancelLabel="Ở lại"
        danger
        onCancel={guard.cancelLeave}
        onConfirm={guard.confirmLeave}
      />
    </form>
  );
}
