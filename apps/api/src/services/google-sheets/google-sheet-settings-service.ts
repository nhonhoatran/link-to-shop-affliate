import {
  DEFAULT_GOOGLE_SHEET_COLLECTION_OUTFIT_RANGE,
  DEFAULT_GOOGLE_SHEET_COLLECTION_RANGE,
  DEFAULT_GOOGLE_SHEET_MAPPING_RANGE,
  DEFAULT_GOOGLE_SHEET_OUTFIT_RANGE,
  DEFAULT_GOOGLE_SHEET_PRODUCT_RANGE,
  DEFAULT_POSTER_SUBFOLDER_NAME,
  GOOGLE_API_KEY_HINT_LENGTH,
  type AdminGoogleSheetSettingsDto,
  type GoogleSheetSettingsInput,
} from '@under30ss/shared';
import { SettingsModel, type SettingsDoc } from '../../models/settings-model';
import type { GoogleSheetsConfig } from './google-sheets-client';

type StoredGoogleSheet = SettingsDoc['googleSheet'];

export interface GoogleSheetSettings {
  /** Null when the Sheet ID or the API key is missing: direct sync is off. */
  config: GoogleSheetsConfig | null;
  productRange: string;
  mappingRange: string;
  outfitRange: string;
  collectionRange: string;
  collectionOutfitRange: string;
  /** Absent when no poster folder is configured. */
  posters?: { folderId: string; subfolderName: string };
}

const OPTIONAL_FIELDS = ['outfitRange', 'collectionRange', 'collectionOutfitRange', 'posterFolderId', 'posterSubfolderName'] as const;

export const toAdminGoogleSheet = (stored: StoredGoogleSheet): AdminGoogleSheetSettingsDto => ({
  ...(stored?.spreadsheetId ? { spreadsheetId: stored.spreadsheetId } : {}),
  ...Object.fromEntries(OPTIONAL_FIELDS.flatMap((field) => (stored?.[field] ? [[field, stored[field]]] : []))),
  apiKeyHint: stored?.apiKey ? stored.apiKey.slice(-GOOGLE_API_KEY_HINT_LENGTH) : null,
});

/** Dotted $set/$unset paths: an absent field is cleared, except apiKey, which is kept unless it is null. */
export const toGoogleSheetUpdate = (input: GoogleSheetSettingsInput): { set: Record<string, string>; unset: Record<string, 1> } => {
  const set: Record<string, string> = {};
  const unset: Record<string, 1> = {};
  for (const field of ['spreadsheetId', ...OPTIONAL_FIELDS] as const) {
    const value = input[field];
    if (value === undefined) unset[`googleSheet.${field}`] = 1;
    else set[`googleSheet.${field}`] = value;
  }
  if (input.apiKey === null) unset['googleSheet.apiKey'] = 1;
  else if (input.apiKey !== undefined) set['googleSheet.apiKey'] = input.apiKey;
  return { set, unset };
};

export const loadGoogleSheetSettings = async (): Promise<GoogleSheetSettings> => {
  const stored = (await SettingsModel.findOne({ singleton: 'site' }, { googleSheet: 1 }).lean<Pick<SettingsDoc, 'googleSheet'>>())?.googleSheet;
  return {
    config: stored?.spreadsheetId && stored.apiKey ? { spreadsheetId: stored.spreadsheetId, apiKey: stored.apiKey } : null,
    productRange: stored?.productRange || DEFAULT_GOOGLE_SHEET_PRODUCT_RANGE,
    mappingRange: stored?.mappingRange || DEFAULT_GOOGLE_SHEET_MAPPING_RANGE,
    outfitRange: stored?.outfitRange || DEFAULT_GOOGLE_SHEET_OUTFIT_RANGE,
    collectionRange: stored?.collectionRange || DEFAULT_GOOGLE_SHEET_COLLECTION_RANGE,
    collectionOutfitRange: stored?.collectionOutfitRange || DEFAULT_GOOGLE_SHEET_COLLECTION_OUTFIT_RANGE,
    ...(stored?.posterFolderId
      ? { posters: { folderId: stored.posterFolderId, subfolderName: stored.posterSubfolderName || DEFAULT_POSTER_SUBFOLDER_NAME } }
      : {}),
  };
};

export const NOT_CONFIGURED_MESSAGE = 'Chưa cấu hình đồng bộ Google Sheet — vào Cài đặt > Đồng bộ Google Sheet để nhập link Sheet và API key';
