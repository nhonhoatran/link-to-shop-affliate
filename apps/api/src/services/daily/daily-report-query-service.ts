import { dailyReportQuerySchema, type DailyReportDto, type DailyReportQuery, type DailyReportResponse, type DailyReportRowDto, type DailyReportSort } from '@under30ss/shared';
import type { z } from 'zod';
import type { Env } from '../../config/env-config';
import { DailyReportModel, type DailyReportDoc } from '../../models/daily-report-model';

export const parseDailyReportQuery = (raw: unknown): z.output<typeof dailyReportQuerySchema> => dailyReportQuerySchema.parse(raw as DailyReportQuery);

/** Largest value first; rows without the figure go last. */
const descending = (value: (row: DailyReportRowDto) => number | undefined) => (a: DailyReportRowDto, b: DailyReportRowDto): number =>
  (value(b) ?? Number.NEGATIVE_INFINITY) - (value(a) ?? Number.NEGATIVE_INFINITY) || a.code.localeCompare(b.code);

const COMPARATORS: Record<DailyReportSort, (a: DailyReportRowDto, b: DailyReportRowDto) => number> = {
  soldDelta: descending((row) => row.soldDelta),
  priceChange: descending((row) => (row.priceChangePercent === undefined ? undefined : Math.abs(row.priceChangePercent))),
  code: (a, b) => a.code.localeCompare(b.code),
};

type DailyReportQueryOutput = z.output<typeof dailyReportQuerySchema>;
type PageSizeEnv = Pick<Env, 'ADMIN_PAGE_SIZE_DEFAULT' | 'ADMIN_PAGE_SIZE_MAX'>;

/** Sorts the whole report first, then keeps one page; a report is a single document, so this happens in memory. */
const toDto = (doc: DailyReportDoc, { sort, page }: DailyReportQueryOutput, size: number): DailyReportDto => ({
  date: doc.date,
  ...(doc.comparedTo ? { comparedTo: doc.comparedTo } : {}),
  generatedAt: doc.generatedAt.toISOString(),
  totals: doc.totals,
  rows: [...doc.rows].sort(COMPARATORS[sort]).slice((page - 1) * size, page * size),
});

const neighbourDate = async (date: string, direction: 'prev' | 'next'): Promise<string | null> => {
  const found = await DailyReportModel.findOne(direction === 'prev' ? { date: { $lt: date } } : { date: { $gt: date } }, { date: 1 })
    .sort({ date: direction === 'prev' ? -1 : 1 })
    .lean<{ date: string }>();
  return found?.date ?? null;
};

/** No date = the latest report. An unknown date answers `report: null` but still points at its neighbours. */
export const getDailyReport = async (query: DailyReportQueryOutput, env: PageSizeEnv): Promise<DailyReportResponse> => {
  const size = Math.min(query.size ?? env.ADMIN_PAGE_SIZE_DEFAULT, env.ADMIN_PAGE_SIZE_MAX);
  const paging = { total: 0, page: query.page, size };
  const doc = query.date
    ? await DailyReportModel.findOne({ date: query.date }).lean<DailyReportDoc>()
    : await DailyReportModel.findOne().sort({ date: -1 }).lean<DailyReportDoc>();
  const anchor = doc?.date ?? query.date;
  if (!anchor) return { report: null, prevDate: null, nextDate: null, ...paging };
  const [prevDate, nextDate] = await Promise.all([neighbourDate(anchor, 'prev'), neighbourDate(anchor, 'next')]);
  if (!doc) return { report: null, prevDate, nextDate, ...paging };
  return { report: toDto(doc, query, size), prevDate, nextDate, ...paging, total: doc.rows.length };
};
