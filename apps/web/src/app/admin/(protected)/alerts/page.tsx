import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { SYNC_RUN_KINDS, type AutomationStatusDto } from '@under30ss/shared';
import styles from '@/components/admin/admin.module.css';
import { AlertFilters } from '@/components/admin/alerts/alert-filters';
import { AlertList } from '@/components/admin/alerts/alert-list';
import { ALERTS_PAGE_TITLE, NO_DAILY_REPORT, RUN_KIND_LABELS } from '@/components/admin/alerts/alerts-copy';
import { sheetTabNames } from '@/components/admin/alerts/alerts-format';
import { buildAlertsHref, parseAlertsPageQuery, type AlertsPageQuery, type AlertsView } from '@/components/admin/alerts/alerts-query';
import { AlertsViewTabs, ChipLinks } from '@/components/admin/alerts/alerts-view-tabs';
import { AutomationRunButtons } from '@/components/admin/alerts/automation-run-buttons';
import { AutomationStatusStrip } from '@/components/admin/alerts/automation-status-strip';
import { runningActionOf } from '@/components/admin/alerts/running-action';
import { DailyReportSummary } from '@/components/admin/alerts/daily-report-summary';
import { DailyReportTable } from '@/components/admin/alerts/daily-report-table';
import { SyncRunList } from '@/components/admin/alerts/sync-run-list';
import { CollectionPagination } from '@/components/admin/collections/collection-pagination';
import { getWebEnv } from '@/lib/web-env';
import { getAdminSettings } from '../../_lib/admin-api';
import { getAdminAlerts, getAlertCounts, getAutomationStatus, getDailyReport, getSyncRuns } from '../../_lib/admin-automation-api';

export const metadata: Metadata = { title: ALERTS_PAGE_TITLE };

interface ViewContext {
  query: AlertsPageQuery;
  timeZone: string;
}

const totalPagesOf = (list: { total: number; size: number }) => Math.max(1, Math.ceil(list.total / list.size));

/** Link back to page 1 when the requested page lies past the last one and so came back empty. */
const pastEndHref = (page: number, empty: boolean, firstPage: string) => (empty && page > 1 ? firstPage : undefined);

/** The newest moment the automation looked at the data, for the "nothing to fix" line. */
const lastCheckedAt = (status: AutomationStatusDto | null): string | undefined =>
  [status?.lastSync, status?.lastDaily]
    .map((run) => run?.finishedAt ?? run?.startedAt)
    .filter((iso): iso is string => iso !== undefined)
    .sort()
    .at(-1);

const loadAlertsView = async ({ query, timeZone }: ViewContext): Promise<ReactNode> => {
  const [list, counts, settings, status] = await Promise.all([getAdminAlerts(query), getAlertCounts(), getAdminSettings(), getAutomationStatus()]);
  const filtered = query.group !== undefined || query.severity !== undefined || query.state !== 'open' || query.q !== '';
  return (
    <>
      <AlertFilters query={query} counts={counts} />
      <AlertList
        items={list.items}
        filtered={filtered}
        lastCheckedAt={lastCheckedAt(status)}
        tabNames={sheetTabNames(settings.googleSheet)}
        timeZone={timeZone}
        firstPageHref={pastEndHref(list.page, list.items.length === 0, buildAlertsHref(query))}
      />
      <CollectionPagination page={list.page} totalPages={totalPagesOf(list)} hrefForPage={(page) => buildAlertsHref(query, { page })} />
    </>
  );
};

const loadDailyView = async ({ query, timeZone }: ViewContext): Promise<ReactNode> => {
  const data = await getDailyReport(query);
  // Sort and page links pin the shown day, so a report made meanwhile does not swap the day under the reader.
  const sameDay = { ...query, date: data.report?.date };
  return (
    <>
      <DailyReportSummary data={data} hrefForDate={(date) => buildAlertsHref(query, { date })} timeZone={timeZone} />
      {data.report ? (
        <>
          <DailyReportTable
            rows={data.report.rows}
            sort={query.sort}
            hrefForSort={(sort) => buildAlertsHref(sameDay, { sort })}
            firstPageHref={pastEndHref(data.page, data.report.rows.length === 0 && data.total > 0, buildAlertsHref(sameDay))}
          />
          <CollectionPagination page={data.page} totalPages={totalPagesOf(data)} hrefForPage={(page) => buildAlertsHref(sameDay, { page })} />
        </>
      ) : (
        <p className={styles.hint}>{NO_DAILY_REPORT}</p>
      )}
    </>
  );
};

const loadRunsView = async ({ query, timeZone }: ViewContext): Promise<ReactNode> => {
  const list = await getSyncRuns(query);
  return (
    <>
      <ChipLinks
        label="Loại lượt chạy"
        items={[
          { key: 'all', label: 'Tất cả', href: buildAlertsHref(query, { kind: undefined }), current: !query.kind },
          ...SYNC_RUN_KINDS.map((kind) => ({
            key: kind,
            label: RUN_KIND_LABELS[kind],
            href: buildAlertsHref(query, { kind }),
            current: query.kind === kind,
          })),
        ]}
      />
      <SyncRunList
        items={list.items}
        timeZone={timeZone}
        filtered={query.kind !== undefined}
        firstPageHref={pastEndHref(list.page, list.items.length === 0, buildAlertsHref(query))}
      />
      <CollectionPagination page={list.page} totalPages={totalPagesOf(list)} hrefForPage={(page) => buildAlertsHref(query, { page })} />
    </>
  );
};

const VIEW_LOADERS: Record<AlertsView, (context: ViewContext) => Promise<ReactNode>> = {
  alerts: loadAlertsView,
  daily: loadDailyView,
  runs: loadRunsView,
};

export default async function AdminAlertsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = parseAlertsPageQuery(await searchParams);
  const timeZone = getWebEnv().ADMIN_TIME_ZONE;
  const now = new Date();
  const [status, content] = await Promise.all([getAutomationStatus(), VIEW_LOADERS[query.view]({ query, timeZone })]);

  return (
    <div className={styles.container}>
      <div className={styles.toolbar}>
        <h1 className={styles.title}>{ALERTS_PAGE_TITLE}</h1>
      </div>
      <AutomationStatusStrip
        status={status}
        timeZone={timeZone}
        now={now}
        runsHref={buildAlertsHref(query, { view: 'runs', kind: 'sync' })}
      >
        <AutomationRunButtons running={status?.running ?? false} runningAction={runningActionOf(status)} />
      </AutomationStatusStrip>
      <AlertsViewTabs query={query} />
      <div className={styles.panel}>{content}</div>
    </div>
  );
}
