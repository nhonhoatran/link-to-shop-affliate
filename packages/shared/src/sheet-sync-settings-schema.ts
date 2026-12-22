import { z } from 'zod';
import { normalizeStatusWord } from './sheet-status-words';

const int = (min: number, max: number) => z.number().int().min(min).max(max);
const word = z.string().trim().min(1).max(60).refine((value) => normalizeStatusWord(value) !== '', 'Cannot be blank');

const isDistinct = (words: string[]): boolean => new Set(words.map(normalizeStatusWord)).size === words.length;

/** Most words a status/keyword list may hold; the settings form reads it so it never drifts from the API. */
export const SHEET_SYNC_MAX_WORDS = 10;

const publishStatusWordsSchema = z.array(word).min(1).max(SHEET_SYNC_MAX_WORDS).refine(isDistinct, 'Each status word must be different');

export const REMOVED_ROW_ACTIONS = ['draft', 'keep'] as const;
export type RemovedRowAction = (typeof REMOVED_ROW_ACTIONS)[number];

// The ranges are technical ceilings; every value is editable in Settings › Tự động & cảnh báo.
const FIELDS = {
  autoSyncEnabled: z.boolean(),
  syncIntervalMinutes: int(5, 1440),
  publishStatusWords: publishStatusWordsSchema,
  publishCollectionsOnSync: z.boolean(),
  removedRowAction: z.enum(REMOVED_ROW_ACTIONS),
  maxUnpublishPerRun: int(0, 100),
  maxImageFetchesPerRun: int(1, 100),
  imageRetryHours: int(1, 168),
  dailyReportEnabled: z.boolean(),
  dailyReportHour: int(0, 23),
  healthCheckEnabled: z.boolean(),
  healthCheckDelayMs: int(200, 10_000),
  deadAfterFailedDays: int(1, 7),
  lowStockThreshold: int(0, 1_000_000),
  virtualStockThreshold: int(1000, 1_000_000_000),
  virtualStockKeywords: z.array(word).max(SHEET_SYNC_MAX_WORDS).refine(isDistinct, 'Each keyword must be different'),
  priceChangeAlertPercent: int(1, 100),
  snapshotRetentionDays: int(7, 730),
  resolvedAlertRetentionDays: int(7, 365),
  syncRunRetentionDays: int(1, 365),
};

export type SheetSyncSettings = { [K in keyof typeof FIELDS]: z.infer<(typeof FIELDS)[K]> };

export const DEFAULT_SHEET_SYNC_SETTINGS: SheetSyncSettings = {
  autoSyncEnabled: false,
  syncIntervalMinutes: 30,
  publishStatusWords: ['Đã đăng'],
  publishCollectionsOnSync: true,
  removedRowAction: 'draft',
  maxUnpublishPerRun: 3,
  maxImageFetchesPerRun: 20,
  imageRetryHours: 6,
  dailyReportEnabled: false,
  dailyReportHour: 7,
  healthCheckEnabled: true,
  healthCheckDelayMs: 1500,
  deadAfterFailedDays: 2,
  lowStockThreshold: 10,
  virtualStockThreshold: 1_000_000,
  virtualStockKeywords: ['số ảo'],
  priceChangeAlertPercent: 10,
  snapshotRetentionDays: 180,
  resolvedAlertRetentionDays: 90,
  syncRunRetentionDays: 30,
};

// Absent field = its default; an absent `sheetSync` in the settings payload leaves the saved values untouched.
export const sheetSyncSettingsInputSchema = z.object(FIELDS).partial();
export const adminSheetSyncSettingsSchema = z.object(FIELDS);

export type SheetSyncSettingsInput = z.infer<typeof sheetSyncSettingsInputSchema>;

/** Reads stored (untrusted) values field by field: an invalid or missing one falls back to its default, never throws. */
export const resolveSheetSyncSettings = (raw: unknown): SheetSyncSettings => {
  const source = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const resolved: Record<string, unknown> = { ...DEFAULT_SHEET_SYNC_SETTINGS };
  for (const [key, schema] of Object.entries(FIELDS)) {
    const parsed = schema.safeParse(source[key]);
    if (parsed.success) resolved[key] = parsed.data;
  }
  return resolved as SheetSyncSettings;
};
