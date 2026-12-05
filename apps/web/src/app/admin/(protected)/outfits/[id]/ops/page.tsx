import type { Metadata } from 'next';
import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';
import { apiUrl, type OutfitResponse } from '@under30ss/shared';
import { OpsWorkspace } from '@/components/admin/ops/ops-workspace';
import styles from '@/components/admin/admin.module.css';
import { ADMIN_PATHS } from '@/lib/admin-paths';
import { todayInTimeZone } from '@/lib/ops/today-in-time-zone';
import { getWebEnv } from '@/lib/web-env';
import { adminGet } from '../../../../_lib/admin-api';
import { getAdminAiSwitches, getLatestDoneAiJob } from '../../../../_lib/admin-ai-api';
import { getOutfitOps } from '../../../../_lib/admin-ops-api';

export const metadata: Metadata = { title: 'Vận hành outfit' };

export default async function AdminOutfitOpsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // The AI parts are optional: a failing AI call disables or empties them instead of breaking the page.
  const optional = (error: unknown) => {
    unstable_rethrow(error);
    return null;
  };
  const [outfit, ops, aiStatus, imageCheck] = await Promise.all([
    adminGet<OutfitResponse>(apiUrl.adminOutfit(id)),
    getOutfitOps(id),
    getAdminAiSwitches().catch(optional),
    getLatestDoneAiJob(id, 'imageCheck').catch(optional),
  ]);
  const env = getWebEnv();

  return (
    <div className={styles.narrow}>
      <div className={styles.toolbar}>
        <h1 className={styles.title}>{outfit.title}</h1>
        <div className={styles.btnGroup}>
          <Link href={ADMIN_PATHS.outfitEdit(outfit.id)} className={`${styles.btn} ${styles.btnSecondary}`}>
            Về trang sửa
          </Link>
          <Link href={ADMIN_PATHS.outfitPoster(outfit.id)} className={`${styles.btn} ${styles.btnSecondary}`}>
            Xuất PNG
          </Link>
        </div>
      </div>
      <div className={styles.stack}>
        <OpsWorkspace
          outfit={{
            id: outfit.id,
            title: outfit.title,
            number: outfit.number,
            status: outfit.status,
            modelImage: { width: outfit.modelImage.width, height: outfit.modelImage.height },
            items: outfit.items.map(({ id, name, variant, promptHint, productCode, price, affiliateUrl, hidden, side, order, anchor, isFlashSale }) => ({
              id,
              name,
              variant,
              promptHint,
              productCode,
              price,
              affiliateUrl,
              hidden,
              side,
              order,
              anchor,
              isFlashSale,
            })),
          }}
          initialOps={ops}
          siteUrl={env.SITE_URL.replace(/\/+$/, '')}
          timeZone={env.ADMIN_TIME_ZONE}
          today={todayInTimeZone(env.ADMIN_TIME_ZONE)}
          aiStatus={aiStatus}
          initialImageCheck={imageCheck}
        />
      </div>
    </div>
  );
}
