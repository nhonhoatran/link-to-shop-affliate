import { Schema, model } from 'mongoose';
import { HOME_MODES, type AnnouncementInput, type FooterInput, type HomeMode, type ImageRef, type NewsletterConsentInput, type SheetSyncSettingsInput } from '@under30ss/shared';

export interface SettingsDoc {
  singleton: 'site';
  siteName: string;
  ga4MeasurementId?: string;
  contactEmail?: string;
  contactPhone?: string;
  seoTitle: string;
  seoDescription: string;
  ogImage?: ImageRef;
  uploadMaxMb?: number;
  looksPageSize?: number;
  relatedOutfitsCount?: number;
  collectionsNavEnabled?: boolean;
  collectionsLabel?: string;
  homeMode?: HomeMode;
  footer?: FooterInput;
  announcement?: AnnouncementInput;
  newsletterConsent?: NewsletterConsentInput;
  /** Bumped by the API when the sentence or link changes; never taken from the request. */
  newsletterConsentVersion?: number;
  /** apiKey is write-only: admin DTOs carry only its last characters. */
  googleSheet?: {
    spreadsheetId?: string;
    apiKey?: string;
    productRange?: string;
    mappingRange?: string;
    outfitRange?: string;
    collectionRange?: string;
    collectionOutfitRange?: string;
    posterFolderId?: string;
    posterSubfolderName?: string;
  };
  /** Raw stored value: re-parsed through aiSettingsInputSchema on every read. provider.apiKey is write-only. */
  ai?: unknown;
  /** Partial values as saved; parsed with defaults on every read (resolveSheetSyncSettings). */
  sheetSync?: SheetSyncSettingsInput;
  /** Raw stored value: read through resolveProductImageSettings. */
  productImages?: unknown;
  /** Google sign-in used to upload product images; secrets are sealed (lib/secret-box) and never leave the API. */
  productImageDrive?: {
    clientId?: string;
    clientSecret?: string;
    refreshToken?: string;
    folderId?: string;
    folderName?: string;
    needsReconnect?: boolean;
    /** Client being connected; replaces the working one only once Google has accepted it. */
    pending?: { clientId: string; clientSecret: string };
  };
  updatedAt: Date;
}

const settingsSchema = new Schema<SettingsDoc>(
  {
    singleton: { type: String, enum: ['site'], default: 'site', unique: true },
    siteName: { type: String, required: true },
    ga4MeasurementId: String,
    contactEmail: String,
    contactPhone: String,
    seoTitle: { type: String, required: true },
    seoDescription: { type: String, default: '' },
    ogImage: new Schema<ImageRef>(
      { key: String, width: Number, height: Number },
      { _id: false },
    ),
    uploadMaxMb: Number,
    looksPageSize: Number,
    relatedOutfitsCount: Number,
    collectionsNavEnabled: Boolean,
    collectionsLabel: String,
    homeMode: { type: String, enum: HOME_MODES },
    // Validated by the shared zod schemas before every write.
    footer: Schema.Types.Mixed,
    announcement: Schema.Types.Mixed,
    newsletterConsent: Schema.Types.Mixed,
    newsletterConsentVersion: Number,
    ai: Schema.Types.Mixed,
    googleSheet: new Schema(
      {
        spreadsheetId: String,
        apiKey: String,
        productRange: String,
        mappingRange: String,
        outfitRange: String,
        collectionRange: String,
        collectionOutfitRange: String,
        posterFolderId: String,
        posterSubfolderName: String,
      },
      { _id: false },
    ),
    // Validated by the shared zod schema before every write.
    sheetSync: Schema.Types.Mixed,
    productImages: Schema.Types.Mixed,
    productImageDrive: Schema.Types.Mixed,
  },
  { timestamps: { createdAt: false, updatedAt: true } },
);

export const SettingsModel = model<SettingsDoc>('Settings', settingsSchema);
