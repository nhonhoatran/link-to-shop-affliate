import {
  DEFAULT_HOME_MODE,
  type AdminGoogleSheetSettingsDto,
  DEFAULT_NEWSLETTER_CONSENT,
  DEFAULT_PRODUCT_IMAGE_SETTINGS,
  type AdminSettingsDto,
  type HomeMode,
  type ImageWithUrl,
  type ProductImageSettings,
  type SettingsInput,
} from '@under30ss/shared';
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
export const GOOGLE_SHEET_RANGE_KEYS = ['outfitRange', 'collectionRange', 'collectionOutfitRange'] as const;
export type GoogleSheetRangeKey = (typeof GOOGLE_SHEET_RANGE_KEYS)[number];

export interface GoogleSheetValues extends Record<GoogleSheetRangeKey, string> {
  spreadsheetId: string;
  posterFolderId: string;
  posterSubfolderName: string;
  /** A new key typed by the admin; empty keeps the saved one. */
  apiKey: string;
  /** Last characters of the saved key, null when none is saved. */
  apiKeyHint: string | null;
  removeApiKey: boolean;
}

export interface ProductImageValues {
  columnName: string;
  /** One host per line. */
  allowedHosts: string;
  jpegQuality: string;
  concurrency: string;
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
  productImages: ProductImageValues;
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
  posterFolderId: saved?.posterFolderId ?? '',
  posterSubfolderName: saved?.posterSubfolderName ?? '',
  apiKey: '',
  apiKeyHint: saved?.apiKeyHint ?? null,
  removeApiKey: false,
});

const fromProductImages = (saved: ProductImageSettings = DEFAULT_PRODUCT_IMAGE_SETTINGS): ProductImageValues => ({
  columnName: saved.columnName,
  allowedHosts: saved.allowedHosts.join('\n'),
  jpegQuality: String(saved.jpegQuality),
  concurrency: String(saved.concurrency),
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
    productImages: fromProductImages(initial.productImages),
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
  ...optionalText('posterFolderId', sheet.posterFolderId),
  ...optionalText('posterSubfolderName', sheet.posterSubfolderName),
  ...(sheet.removeApiKey ? { apiKey: null } : optionalText('apiKey', sheet.apiKey)),
});

// A pasted image link counts as its host.
const toHost = (entry: string): string => entry.replace(/^https?:\/\//i, '').replace(/\/.*$/, '');

const toProductImagesInput = (values: ProductImageValues): ProductImageSettings => ({
  columnName: values.columnName.trim() || DEFAULT_PRODUCT_IMAGE_SETTINGS.columnName,
  allowedHosts: [...new Set(values.allowedHosts.split(/[\s,;]+/).filter(Boolean).map(toHost))],
  jpegQuality: parseOptional(values.jpegQuality) ?? DEFAULT_PRODUCT_IMAGE_SETTINGS.jpegQuality,
  concurrency: parseOptional(values.concurrency) ?? DEFAULT_PRODUCT_IMAGE_SETTINGS.concurrency,
});

/** Always sends every key: PUT replaces the whole document, so an omitted key would be wiped. */
export function toSettingsInput(state: SettingsFormState): SettingsInput {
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
    productImages: toProductImagesInput(state.productImages),
  };
  return input;
}
