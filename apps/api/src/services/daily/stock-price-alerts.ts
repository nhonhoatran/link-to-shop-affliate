import type { AlertSeverity, DailyReportRowDto, SheetSyncSettings } from '@under30ss/shared';
import { reconcileAlerts, type AlertCandidate } from '../alerts/ops-alert-service';
import { countPublished, loadOutfitUsage, type OutfitUsage } from './product-outfit-usage';
import { stockLevel } from './virtual-stock';

export const PRICE_ALERT_SCOPE = 'daily:price';
export const STOCK_ALERT_SCOPE = 'daily:stock';

type AlertSettings = Pick<SheetSyncSettings, 'priceChangeAlertPercent' | 'lowStockThreshold'>;
type UsageByCode = ReadonlyMap<string, readonly OutfitUsage[]>;

const money = (value: number): string => `${value.toLocaleString('vi-VN')}đ`;
const subjectOf = (row: DailyReportRowDto) => ({ kind: 'product' as const, key: row.code, label: row.name });
const outfitDetails = (outfits: readonly OutfitUsage[] = []) =>
  outfits.map((outfit) => ({ id: outfit.id, ...(outfit.number !== undefined ? { number: outfit.number } : {}), title: outfit.title, status: outfit.status }));

const priceCandidate = (row: DailyReportRowDto, date: string, usage: UsageByCode): AlertCandidate => {
  const percent = row.priceChangePercent ?? 0;
  const published = (usage.get(row.code) ?? []).filter((outfit) => outfit.status === 'published');
  return {
    type: 'price-changed',
    severity: 'info',
    subject: subjectOf(row),
    message: `Giá đổi ${money(row.priceBefore ?? 0)} → ${money(row.priceAfter ?? 0)} (${percent > 0 ? '+' : ''}${percent}%)`,
    ...(published.length > 0 ? { hint: 'Giá trên outfit đã đăng sẽ theo giá mới sau lần đồng bộ kế tiếp' } : {}),
    details: { date, priceBefore: row.priceBefore, priceAfter: row.priceAfter, percent, outfits: outfitDetails(published) },
  };
};

const stockCandidate = (row: DailyReportRowDto, level: 'out' | 'low', usage: UsageByCode): AlertCandidate => {
  const outfits = usage.get(row.code);
  const inPublished = countPublished(outfits) > 0;
  const severity: AlertSeverity = level === 'out' ? (inPublished ? 'critical' : 'warning') : inPublished ? 'warning' : 'info';
  return {
    type: level === 'out' ? 'stock-out' : 'stock-low',
    severity,
    subject: subjectOf(row),
    message: level === 'out' ? 'Hết hàng' : `Sắp hết hàng (còn ${row.stock})`,
    ...(inPublished ? { hint: 'Sản phẩm đang nằm trong outfit đã đăng' } : {}),
    details: { stock: row.stock, outfits: outfitDetails(outfits) },
  };
};

/** Rows that raise a price alert: the move reaches the configured percentage in either direction. */
export const priceAlertRows = (rows: readonly DailyReportRowDto[], settings: Pick<AlertSettings, 'priceChangeAlertPercent'>): DailyReportRowDto[] =>
  rows.filter((row) => row.priceChangePercent !== undefined && Math.abs(row.priceChangePercent) >= settings.priceChangeAlertPercent);

export const stockAlertRows = (rows: readonly DailyReportRowDto[], settings: Pick<AlertSettings, 'lowStockThreshold'>): { row: DailyReportRowDto; level: 'out' | 'low' }[] =>
  rows.flatMap((row) => {
    const level = stockLevel(row.stock, row.stockVirtual, settings);
    return level === 'out' || level === 'low' ? [{ row, level }] : [];
  });

export const buildStockPriceCandidates = (
  date: string,
  rows: readonly DailyReportRowDto[],
  settings: AlertSettings,
  usage: UsageByCode,
): { price: AlertCandidate[]; stock: AlertCandidate[] } => ({
  price: priceAlertRows(rows, settings).map((row) => priceCandidate(row, date, usage)),
  stock: stockAlertRows(rows, settings).map(({ row, level }) => stockCandidate(row, level, usage)),
});

/** Evaluates both scopes from the day's report rows; an alert closes once the next report no longer qualifies. */
export const reconcileStockPriceAlerts = async (date: string, rows: readonly DailyReportRowDto[], settings: AlertSettings, now: Date): Promise<void> => {
  const flagged = new Set([...priceAlertRows(rows, settings), ...stockAlertRows(rows, settings).map(({ row }) => row)].map((row) => row.code));
  const usage = await loadOutfitUsage([...flagged]);
  const { price, stock } = buildStockPriceCandidates(date, rows, settings, usage);
  await reconcileAlerts(PRICE_ALERT_SCOPE, price, now);
  await reconcileAlerts(STOCK_ALERT_SCOPE, stock, now);
};
