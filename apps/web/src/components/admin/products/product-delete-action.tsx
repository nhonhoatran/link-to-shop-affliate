'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { productApiUrl } from '@under30ss/shared';
import { useRedirectOnUnauthorized } from '@/hooks/admin/use-redirect-on-unauthorized';
import { ADMIN_PATHS } from '@/lib/admin-paths';
import { apiFetch } from '@/lib/api-client-browser';
import styles from '../admin.module.css';
import { ConfirmDialog } from '../confirm-dialog';
import { describeApiFailure } from '../describe-api-failure';
import { FormError } from '../field-error';
import { useAdminToast } from '../shell/use-admin-toast';
import { buildProductDeleteMessage } from './product-copy';

interface ProductDeleteActionProps {
  id: string;
  name: string;
  usageCount: number;
}

export function ProductDeleteAction({ id, name, usageCount }: ProductDeleteActionProps) {
  const router = useRouter();
  const toast = useAdminToast();
  const redirectToLogin = useRedirectOnUnauthorized();
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    setConfirming(false);
    setError(null);
    setRemoving(true);
    try {
      await apiFetch(productApiUrl.byId(id), { method: 'DELETE' });
      toast.success('Đã xoá sản phẩm');
      router.replace(ADMIN_PATHS.products);
    } catch (err) {
      if (!redirectToLogin(err)) setError(describeApiFailure(err).message);
      setRemoving(false);
    }
  };

  return (
    <>
      <button type="button" className={`${styles.btn} ${styles.btnDanger}`} disabled={removing} onClick={() => setConfirming(true)}>
        {removing ? 'Đang xoá…' : 'Xoá sản phẩm'}
      </button>
      <FormError message={error} />
      <ConfirmDialog
        open={confirming}
        title="Xoá sản phẩm"
        message={buildProductDeleteMessage(name, usageCount)}
        confirmLabel="Xoá"
        danger
        onCancel={() => setConfirming(false)}
        onConfirm={() => void remove()}
      />
    </>
  );
}
