import type { Metadata } from 'next';
import { redirect, unstable_rethrow } from 'next/navigation';
import { resolveAiSettings } from '@under30ss/shared';
import styles from '@/components/admin/admin.module.css';
import { AiJobsAutoRefresh } from '@/components/admin/ai/ai-jobs-auto-refresh';
import { CollectionPagination } from '@/components/admin/collections/collection-pagination';
import { AI_IMPORT_TITLE } from '@/components/admin/ai-import/ai-import-copy';
import { PosterImportFilters } from '@/components/admin/ai-import/poster-import-filters';
import { buildPosterImportHref, parsePosterImportQuery } from '@/components/admin/ai-import/poster-import-query';
import { PosterJobTable } from '@/components/admin/ai-import/poster-job-table';
import { PosterUploadPanel } from '@/components/admin/ai-import/poster-upload-panel';
import { getWebEnv } from '@/lib/web-env';
import { getAdminSettings } from '../../_lib/admin-api';
import { getAdminAiSwitches } from '../../_lib/admin-ai-api';
import { getAdminPosterImports } from '../../_lib/admin-ai-poster-api';

export const metadata: Metadata = { title: AI_IMPORT_TITLE };

export default async function AdminAiImportPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = parsePosterImportQuery(await searchParams);
  // The AI status is optional: without it the upload box explains itself instead of breaking the page.
  const optional = (error: unknown) => {
    unstable_rethrow(error);
    return null;
  };
  const [list, aiStatus, settings] = await Promise.all([
    getAdminPosterImports(query),
    getAdminAiSwitches().catch(optional),
    getAdminSettings().catch(optional),
  ]);
  const batchMax = resolveAiSettings(settings?.ai).limits.posterBatchMax;
  const totalPages = Math.max(1, Math.ceil(list.total / list.pageSize));
  // A page past the end (e.g. after a refresh while the list shrank) goes back to the last real page.
  if (list.page > totalPages) redirect(buildPosterImportHref(query, totalPages));

  return (
    <div className={styles.container}>
      <div className={styles.toolbar}>
        <h1 className={styles.title}>{AI_IMPORT_TITLE}</h1>
      </div>
      <div className={styles.stack}>
        <PosterUploadPanel aiStatus={aiStatus} batchMax={batchMax} />
        <div className={styles.panel}>
          <PosterImportFilters query={query} />
          <PosterJobTable items={list.items} filtered={query.status !== undefined} timeZone={getWebEnv().ADMIN_TIME_ZONE} />
          <CollectionPagination
            page={list.page}
            totalPages={totalPages}
            hrefForPage={(target) => buildPosterImportHref(query, target)}
          />
          {list.activeCount > 0 ? <AiJobsAutoRefresh /> : null}
        </div>
      </div>
    </div>
  );
}
