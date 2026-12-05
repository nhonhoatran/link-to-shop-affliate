import { z } from 'zod';
import { MAX_LIST_PAGE } from './api-contract';
import type { CommissionUnit } from './product-contract';
import type { AlertSeverity } from './ops-alert-contract';

export const DAILY_REPORT_SORTS = ['soldDelta', 'priceChange', 'code'] as const;
export type DailyReportSort = (typeof DAILY_REPORT_SORTS)[number];

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const dailyReportQuerySchema = z.object({
  // Absent = the latest report.
  date: z.string().regex(DATE_PATTERN).optional(),
  sort: z.enum(DAILY_REPORT_SORTS).default('soldDelta'),
  // Pages the report rows after sorting.
  page: z.coerce.number().int().min(1).max(MAX_LIST_PAGE).default(1),
  // Default and maximum are enforced by the API from ADMIN_PAGE_SIZE_* env.
  size: z.coerce.number().int().min(1).optional(),
});
export type DailyReportQuery = z.input<typeof dailyReportQuerySchema>;

export interface DailyReportRowDto {
  code: string;
  name: string;
  priceBefore?: number;
  priceAfter?: number;
  priceChangePercent?: number;
  soldBefore?: number;
  soldAfter?: number;
  soldDelta?: number;
  stock?: number;
  /** Stock is a placeholder number, so it is neither compared nor alerted. */
  stockVirtual: boolean;
  commissionUnit?: CommissionUnit;
  /** Sold increase × commission; shop-wide sales, so only a potential figure. Absent when the unit is unknown. */
  potentialCommission?: number;
  publishedOutfitCount: number;
}

export interface DailyReportTotalsDto {
  products: number;
  soldDelta: number;
  potentialCommission: number;
  priceUp: number;
  priceDown: number;
  outOfStock: number;
  lowStock: number;
  /** Links whose last probe was blocked or inconclusive; shown apart from dead links. */
  unverifiedLinks: number;
  openAlerts: Record<AlertSeverity, number>;
}

export interface DailyReportDto {
  /** `YYYY-MM-DD` in the admin time zone. */
  date: string;
  comparedTo?: string;
  generatedAt: string;
  totals: DailyReportTotalsDto;
  /** One page of rows, already sorted; see `total`/`page`/`size` on the response. */
  rows: DailyReportRowDto[];
}

export interface DailyReportResponse {
  report: DailyReportDto | null;
  prevDate: string | null;
  nextDate: string | null;
  /** Rows in the whole report (0 without a report); `report.rows` holds page `page` of `size`. */
  total: number;
  page: number;
  size: number;
}
