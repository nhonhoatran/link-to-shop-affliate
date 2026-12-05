import type { DailyReportRowDto, DailyReportTotalsDto, SheetSyncSettings } from '@under30ss/shared';
import { DailyReportModel } from '../../models/daily-report-model';
import { ProductModel } from '../../models/product-model';
import { ProductSnapshotModel, type ProductSnapshotDoc } from '../../models/product-snapshot-model';
import { countPublished, loadOutfitUsage } from './product-outfit-usage';
import { stockLevel } from './virtual-stock';

const BATCH = 500;

export type ReportTotals = Omit<DailyReportTotalsDto, 'unverifiedLinks' | 'openAlerts'>;

export interface BuiltReport {
  date: string;
  comparedTo?: string;
  rows: DailyReportRowDto[];
  totals: ReportTotals;
}

type SnapshotLike = Pick<ProductSnapshotDoc, 'code' | 'price' | 'soldCount' | 'stock' | 'stockVirtual' | 'commissionValue' | 'commissionUnit'>;

const roundPercent = (value: number): number => Math.round(value * 10) / 10;

/** Sold count is shop-wide, so this is a potential figure; no unit (or no price for a percent) means no figure. */
const potentialCommission = (gained: number, now: SnapshotLike): number | undefined => {
  if (now.commissionValue === undefined) return undefined;
  if (now.commissionUnit === 'vnd') return Math.round(gained * now.commissionValue);
  if (now.commissionUnit === 'percent' && now.price !== undefined) return Math.round((gained * now.price * now.commissionValue) / 100);
  return undefined;
};

export const buildReportRow = (now: SnapshotLike, before: SnapshotLike | undefined, name: string, publishedOutfitCount: number): DailyReportRowDto => {
  const row: DailyReportRowDto = { code: now.code, name, stockVirtual: now.stockVirtual, publishedOutfitCount };
  if (before?.price !== undefined) row.priceBefore = before.price;
  if (now.price !== undefined) row.priceAfter = now.price;
  if (before?.price !== undefined && before.price > 0 && now.price !== undefined) row.priceChangePercent = roundPercent(((now.price - before.price) / before.price) * 100);
  if (before?.soldCount !== undefined) row.soldBefore = before.soldCount;
  if (now.soldCount !== undefined) row.soldAfter = now.soldCount;
  if (before?.soldCount !== undefined && now.soldCount !== undefined) {
    row.soldDelta = now.soldCount - before.soldCount;
    const potential = potentialCommission(Math.max(0, row.soldDelta), now);
    if (potential !== undefined) row.potentialCommission = potential;
  }
  if (now.stock !== undefined) row.stock = now.stock;
  if (now.commissionUnit) row.commissionUnit = now.commissionUnit;
  return row;
};

export const summarizeRows = (rows: readonly DailyReportRowDto[], settings: Pick<SheetSyncSettings, 'lowStockThreshold'>): ReportTotals => {
  const totals: ReportTotals = { products: rows.length, soldDelta: 0, potentialCommission: 0, priceUp: 0, priceDown: 0, outOfStock: 0, lowStock: 0 };
  for (const row of rows) {
    // A falling counter (Sheet reset, shop correction) is not a sale, so only gains count.
    totals.soldDelta += Math.max(0, row.soldDelta ?? 0);
    totals.potentialCommission += row.potentialCommission ?? 0;
    if ((row.priceChangePercent ?? 0) > 0) totals.priceUp += 1;
    if ((row.priceChangePercent ?? 0) < 0) totals.priceDown += 1;
    const level = stockLevel(row.stock, row.stockVirtual, settings);
    if (level === 'out') totals.outOfStock += 1;
    if (level === 'low') totals.lowStock += 1;
  }
  return totals;
};

/** Latest snapshot day before `date`: a skipped day is not made up, the report just says what it was compared to. */
export const findPreviousSnapshotDate = async (date: string): Promise<string | undefined> =>
  (await ProductSnapshotModel.findOne({ date: { $lt: date } }, { date: 1 }).sort({ date: -1 }).lean<{ date: string }>())?.date;

/** Builds the day's rows from its snapshots, batch by batch (names, previous day and outfit usage are fetched per batch). */
export const buildDailyReport = async (date: string, settings: Pick<SheetSyncSettings, 'lowStockThreshold'>): Promise<BuiltReport> => {
  const comparedTo = await findPreviousSnapshotDate(date);
  const rows: DailyReportRowDto[] = [];
  const cursor = ProductSnapshotModel.find({ date }).sort({ code: 1 }).lean<SnapshotLike[]>().cursor({ batchSize: BATCH });
  let batch: SnapshotLike[] = [];
  const flush = async () => {
    if (batch.length === 0) return;
    const codes = batch.map((snapshot) => snapshot.code);
    const [names, previous, usage] = await Promise.all([
      ProductModel.find({ code: { $in: codes } }, { code: 1, name: 1 }).lean<{ code: string; name: string }[]>(),
      comparedTo ? ProductSnapshotModel.find({ date: comparedTo, code: { $in: codes } }).lean<SnapshotLike[]>() : Promise.resolve([] as SnapshotLike[]),
      loadOutfitUsage(codes),
    ]);
    const nameOf = new Map(names.map((product) => [product.code, product.name]));
    const before = new Map(previous.map((snapshot) => [snapshot.code, snapshot]));
    for (const snapshot of batch) rows.push(buildReportRow(snapshot, before.get(snapshot.code), nameOf.get(snapshot.code) ?? snapshot.code, countPublished(usage.get(snapshot.code))));
    batch = [];
  };
  for await (const snapshot of cursor) {
    batch.push(snapshot);
    if (batch.length >= BATCH) await flush();
  }
  await flush();
  return { date, ...(comparedTo ? { comparedTo } : {}), rows, totals: summarizeRows(rows, settings) };
};

/** One document per day: saving again replaces it, so a rerun never duplicates. */
export const saveDailyReport = async (report: BuiltReport, totals: DailyReportTotalsDto, generatedAt: Date): Promise<void> => {
  await DailyReportModel.replaceOne(
    { date: report.date },
    { date: report.date, ...(report.comparedTo ? { comparedTo: report.comparedTo } : {}), generatedAt, totals, rows: report.rows },
    { upsert: true },
  );
};
