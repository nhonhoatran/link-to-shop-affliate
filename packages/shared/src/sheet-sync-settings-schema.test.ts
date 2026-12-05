import { describe, expect, it } from 'vitest';
import {
  adminSheetSyncSettingsSchema,
  DEFAULT_SHEET_SYNC_SETTINGS,
  resolveSheetSyncSettings,
  sheetSyncSettingsInputSchema,
} from './sheet-sync-settings-schema';

describe('sheet sync settings', () => {
  it('resolves to the documented defaults when nothing is stored', () => {
    for (const raw of [undefined, null, 'x', 5, [], {}]) expect(resolveSheetSyncSettings(raw)).toEqual(DEFAULT_SHEET_SYNC_SETTINGS);
    expect(DEFAULT_SHEET_SYNC_SETTINGS).toMatchObject({
      autoSyncEnabled: false, syncIntervalMinutes: 30, publishStatusWords: ['Đã đăng'], removedRowAction: 'draft',
      maxUnpublishPerRun: 3, maxImageFetchesPerRun: 20, imageRetryHours: 6, dailyReportEnabled: false, dailyReportHour: 7, healthCheckEnabled: true,
      healthCheckDelayMs: 1500, deadAfterFailedDays: 2, lowStockThreshold: 10, virtualStockThreshold: 1_000_000,
      virtualStockKeywords: ['số ảo'], priceChangeAlertPercent: 10, snapshotRetentionDays: 180,
      resolvedAlertRetentionDays: 90, syncRunRetentionDays: 30,
    });
    expect(adminSheetSyncSettingsSchema.safeParse(DEFAULT_SHEET_SYNC_SETTINGS).success).toBe(true);
  });

  it('keeps valid stored fields and falls back per field for broken ones without throwing', () => {
    const resolved = resolveSheetSyncSettings({
      autoSyncEnabled: true, syncIntervalMinutes: 2, publishStatusWords: [], removedRowAction: 'delete',
      dailyReportEnabled: 'yes', dailyReportHour: 9, lowStockThreshold: 'many', unknownField: 1,
    });
    expect(resolved).toEqual({ ...DEFAULT_SHEET_SYNC_SETTINGS, autoSyncEnabled: true, dailyReportHour: 9 });
    expect(resolveSheetSyncSettings({ dailyReportEnabled: true }).dailyReportEnabled).toBe(true);
  });

  it.each([
    ['syncIntervalMinutes', 4], ['syncIntervalMinutes', 1441], ['syncIntervalMinutes', 10.5],
    ['maxUnpublishPerRun', -1], ['maxUnpublishPerRun', 101], ['maxImageFetchesPerRun', 0], ['imageRetryHours', 0], ['imageRetryHours', 169],
    ['dailyReportHour', 24], ['healthCheckDelayMs', 199], ['deadAfterFailedDays', 8],
    ['lowStockThreshold', 1_000_001], ['virtualStockThreshold', 999], ['priceChangeAlertPercent', 0],
    ['snapshotRetentionDays', 6], ['resolvedAlertRetentionDays', 366], ['syncRunRetentionDays', 0],
    ['removedRowAction', 'delete'], ['autoSyncEnabled', 'yes'], ['dailyReportEnabled', 1],
  ])('rejects %s = %s', (field, value) => {
    expect(sheetSyncSettingsInputSchema.safeParse({ [field]: value }).success).toBe(false);
  });

  it('accepts the range edges', () => {
    expect(sheetSyncSettingsInputSchema.safeParse({
      syncIntervalMinutes: 5, maxUnpublishPerRun: 0, imageRetryHours: 168, dailyReportHour: 23, lowStockThreshold: 1_000_000,
      virtualStockThreshold: 1_000_000_000, virtualStockKeywords: [],
    }).success).toBe(true);
  });

  it('validates the status word lists', () => {
    const parse = (value: unknown) => sheetSyncSettingsInputSchema.safeParse(value).success;
    expect(parse({ publishStatusWords: ['Đã đăng', 'Live'] })).toBe(true);
    expect(parse({ publishStatusWords: [] })).toBe(false);
    expect(parse({ publishStatusWords: Array.from({ length: 11 }, (_, i) => `w${i}`) })).toBe(false);
    expect(parse({ publishStatusWords: ['x'.repeat(61)] })).toBe(false);
    expect(parse({ publishStatusWords: ['   '] })).toBe(false);
    expect(parse({ publishStatusWords: ['Đã đăng', ' ĐA DANG '] })).toBe(false);
    expect(parse({ virtualStockKeywords: ['số ảo', ' SO AO '] })).toBe(false);
    expect(parse({ virtualStockKeywords: Array.from({ length: 11 }, (_, i) => `k${i}`) })).toBe(false);
  });
});
