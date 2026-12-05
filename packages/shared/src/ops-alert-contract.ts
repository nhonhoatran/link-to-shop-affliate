import { z } from 'zod';
import { ADMIN_LIST_SEARCH_MAX_LENGTH, MAX_LIST_PAGE, type Paginated } from './api-contract';
import { normalizeSearchText } from './search-text';

export const ALERT_SEVERITIES = ['critical', 'warning', 'info'] as const;
export type AlertSeverity = (typeof ALERT_SEVERITIES)[number];
export const alertSeveritySchema = z.enum(ALERT_SEVERITIES);

/** 0 = critical, 1 = warning, 2 = info; stored as `severityRank` so Mongo can sort "critical first" with an index. */
export const alertSeverityRank = (severity: AlertSeverity): number => ALERT_SEVERITIES.indexOf(severity);

export const ALERT_GROUPS = ['sheet-data', 'link-image', 'price-sales', 'stock'] as const;
export type AlertGroup = (typeof ALERT_GROUPS)[number];
export const alertGroupSchema = z.enum(ALERT_GROUPS);

/** Every alert type and the group it belongs to; the group is never stored apart from its type. */
export const ALERT_TYPE_GROUPS = {
  'sheet-run-failed': 'sheet-data',
  'sheet-stale': 'sheet-data',
  'sheet-row-error': 'sheet-data',
  'sheet-row-warning': 'sheet-data',
  'sheet-row-removed': 'sheet-data',
  'sheet-unpublish-blocked': 'sheet-data',
  'sheet-duplicate-content': 'sheet-data',
  'link-affiliate-dead': 'link-image',
  'link-source-image-dead': 'link-image',
  'link-product-image-dead': 'link-image',
  'price-changed': 'price-sales',
  'stock-out': 'stock',
  'stock-low': 'stock',
} as const satisfies Record<string, AlertGroup>;
export type AlertType = keyof typeof ALERT_TYPE_GROUPS;
export const ALERT_TYPES = Object.keys(ALERT_TYPE_GROUPS) as AlertType[];

export const ALERT_SUBJECT_KINDS = ['product', 'outfit', 'collection', 'sheet-row', 'link', 'system'] as const;
export type AlertSubjectKind = (typeof ALERT_SUBJECT_KINDS)[number];

export const ALERT_STATES = ['open', 'resolved'] as const;
export type AlertState = (typeof ALERT_STATES)[number];

export interface AlertSubjectDto {
  kind: AlertSubjectKind;
  key: string;
  label: string;
  /** Sheet tab and 1-based row, when the subject is a Sheet row. */
  tab?: string;
  row?: number;
}

export interface AdminAlertDto {
  id: string;
  type: AlertType;
  group: AlertGroup;
  severity: AlertSeverity;
  /** Evaluation scope that opens and closes the alert, e.g. `sheet:outfit` or `daily:stock`. */
  scope: string;
  subject: AlertSubjectDto;
  message: string;
  hint?: string;
  details?: Record<string, unknown>;
  firstSeenAt: string;
  lastSeenAt: string;
  resolvedAt?: string;
  occurrences: number;
  /** Admin page of the product, outfit or collection concerned, when there is one. */
  href?: string;
  /** Opens the Sheet row (or tab) an alert about a Sheet row points at, when the tab id is known. */
  sheetRowHref?: string;
}

export const alertListQuerySchema = z.object({
  group: alertGroupSchema.optional(),
  severity: alertSeveritySchema.optional(),
  state: z.enum(ALERT_STATES).default('open'),
  q: z.string().trim().max(ADMIN_LIST_SEARCH_MAX_LENGTH).optional(),
  page: z.coerce.number().int().min(1).max(MAX_LIST_PAGE).default(1),
  // Default and maximum are enforced by the API from ADMIN_PAGE_SIZE_* env.
  size: z.coerce.number().int().min(1).optional(),
});
export type AlertListQuery = z.input<typeof alertListQuerySchema>;
export type AdminAlertListResponse = Paginated<AdminAlertDto>;

/**
 * Accent-folded text the alert list searches on. The alert writer must store it as `searchText` on every upsert
 * (like `buildOutfitSearchText` for outfits), since a Mongo regex cannot fold Vietnamese diacritics.
 */
export const buildAlertSearchText = (alert: { subject: Pick<AlertSubjectDto, 'key' | 'label'>; message: string }): string =>
  normalizeSearchText(`${alert.subject.key} ${alert.subject.label} ${alert.message}`);

export interface AlertCountsDto {
  open: Record<AlertSeverity, number>;
  byGroup: Record<AlertGroup, number>;
}
