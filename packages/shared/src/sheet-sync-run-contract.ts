import { z } from 'zod';
import { MAX_LIST_PAGE, type Paginated } from './api-contract';
import { alertSeveritySchema, type AlertSeverity, type AlertType } from './ops-alert-contract';

export const SYNC_RUN_TRIGGERS = ['schedule', 'manual'] as const;
export type SyncRunTrigger = (typeof SYNC_RUN_TRIGGERS)[number];

export const SYNC_RUN_KINDS = ['sync', 'daily'] as const;
export type SyncRunKind = (typeof SYNC_RUN_KINDS)[number];
export const syncRunKindSchema = z.enum(SYNC_RUN_KINDS);

export const SYNC_RUN_STATUSES = ['running', 'ok', 'partial', 'failed', 'dry-run'] as const;
export type SyncRunStatus = (typeof SYNC_RUN_STATUSES)[number];

/** Sheet tabs in processing order. */
export const SYNC_TABS = ['product', 'outfit', 'outfitProduct', 'collection', 'collectionOutfit'] as const;
export type SyncTab = (typeof SYNC_TABS)[number];
export const syncTabSchema = z.enum(SYNC_TABS);

/** Issues kept per run; the rest are only counted. */
export const MAX_SYNC_RUN_ISSUES = 500;

export interface SyncTabCounts {
  read: number;
  create: number;
  update: number;
  unchanged: number;
  skip: number;
  error: number;
}

export interface SyncRunIssueDto {
  tab: SyncTab;
  /** 1-based Sheet row; 0 when the issue concerns the whole tab. */
  row: number;
  key: string;
  /** The alert type this issue raises. */
  code: AlertType;
  severity: AlertSeverity;
  message: string;
}

/** One distinct "Trạng thái" value met in a tab, so the admin can see which words the Sheet really uses. */
export interface SyncStatusValueDto {
  tab: SyncTab;
  value: string;
  count: number;
  published: boolean;
}

export interface SheetTabLinkDto {
  tab: SyncTab;
  /** Google's numeric tab id, the `#gid=` of a tab link. */
  gid: number;
}

/** Tab ids of the configured Sheet, read by the latest sync that could read them. */
export interface SheetLinksDto {
  /** `https://docs.google.com/spreadsheets/d/<id>/edit`; the spreadsheet id is not secret, the API key never leaves the server. */
  editUrl: string;
  tabs: SheetTabLinkDto[];
}

export const sheetEditUrl = (spreadsheetId: string): string => `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/edit`;

/** Link that opens a tab, or one of its rows when `row` (1-based) is given; undefined when the tab id is unknown. */
export const sheetTabHref = (links: SheetLinksDto | null, tab: string, row?: number): string | undefined => {
  const gid = links?.tabs.find((entry) => entry.tab === tab)?.gid;
  if (gid === undefined) return undefined;
  return `${links!.editUrl}#gid=${gid}${row && row > 0 ? `&range=A${row}` : ''}`;
};

export interface SyncRunDto {
  id: string;
  kind: SyncRunKind;
  trigger: SyncRunTrigger;
  /** False = dry run: planned and counted, nothing written. */
  apply: boolean;
  status: SyncRunStatus;
  startedAt: string;
  finishedAt?: string;
  tabs: Partial<Record<SyncTab, SyncTabCounts>>;
  issueCount: number;
  /** Absent in list responses. */
  issues?: SyncRunIssueDto[];
  statusValues: SyncStatusValueDto[];
  images: { fetched: number; pending: number };
  error?: string;
}

export const syncRunListQuerySchema = z.object({
  kind: syncRunKindSchema.optional(),
  page: z.coerce.number().int().min(1).max(MAX_LIST_PAGE).default(1),
  // Default and maximum are enforced by the API from ADMIN_PAGE_SIZE_* env.
  size: z.coerce.number().int().min(1).optional(),
});
export type SyncRunListQuery = z.input<typeof syncRunListQuerySchema>;
export type SyncRunListResponse = Paginated<SyncRunDto>;

export const syncRunDetailQuerySchema = z.object({ tab: syncTabSchema.optional(), severity: alertSeveritySchema.optional() });
export type SyncRunDetailQuery = z.input<typeof syncRunDetailQuerySchema>;

export const runSheetSyncRequestSchema = z.strictObject({ apply: z.boolean() });
export type RunSheetSyncRequest = z.infer<typeof runSheetSyncRequestSchema>;

/** 202 answer of `POST automation/sync-runs` and `POST automation/daily-runs`: the run record already exists. */
export interface StartedRunResponse {
  runId: string;
}

export interface AutomationStatusDto {
  autoSyncEnabled: boolean;
  syncIntervalMinutes: number;
  dailyReportHour: number;
  dailyReportEnabled: boolean;
  /** True while a run holds the automation lease. */
  running: boolean;
  lastSync: SyncRunDto | null;
  lastDaily: SyncRunDto | null;
  /** Null until a sync of the current Sheet could read its tab ids. */
  sheetLinks: SheetLinksDto | null;
  nextSyncAt: string | null;
  /** The last successful sync is older than the interval allows. */
  staleSync: boolean;
}
