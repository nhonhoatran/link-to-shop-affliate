import type { FieldErrors } from '../validation-messages';

export const SETTINGS_TABS = [
  { id: 'general', label: 'Chung' },
  { id: 'display', label: 'Hiển thị' },
  { id: 'newsletter', label: 'Bản tin' },
  { id: 'footer', label: 'Chân trang' },
  { id: 'google', label: 'Google Sheet' },
  { id: 'automation', label: 'Tự động & cảnh báo' },
  { id: 'ai', label: 'AI' },
] as const;

export type SettingsTabId = (typeof SETTINGS_TABS)[number]['id'];

export const DEFAULT_SETTINGS_TAB: SettingsTabId = 'general';

const isSettingsTab = (value: unknown): value is SettingsTabId => SETTINGS_TABS.some((tab) => tab.id === value);

/** The `?tab=` value of the settings URL; anything unknown opens the first tab. */
export const parseSettingsTab = (value: string | string[] | undefined): SettingsTabId =>
  isSettingsTab(value) ? value : DEFAULT_SETTINGS_TAB;

const DISPLAY_KEYS = new Set(['homeMode', 'looksPageSize', 'relatedOutfitsCount', 'collectionsNavEnabled', 'collectionsLabel']);

/** Which tab shows the field behind an error key (`announcement.text`, `footer.columns.0.title`, ...). */
export const tabOfSettingsErrorKey = (key: string): SettingsTabId => {
  const root = key.split('.')[0] ?? '';
  if (root === 'announcement' || DISPLAY_KEYS.has(root)) return 'display';
  if (root === 'newsletterConsent') return 'newsletter';
  if (root === 'footer' || root === 'columns' || root === 'social') return 'footer';
  if (root === 'googleSheet') return 'google';
  if (root === 'sheetSync') return 'automation';
  if (root === 'ai') return 'ai';
  return 'general';
};

export const settingsTabsWithErrors = (errors: FieldErrors): Set<SettingsTabId> => new Set(Object.keys(errors).map(tabOfSettingsErrorKey));

export const firstSettingsTabWithError = (tabs: ReadonlySet<SettingsTabId>): SettingsTabId | null =>
  SETTINGS_TABS.find((tab) => tabs.has(tab.id))?.id ?? null;
