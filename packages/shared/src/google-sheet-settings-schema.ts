import { z } from 'zod';

export const DEFAULT_GOOGLE_SHEET_PRODUCT_RANGE = '0. product';
export const DEFAULT_GOOGLE_SHEET_MAPPING_RANGE = '2. outfit_product';
export const DEFAULT_GOOGLE_SHEET_OUTFIT_RANGE = '1. outfit';
export const DEFAULT_GOOGLE_SHEET_COLLECTION_RANGE = '3. collection';
export const DEFAULT_GOOGLE_SHEET_COLLECTION_OUTFIT_RANGE = '4. collection_outfit';
export const DEFAULT_POSTER_SUBFOLDER_NAME = 'tiktok';
export const MAX_GOOGLE_SHEET_RANGE_LENGTH = 100;
export const GOOGLE_API_KEY_HINT_LENGTH = 4;

/** Tab title of a configured range: "0. product", "'0. product'!A1:Z" and "Tab!A:Z" all name their tab. */
export const tabTitleOfRange = (range: string): string => {
  const head = (range.includes('!') ? range.slice(0, range.lastIndexOf('!')) : range).trim();
  return head.length >= 2 && head.startsWith("'") && head.endsWith("'") ? head.slice(1, -1).replace(/''/g, "'") : head;
};

const SHEET_URL_ID = /\/spreadsheets\/d\/([A-Za-z0-9_-]+)/;

/** Takes the ID out of a pasted Sheet link ("…/spreadsheets/d/<ID>/edit#gid=0"); a bare ID passes unchanged. */
export const extractSpreadsheetId = (value: string): string => SHEET_URL_ID.exec(value)?.[1] ?? value.trim();

const DRIVE_FOLDER_URL_ID = /\/folders\/([A-Za-z0-9_-]+)/;

/** Takes the ID out of a pasted Drive folder link; a bare ID passes unchanged. */
export const extractDriveFolderId = (value: string): string => DRIVE_FOLDER_URL_ID.exec(value)?.[1] ?? value.trim();

const driveFolderIdSchema = z.preprocess(
  (value) => (typeof value === 'string' ? extractDriveFolderId(value) : value),
  z.string().regex(/^[A-Za-z0-9_-]{20,100}$/, 'Paste the Drive folder link or its ID'),
);
const spreadsheetIdSchema = z.preprocess(
  (value) => (typeof value === 'string' ? extractSpreadsheetId(value) : value),
  z.string().regex(/^[A-Za-z0-9_-]{20,100}$/, 'Paste the Sheet link or its ID'),
);
const apiKeySchema = z.string().trim().regex(/^[A-Za-z0-9_-]{20,100}$/, 'Not a Google API key');
const rangeSchema = z.string().trim().min(1).max(MAX_GOOGLE_SHEET_RANGE_LENGTH);

export const googleSheetSettingsInputSchema = z.object({
  // Absent = direct sync is off.
  spreadsheetId: spreadsheetIdSchema.optional(),
  // Absent = the DEFAULT_GOOGLE_SHEET_* tab names.
  outfitRange: rangeSchema.optional(),
  collectionRange: rangeSchema.optional(),
  collectionOutfitRange: rangeSchema.optional(),
  /** Drive folder holding one subfolder per outfit ("#18"). Absent = no poster images are taken from Drive. */
  posterFolderId: driveFolderIdSchema.optional(),
  /** Text the poster subfolder's name contains ("2.tiktok"). Absent = DEFAULT_POSTER_SUBFOLDER_NAME. */
  posterSubfolderName: rangeSchema.optional(),
  // Write-only: absent keeps the saved key, null removes it. The API never sends a key back.
  apiKey: apiKeySchema.nullable().optional(),
});

export const adminGoogleSheetSettingsSchema = googleSheetSettingsInputSchema.omit({ apiKey: true }).extend({
  /** Last characters of the saved key, so the admin can tell which one is in use; null when none is saved. */
  apiKeyHint: z.string().nullable(),
});

export type GoogleSheetSettingsInput = z.infer<typeof googleSheetSettingsInputSchema>;
export type AdminGoogleSheetSettingsDto = z.infer<typeof adminGoogleSheetSettingsSchema>;
