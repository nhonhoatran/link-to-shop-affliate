import {
  ADMIN_LIST_SEARCH_MAX_LENGTH,
  alertGroupSchema,
  alertSeveritySchema,
  ALERT_STATES,
  DAILY_REPORT_SORTS,
  MAX_LIST_PAGE,
  syncRunKindSchema,
  syncRunDetailQuerySchema,
  type AlertGroup,
  type AlertSeverity,
  type AlertState,
  type DailyReportSort,
  type SyncRunKind,
  type SyncTab,
} from '@under30ss/shared';
import { ADMIN_PATHS } from '@/lib/admin-paths';
import { parsePageParam } from '../collections/collection-list-query';

export const ALERTS_VIEWS = ['alerts', 'daily', 'runs'] as const;
export type AlertsView = (typeof ALERTS_VIEWS)[number];

export interface AlertsPageQuery {
  view: AlertsView;
  group?: AlertGroup | undefined;
  severity?: AlertSeverity | undefined;
  state: AlertState;
  q: string;
  page: number;
  date?: string | undefined;
  sort: DailyReportSort;
  kind?: SyncRunKind | undefined;
}

type RawParam = string | string[] | undefined;
const first = (value: RawParam): string => (Array.isArray(value) ? (value[0] ?? '') : (value ?? ''));
const oneOf = <T extends string>(values: readonly T[], raw: RawParam): T | undefined =>
  values.find((value) => value === first(raw));
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Lenient like the other admin lists: a GET form submits empty params and URLs get edited by hand. */
export const parseAlertsPageQuery = (raw: Record<string, RawParam>): AlertsPageQuery => {
  const date = first(raw.date);
  return {
    view: oneOf(ALERTS_VIEWS, raw.view) ?? 'alerts',
    group: alertGroupSchema.safeParse(first(raw.group)).data,
    severity: alertSeveritySchema.safeParse(first(raw.severity)).data,
    state: oneOf(ALERT_STATES, raw.state) ?? 'open',
    q: first(raw.q).trim().slice(0, ADMIN_LIST_SEARCH_MAX_LENGTH),
    // The API answers 400 past MAX_LIST_PAGE, which would break the page.
    page: Math.min(parsePageParam(raw.page), MAX_LIST_PAGE),
    date: DATE_PATTERN.test(date) ? date : undefined,
    sort: oneOf(DAILY_REPORT_SORTS, raw.sort) ?? 'soldDelta',
    kind: syncRunKindSchema.safeParse(first(raw.kind)).data,
  };
};

/** URL of a view with only the params that view reads; defaults are left out so links stay short. */
export const buildAlertsHref = (query: AlertsPageQuery, change: Partial<AlertsPageQuery> = {}): string => {
  const next = { ...query, page: 1, ...change };
  const params = new URLSearchParams();
  if (next.view !== 'alerts') params.set('view', next.view);
  if (next.view === 'alerts') {
    if (next.group) params.set('group', next.group);
    if (next.severity) params.set('severity', next.severity);
    if (next.state !== 'open') params.set('state', next.state);
    if (next.q) params.set('q', next.q);
  }
  if (next.view === 'daily') {
    if (next.date) params.set('date', next.date);
    if (next.sort !== 'soldDelta') params.set('sort', next.sort);
  }
  if (next.view === 'runs' && next.kind) params.set('kind', next.kind);
  if (next.page > 1) params.set('page', String(next.page));
  const search = params.toString();
  return search ? `${ADMIN_PATHS.alerts}?${search}` : ADMIN_PATHS.alerts;
};

export interface RunDetailQuery {
  tab?: SyncTab | undefined;
  severity?: AlertSeverity | undefined;
}

/** Unknown values are dropped one by one, so a hand-edited URL still shows the run. */
export const parseRunDetailQuery = (raw: Record<string, RawParam>): RunDetailQuery => {
  const shape = syncRunDetailQuerySchema.shape;
  return { tab: shape.tab.safeParse(first(raw.tab) || undefined).data, severity: shape.severity.safeParse(first(raw.severity) || undefined).data };
};
