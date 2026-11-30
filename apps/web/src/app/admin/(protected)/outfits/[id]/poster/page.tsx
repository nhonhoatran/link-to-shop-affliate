import type { Metadata } from 'next';
import Link from 'next/link';
import { apiUrl, type OutfitResponse } from '@under30ss/shared';
import { PosterExportPanel, type PosterOutfit } from '@/components/admin/poster/poster-export-panel';
import styles from '@/components/admin/admin.module.css';
import { ADMIN_PATHS } from '@/lib/admin-paths';
import { adminGet } from '../../../../_lib/admin-api';

export const metadata: Metadata = { title: 'Xuất PNG outfit' };

const toPosterOutfit = (outfit: OutfitResponse): PosterOutfit => ({
  slug: outfit.slug,
  number: outfit.number,
  status: outfit.status,
  showArrows: outfit.showArrows ?? false,
  modelImage: outfit.modelImage,
  items: outfit.items.map(({ id, name, subtitle, side, order, anchor, affiliateUrl, price, isFlashSale, hidden, image }) => ({
    id,
    name,
    subtitle,
    side,
    order,
    anchor,
    affiliateUrl,
    price,
    isFlashSale,
    hidden,
    image: { url: image.url },
  })),
});

export default async function AdminOutfitPosterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const outfit = await adminGet<OutfitResponse>(apiUrl.adminOutfit(id));

  return (
    <div className={styles.narrow}>
      <div className={styles.toolbar}>
        <h1 className={styles.title}>{outfit.title}</h1>
        <div className={styles.btnGroup}>
          <Link href={ADMIN_PATHS.outfitEdit(outfit.id)} className={`${styles.btn} ${styles.btnSecondary}`}>
            Về trang sửa
          </Link>
          <Link href={ADMIN_PATHS.outfitOps(outfit.id)} className={`${styles.btn} ${styles.btnSecondary}`}>
            Vận hành
          </Link>
        </div>
      </div>
      <div className={styles.stack}>
        <PosterExportPanel outfit={toPosterOutfit(outfit)} />
      </div>
    </div>
  );
}
