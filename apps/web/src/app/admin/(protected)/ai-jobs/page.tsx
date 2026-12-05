import type { Metadata } from 'next';
import styles from '@/components/admin/admin.module.css';
import { AI_JOBS_PAGE_TITLE } from '@/components/admin/ai/ai-copy';
import { AiJobsAutoRefresh } from '@/components/admin/ai/ai-jobs-auto-refresh';
import { AiJobsFilters } from '@/components/admin/ai/ai-jobs-filters';
import { buildAiJobsHref, parseAiJobsQuery } from '@/components/admin/ai/ai-jobs-query';
import { AiJobsTable } from '@/components/admin/ai/ai-jobs-table';
import { CollectionPagination } from '@/components/admin/collections/collection-pagination';
import { getWebEnv } from '@/lib/web-env';
import { getAdminAiJobs } from '../../_lib/admin-ai-api';

export const metadata: Metadata = { title: AI_JOBS_PAGE_TITLE };

export default async function AdminAiJobsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = parseAiJobsQuery(await searchParams);
  const list = await getAdminAiJobs(query);
  const totalPages = Math.max(1, Math.ceil(list.total / list.pageSize));
  const filtered = query.feature !== undefined || query.status !== undefined;
  const hasActive = list.items.some((job) => job.status === 'pending' || job.status === 'running');

  return (
    <div className={styles.container}>
      <div className={styles.toolbar}>
        <h1 className={styles.title}>{AI_JOBS_PAGE_TITLE}</h1>
      </div>
      <div className={styles.panel}>
        <AiJobsFilters query={query} />
        <AiJobsTable items={list.items} filtered={filtered} timeZone={getWebEnv().ADMIN_TIME_ZONE} />
        <CollectionPagination
          page={list.page}
          totalPages={totalPages}
          hrefForPage={(target) => buildAiJobsHref(query, target)}
        />
        {hasActive ? <AiJobsAutoRefresh /> : null}
      </div>
    </div>
  );
}
