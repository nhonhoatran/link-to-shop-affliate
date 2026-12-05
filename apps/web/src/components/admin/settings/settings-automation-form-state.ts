import {
  DEFAULT_SHEET_SYNC_SETTINGS,
  type RemovedRowAction,
  type SheetSyncSettings,
  type SheetSyncSettingsInput,
} from '@under30ss/shared';
import { parseAdminIntegerInput } from '@/lib/parse-admin-integer-input';
import { formatNumber, SHEET_SYNC_NUMBER_KEYS, type SheetSyncNumberKey } from './settings-automation-copy';

export interface WordRow {
  key: number;
  value: string;
}

export interface SheetSyncValues {
  autoSyncEnabled: boolean;
  dailyReportEnabled: boolean;
  healthCheckEnabled: boolean;
  removedRowAction: RemovedRowAction;
  publishStatusWords: WordRow[];
  virtualStockKeywords: WordRow[];
  /** Typed text; blank is left out so the server falls back to the default. */
  numbers: Record<SheetSyncNumberKey, string>;
}

// React keys only, never rendered.
let nextWordKey = 0;
export const newWordRow = (value = ''): WordRow => ({ key: ++nextWordKey, value });

export const fromAdminSheetSync = (saved: SheetSyncSettings | undefined): SheetSyncValues => {
  const settings = saved ?? DEFAULT_SHEET_SYNC_SETTINGS;
  return {
    autoSyncEnabled: settings.autoSyncEnabled,
    dailyReportEnabled: settings.dailyReportEnabled,
    healthCheckEnabled: settings.healthCheckEnabled,
    removedRowAction: settings.removedRowAction,
    publishStatusWords: settings.publishStatusWords.map((word) => newWordRow(word)),
    virtualStockKeywords: settings.virtualStockKeywords.map((word) => newWordRow(word)),
    numbers: Object.fromEntries(SHEET_SYNC_NUMBER_KEYS.map((key) => [key, formatNumber(settings[key])])) as Record<SheetSyncNumberKey, string>,
  };
};

// Rows are kept (blank ones included) so a field error index points at the same row on screen.
const toWords = (rows: WordRow[]): string[] => rows.map((row) => row.value.trim());

// Blank is left out (server default); 'invalid' becomes NaN so the shared schema flags the field and blocks the save.
const toNumberEntries = (numbers: SheetSyncValues['numbers']): [SheetSyncNumberKey, number][] =>
  SHEET_SYNC_NUMBER_KEYS.flatMap((key) => {
    const parsed = parseAdminIntegerInput(numbers[key]);
    if (parsed === null) return [];
    return [[key, parsed === 'invalid' ? Number.NaN : parsed]];
  });

export const toSheetSyncInput = (values: SheetSyncValues): SheetSyncSettingsInput => ({
  autoSyncEnabled: values.autoSyncEnabled,
  dailyReportEnabled: values.dailyReportEnabled,
  healthCheckEnabled: values.healthCheckEnabled,
  removedRowAction: values.removedRowAction,
  publishStatusWords: toWords(values.publishStatusWords),
  virtualStockKeywords: toWords(values.virtualStockKeywords),
  ...Object.fromEntries(toNumberEntries(values.numbers)),
});
