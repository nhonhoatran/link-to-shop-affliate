import {
  DEFAULT_GOOGLE_SHEET_COLLECTION_OUTFIT_RANGE,
  DEFAULT_GOOGLE_SHEET_COLLECTION_RANGE,
  DEFAULT_GOOGLE_SHEET_MAPPING_RANGE,
  DEFAULT_GOOGLE_SHEET_OUTFIT_RANGE,
  DEFAULT_GOOGLE_SHEET_PRODUCT_RANGE,
  isInternalHref,
  isSafeHref,
  tabTitleOfRange,
  type AdminGoogleSheetSettingsDto,
  type SyncTab,
} from '@under30ss/shared';
import { formatAdminDate } from '@/lib/format-admin-date';

const MINUTE_MS = 60_000;
const HOUR_MINUTES = 60;
const DAY_MINUTES = 24 * HOUR_MINUTES;

/** "vừa xong", "12 phút trước", "3 giờ trước", "2 ngày trước". */
export const formatAgo = (iso: string, now: Date): string => {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / MINUTE_MS);
  if (!Number.isFinite(minutes) || minutes < 1) return 'vừa xong';
  if (minutes < HOUR_MINUTES) return `${minutes} phút trước`;
  if (minutes < DAY_MINUTES) return `${Math.floor(minutes / HOUR_MINUTES)} giờ trước`;
  return `${Math.floor(minutes / DAY_MINUTES)} ngày trước`;
};

/**
 * Status strip only ("Đồng bộ lần cuối 10:30 (12 phút trước)"): time alone when the moment is today in the admin zone,
 * otherwise the shared admin date + time. Lists and tables use `formatAdminDate` directly.
 */
export const formatMoment = (iso: string, timeZone: string, now: Date): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const day = new Intl.DateTimeFormat('en-CA', { timeZone, dateStyle: 'short' });
  if (day.format(date) !== day.format(now)) return formatAdminDate(iso, timeZone, true);
  return new Intl.DateTimeFormat('vi-VN', { timeZone, timeStyle: 'short' }).format(date);
};

export const formatDuration = (startIso: string, endIso: string | undefined): string => {
  if (!endIso) return '';
  const seconds = Math.max(0, Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 1000));
  if (!Number.isFinite(seconds)) return '';
  if (seconds < HOUR_MINUTES) return `${seconds} giây`;
  const minutes = Math.floor(seconds / HOUR_MINUTES);
  const rest = seconds % HOUR_MINUTES;
  return rest > 0 ? `${minutes} phút ${rest} giây` : `${minutes} phút`;
};

export type SheetTabNames = Record<SyncTab, string>;

/** The Sheet's own tab titles as configured in Settings › Google Sheet (defaults when left empty). */
export const sheetTabNames = (googleSheet: AdminGoogleSheetSettingsDto | undefined): SheetTabNames => ({
  product: tabTitleOfRange(googleSheet?.productRange ?? DEFAULT_GOOGLE_SHEET_PRODUCT_RANGE),
  outfit: tabTitleOfRange(googleSheet?.outfitRange ?? DEFAULT_GOOGLE_SHEET_OUTFIT_RANGE),
  outfitProduct: tabTitleOfRange(googleSheet?.mappingRange ?? DEFAULT_GOOGLE_SHEET_MAPPING_RANGE),
  collection: tabTitleOfRange(googleSheet?.collectionRange ?? DEFAULT_GOOGLE_SHEET_COLLECTION_RANGE),
  collectionOutfit: tabTitleOfRange(googleSheet?.collectionOutfitRange ?? DEFAULT_GOOGLE_SHEET_COLLECTION_OUTFIT_RANGE),
});

/** Platform constraint: every Sheet link the API builds points at Google Sheets over https. */
const GOOGLE_SHEET_ORIGIN = 'https://docs.google.com';

export const googleSheetHref = (href: string | undefined): string | undefined => {
  if (!href || !isSafeHref(href)) return undefined;
  try {
    return new URL(href).origin === GOOGLE_SHEET_ORIGIN ? href : undefined;
  } catch {
    return undefined;
  }
};

export const adminInternalHref = (href: string | undefined): string | undefined =>
  href && isSafeHref(href) && isInternalHref(href) ? href : undefined;
