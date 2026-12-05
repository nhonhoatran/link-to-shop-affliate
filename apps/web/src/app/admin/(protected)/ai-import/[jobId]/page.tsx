import type { Metadata } from 'next';
import Link from 'next/link';
import styles from '@/components/admin/admin.module.css';
import {
  AI_IMPORT_BACK_LABEL,
  AI_IMPORT_REVIEW_TITLE,
  POSTER_ROW_NO_NAME,
  POSTER_STATUS_LABEL,
} from '@/components/admin/ai-import/ai-import-copy';
import { FormError } from '@/components/admin/field-error';
import { PosterReviewEditor } from '@/components/admin/ai-import/poster-review-editor';
import { ADMIN_PATHS } from '@/lib/admin-paths';
import { getAdminPosterImport } from '../../../_lib/admin-ai-poster-api';

export const metadata: Metadata = { title: AI_IMPORT_REVIEW_TITLE };

export default async function AdminAiImportReviewPage({ params }: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await params;
  const detail = await getAdminPosterImport(jobId);

  if (!detail.review) {
    return (
      <div className={styles.container}>
        <div className={styles.toolbar}>
          <h1 className={styles.title}>{AI_IMPORT_REVIEW_TITLE}</h1>
          <Link href={ADMIN_PATHS.aiImport} className={`${styles.btn} ${styles.btnSecondary}`}>
            {AI_IMPORT_BACK_LABEL}
          </Link>
        </div>
        <p className={styles.hint}>{POSTER_STATUS_LABEL[detail.status]}</p>
        <FormError message={detail.job.error} />
      </div>
    );
  }
  return <PosterReviewEditor detail={detail} filename={detail.review.filename || POSTER_ROW_NO_NAME} />;
}
