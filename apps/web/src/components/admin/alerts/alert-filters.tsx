import { ADMIN_LIST_SEARCH_MAX_LENGTH, ALERT_GROUPS, ALERT_SEVERITIES, ALERT_STATES, type AlertCountsDto } from '@under30ss/shared';
import { ADMIN_PATHS } from '@/lib/admin-paths';
import styles from '../admin.module.css';
import listStyles from '../admin-list.module.css';
import { AdminFormField } from '../admin-form-field';
import { GROUP_LABELS, SEVERITY_LABELS, STATE_LABELS } from './alerts-copy';
import { buildAlertsHref, type AlertsPageQuery } from './alerts-query';
import { ChipLinks } from './alerts-view-tabs';

const COUNT = new Intl.NumberFormat('vi-VN');
const withCount = (label: string, count: number | undefined) => (count === undefined ? label : `${label} (${COUNT.format(count)})`);

/** Group chips carry the open counts; the rest is a plain GET form so the server filters and pages. */
export function AlertFilters({ query, counts }: { query: AlertsPageQuery; counts: AlertCountsDto | null }) {
  const openTotal = counts ? ALERT_GROUPS.reduce((sum, group) => sum + counts.byGroup[group], 0) : undefined;
  const showCounts = query.state === 'open';
  return (
    <>
      <ChipLinks
        label="Nhóm cảnh báo"
        items={[
          { key: 'all', label: withCount('Tất cả', showCounts ? openTotal : undefined), href: buildAlertsHref(query, { group: undefined }), current: !query.group },
          ...ALERT_GROUPS.map((group) => ({
            key: group,
            label: withCount(GROUP_LABELS[group], showCounts ? counts?.byGroup[group] : undefined),
            href: buildAlertsHref(query, { group }),
            current: query.group === group,
          })),
        ]}
      />
      <form method="get" action={ADMIN_PATHS.alerts} role="search" className={listStyles.filters}>
        {query.group ? <input type="hidden" name="group" value={query.group} /> : null}
        <AdminFormField id="alert-filter-q" label="Tìm theo mã hoặc tên" compact>
          {(control) => <input {...control} type="search" name="q" defaultValue={query.q} maxLength={ADMIN_LIST_SEARCH_MAX_LENGTH} />}
        </AdminFormField>
        <AdminFormField id="alert-filter-severity" label="Mức" compact>
          {(control) => (
            <select {...control} name="severity" defaultValue={query.severity ?? ''}>
              <option value="">Tất cả mức</option>
              {ALERT_SEVERITIES.map((severity) => (
                <option key={severity} value={severity}>
                  {SEVERITY_LABELS[severity]}
                </option>
              ))}
            </select>
          )}
        </AdminFormField>
        <AdminFormField id="alert-filter-state" label="Tình trạng" compact>
          {(control) => (
            <select {...control} name="state" defaultValue={query.state}>
              {ALERT_STATES.map((state) => (
                <option key={state} value={state}>
                  {STATE_LABELS[state]}
                </option>
              ))}
            </select>
          )}
        </AdminFormField>
        <button type="submit" className={`${styles.btn} ${styles.btnSecondary}`}>
          Tìm
        </button>
      </form>
    </>
  );
}
