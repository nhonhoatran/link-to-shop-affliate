import { AI_FEATURES, AI_JOB_STATUSES } from '@under30ss/shared';
import { ADMIN_PATHS } from '@/lib/admin-paths';
import styles from '../admin.module.css';
import listStyles from '../admin-list.module.css';
import { AdminFormField } from '../admin-form-field';
import { AI_FEATURE_LABELS, AI_JOB_STATUS_LABEL } from './ai-copy';
import type { AiJobsQuery } from './ai-jobs-query';

/** Plain GET form: the server re-renders the list, no client state. */
export function AiJobsFilters({ query }: { query: AiJobsQuery }) {
  return (
    <form method="get" action={ADMIN_PATHS.aiJobs} role="search" className={listStyles.filters}>
      <AdminFormField id="filter-feature" label="Tính năng" compact>
        {(control) => (
          <select {...control} name="feature" defaultValue={query.feature ?? ''}>
            <option value="">Tất cả</option>
            {AI_FEATURES.map((feature) => (
              <option key={feature} value={feature}>
                {AI_FEATURE_LABELS[feature]}
              </option>
            ))}
          </select>
        )}
      </AdminFormField>
      <AdminFormField id="filter-status" label="Trạng thái" compact>
        {(control) => (
          <select {...control} name="status" defaultValue={query.status ?? ''}>
            <option value="">Tất cả</option>
            {AI_JOB_STATUSES.map((status) => (
              <option key={status} value={status}>
                {AI_JOB_STATUS_LABEL[status]}
              </option>
            ))}
          </select>
        )}
      </AdminFormField>
      <button type="submit" className={`${styles.btn} ${styles.btnSecondary}`}>
        Lọc
      </button>
    </form>
  );
}
