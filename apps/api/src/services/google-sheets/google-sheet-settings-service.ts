import {
  DEFAULT_GOOGLE_SHEET_MAPPING_RANGE,
  DEFAULT_GOOGLE_SHEET_PRODUCT_RANGE,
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
}

export const toAdminGoogleSheet = (stored: StoredGoogleSheet): AdminGoogleSheetSettingsDto => ({
  ...(stored?.spreadsheetId ? { spreadsheetId: stored.spreadsheetId } : {}),
  ...(stored?.productRange ? { productRange: stored.productRange } : {}),
  ...(stored?.mappingRange ? { mappingRange: stored.mappingRange } : {}),
  apiKeyHint: stored?.apiKey ? stored.apiKey.slice(-GOOGLE_API_KEY_HINT_LENGTH) : null,
});

/** Dotted $set/$unset paths: an absent field is cleared, except apiKey, which is kept unless it is null. */
export const toGoogleSheetUpdate = (input: GoogleSheetSettingsInput): { set: Record<string, string>; unset: Record<string, 1> } => {
  const set: Record<string, string> = {};
  const unset: Record<string, 1> = {};
  for (const field of ['spreadsheetId', 'productRange', 'mappingRange'] as const) {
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
  };
};
