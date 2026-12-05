import { cache } from 'react';
import { redirect, unstable_rethrow } from 'next/navigation';
import {
  API_PATHS,
  apiUrl,
  type AdminAlertListResponse,
  type AlertCountsDto,
  type AlertGroup,
  type AlertSeverity,
  type AlertState,
  type AutomationStatusDto,
  type DailyReportResponse,
  type DailyReportSort,
  type SyncRunDto,
  type SyncRunKind,
  type SyncRunListResponse,
  type SyncTab,
} from '@under30ss/shared';
import { LOGIN_PATH } from '@/lib/admin-paths';
import { ApiError, apiGet, forwardCookieHeader } from '@/lib/api-client-server';
import { adminGet } from './admin-api';

/**
 * Side panels (nav badge, status strip): 401 still goes to login, any other failure gives null. Not adminGet, whose
 * 404 -> notFound() would turn every admin page into "not found" when only the badge lookup failed.
 */
const getOrNull = async <T>(path: string): Promise<T | null> => {
  try {
    const cookie = await forwardCookieHeader();
    return await apiGet<T>(path, cookie ? { cookie } : {});
  } catch (error) {
    if (error instanceof ApiError && error.isUnauthorized) redirect(LOGIN_PATH);
    unstable_rethrow(error);
    return null;
  }
};

export const getAutomationStatus = cache(() => getOrNull<AutomationStatusDto>(API_PATHS.admin.automationStatus));

/** Read by the protected layout (nav badge) and the alerts page within one request. */
export const getAlertCounts = cache(() => getOrNull<AlertCountsDto>(API_PATHS.admin.alertCounts));

/** Nav badge: open alerts that need action (critical + warning); info alerts stay on the page only. */
export const countNavAlerts = (counts: AlertCountsDto | null): number => (counts ? counts.open.critical + counts.open.warning : 0);

export interface AdminAlertListParams {
  group?: AlertGroup | undefined;
  severity?: AlertSeverity | undefined;
  state: AlertState;
  q?: string | undefined;
  page: number;
}

const withParams = (path: string, entries: Record<string, string | number | undefined>): string => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(entries)) if (value !== undefined && value !== '') params.set(key, String(value));
  const search = params.toString();
  return search ? `${path}?${search}` : path;
};

export const getAdminAlerts = ({ group, severity, state, q, page }: AdminAlertListParams) =>
  adminGet<AdminAlertListResponse>(withParams(API_PATHS.admin.alerts, { group, severity, state, q, page }));

export const getDailyReport = ({ date, sort, page }: { date?: string | undefined; sort: DailyReportSort; page: number }) =>
  adminGet<DailyReportResponse>(withParams(API_PATHS.admin.dailyReports, { date, sort, page }));

export const getSyncRuns = ({ kind, page }: { kind?: SyncRunKind | undefined; page: number }) =>
  adminGet<SyncRunListResponse>(withParams(API_PATHS.admin.automationSyncRuns, { kind, page }));

export const getSyncRun = (id: string, { tab, severity }: { tab?: SyncTab | undefined; severity?: AlertSeverity | undefined }) =>
  adminGet<SyncRunDto>(withParams(apiUrl.adminSyncRun(id), { tab, severity }));
