import {
  DEFAULT_HOME_MODE,
  type AdminGoogleSheetSettingsDto,
  DEFAULT_NEWSLETTER_CONSENT,
  type AdminSettingsDto,
  type HomeMode,
  type ImageWithUrl,
  type SettingsInput,
} from '@under30ss/shared';
import { fromAdminAi, toAiInput, type AiValues } from './settings-ai-form-state';
import { fromAdminSheetSync, toSheetSyncInput, type SheetSyncValues } from './settings-automation-form-state';
import { parseAdminIntegerInput } from '@/lib/parse-admin-integer-input';

export interface LinkRow {
  key: number;
  label: string;
  href: string;
}

export interface FooterColumnRow {
  key: number;
  title: string;
  links: LinkRow[];
}

export interface AnnouncementValues {
  enabled: boolean;
  text: string;
  linkLabel: string;
  href: string;
}

export interface NewsletterConsentValues {
  /** Off omits the sentence from the PUT, which hides the signup form on the homepage. */
  enabled: boolean;
  text: string;
  privacyHref: string;
  privacyLabel: string;
}

// In the order of the tabs in the Sheet.
export const GOOGLE_SHEET_RANGE_KEYS = ['productRange', 'outfitRange', 'mappingRange', 'collectionRange', 'collectionOutfitRange'] as const;
export type GoogleSheetRangeKey = (typeof GOOGLE_SHEET_RANGE_KEYS)[number];

export interface GoogleSheetValues extends Record<GoogleSheetRangeKey, string> {
  spreadsheetId: string;
  /** A new key typed by the admin; empty keeps the saved one. */
  apiKey: string;
  /** Last characters of the saved key, null when none is saved. */
  apiKeyHint: string | null;
  removeApiKey: boolean;
}

export interface SettingsFormState {
  siteName: string;
  ga4MeasurementId: string;
  contactEmail: string;
  contactPhone: string;
  seoTitle: string;
  seoDescription: string;
  uploadMaxMb: string;
  looksPageSize: string;
  relatedOutfitsCount: string;
  homeMode: HomeMode;
  ogImage: ImageWithUrl | undefined;
  collectionsNavEnabled: boolean;
  collectionsLabel: string;
  announcement: AnnouncementValues;
  newsletterConsent: NewsletterConsentValues;
  columns: FooterColumnRow[];
  social: LinkRow[];
  googleSheet: GoogleSheetValues;
  ai: AiValues;
  sheetSync: SheetSyncValues;
}

// React keys only: never rendered, so values need not match between server and client.
let nextKey = 0;
export const newRowKey = (): number => ++nextKey;

export const emptyLink = (): LinkRow => ({ key: newRowKey(), label: '', href: '' });
export const emptyColumn = (): FooterColumnRow => ({ key: newRowKey(), title: '', links: [emptyLink()] });

const toRow = (link: { label: string; href: string }): LinkRow => ({ key: newRowKey(), ...link });

export const fromGoogleSheet = (saved: AdminGoogleSheetSettingsDto | undefined): GoogleSheetValues => ({
  spreadsheetId: saved?.spreadsheetId ?? '',
  ...(Object.fromEntries(GOOGLE_SHEET_RANGE_KEYS.map((key) => [key, saved?.[key] ?? ''])) as Record<GoogleSheetRangeKey, string>),
  apiKey: '',
  apiKeyHint: saved?.apiKeyHint ?? null,
  removeApiKey: false,
});

export function fromAdminSettings(initial: AdminSettingsDto): SettingsFormState {
  return {
    siteName: initial.siteName,
    ga4MeasurementId: initial.ga4MeasurementId ?? '',
    contactEmail: initial.contactEmail ?? '',
    contactPhone: initial.contactPhone ?? '',
    seoTitle: initial.seoTitle,
    seoDescription: initial.seoDescription,
    uploadMaxMb: initial.uploadMaxMb?.toString() ?? '',
    looksPageSize: initial.looksPageSize?.toString() ?? '',
    relatedOutfitsCount: initial.relatedOutfitsCount?.toString() ?? '',
    homeMode: initial.homeMode ?? DEFAULT_HOME_MODE,
    ogImage: initial.ogImage,
    collectionsNavEnabled: initial.collectionsNavEnabled ?? true,
    collectionsLabel: initial.collectionsLabel ?? '',
    announcement: {
      enabled: initial.announcement?.enabled ?? false,
      text: initial.announcement?.text ?? '',
      linkLabel: initial.announcement?.linkLabel ?? '',
      href: initial.announcement?.href ?? '',
    },
    // Pre-filled with the default sentence until one has been saved.
    newsletterConsent: {
      enabled: initial.newsletterConsent !== undefined,
      text: initial.newsletterConsent?.text ?? DEFAULT_NEWSLETTER_CONSENT.text,
      privacyHref: initial.newsletterConsent?.privacyHref ?? '',
      privacyLabel: initial.newsletterConsent?.privacyLabel ?? '',
    },
    columns: (initial.footer?.columns ?? []).map((column) => ({
      key: newRowKey(),
      title: column.title,
      links: column.links.map(toRow),
    })),
    social: (initial.footer?.social ?? []).map(toRow),
    googleSheet: fromGoogleSheet(initial.googleSheet),
    ai: fromAdminAi(initial.ai),
    sheetSync: fromAdminSheetSync(initial.sheetSync),
  };
}

// Blank uses the server default; text that is not a whole number becomes NaN so the schema flags the field.
const parseOptional = (value: string): number | undefined => {
  const parsed = parseAdminIntegerInput(value);
  if (parsed === null) return undefined;
  return parsed === 'invalid' ? Number.NaN : parsed;
};

const link = ({ label, href }: LinkRow) => ({ label: label.trim(), href: href.trim() });

const optionalText = <K extends string>(name: K, value: string): Partial<Record<K, string>> =>
  (value.trim() === '' ? {} : { [name]: value.trim() }) as Partial<Record<K, string>>;

// The key is write-only: sent only when typed (replace) or removed (null); otherwise the saved one is kept.
// Every non-blank tab name is sent: the API clears a name left out, so a blank one falls back to its default.
const toGoogleSheetInput = (sheet: GoogleSheetValues) => ({
  ...optionalText('spreadsheetId', sheet.spreadsheetId),
  ...(Object.assign({}, ...GOOGLE_SHEET_RANGE_KEYS.map((key) => optionalText(key, sheet[key]))) as Partial<Record<GoogleSheetRangeKey, string>>),
  ...(sheet.removeApiKey ? { apiKey: null } : optionalText('apiKey', sheet.apiKey)),
});

/** Always sends every key: PUT replaces the whole document, so an omitted key would be wiped. */
export function toSettingsInput(state: SettingsFormState): unknown {
  const { announcement } = state;
  const uploadMaxMb = parseOptional(state.uploadMaxMb);
  const looksPageSize = parseOptional(state.looksPageSize);
  const relatedOutfitsCount = parseOptional(state.relatedOutfitsCount);
  const collectionsLabel = state.collectionsLabel.trim();
  const linkLabel = announcement.linkLabel.trim();
  const href = announcement.href.trim();
  const consent = state.newsletterConsent;
  const privacyHref = consent.privacyHref.trim();
  const privacyLabel = consent.privacyLabel.trim();
  const input: SettingsInput = {
    siteName: state.siteName,
    ga4MeasurementId: state.ga4MeasurementId.trim() || undefined,
    contactEmail: state.contactEmail.trim(),
    contactPhone: state.contactPhone.trim(),
    seoTitle: state.seoTitle,
    seoDescription: state.seoDescription,
    ...(state.ogImage
      ? { ogImage: { key: state.ogImage.key, width: state.ogImage.width, height: state.ogImage.height } }
      : {}),
    ...(uploadMaxMb === undefined ? {} : { uploadMaxMb }),
    ...(looksPageSize === undefined ? {} : { looksPageSize }),
    ...(relatedOutfitsCount === undefined ? {} : { relatedOutfitsCount }),
    homeMode: state.homeMode,
    collectionsNavEnabled: state.collectionsNavEnabled,
    ...(collectionsLabel === '' ? {} : { collectionsLabel }),
    footer: {
      columns: state.columns.map((column) => ({ title: column.title.trim(), links: column.links.map(link) })),
      social: state.social.map(link),
    },
    ...(consent.enabled
      ? {
          newsletterConsent: {
            text: consent.text,
            ...(privacyHref === '' ? {} : { privacyHref }),
            ...(privacyLabel === '' ? {} : { privacyLabel }),
          },
        }
      : {}),
    announcement: {
      enabled: announcement.enabled,
      text: announcement.text,
      ...(linkLabel === '' ? {} : { linkLabel }),
      ...(href === '' ? {} : { href }),
    },
    googleSheet: toGoogleSheetInput(state.googleSheet),
    ai: toAiInput(state.ai),
    sheetSync: toSheetSyncInput(state.sheetSync),
  };
  return input;
}
