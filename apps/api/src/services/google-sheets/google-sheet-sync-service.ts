import type { GoogleSheetSyncStatus, SheetImportResult } from '@under30ss/shared';
import type { Env } from '../../config/env-config';
import type { AppContext } from '../../lib/app-context';
import { conflict } from '../../lib/app-error';
import { importMappingSheet } from '../sheet-import/mapping-sheet-import-service';
import { importProductSheet } from '../sheet-import/product-sheet-import-service';
import { createGoogleSheetsClient, getGoogleSheetsConfig, type GoogleSheetsClient } from './google-sheets-client';

const NOT_CONFIGURED = 'Chưa cấu hình đồng bộ Google Sheet (cần GOOGLE_SHEETS_SPREADSHEET_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY)';

export const getGoogleSyncStatus = (env: Env): GoogleSheetSyncStatus => ({
  configured: getGoogleSheetsConfig(env) !== null,
  productRange: env.GOOGLE_SHEETS_PRODUCT_RANGE,
  mappingRange: env.GOOGLE_SHEETS_MAPPING_RANGE,
});

/** One client (and its token cache) per app; throws a 409 when Google sync is not configured. */
export const createGoogleSheetsProvider = (ctx: Pick<AppContext, 'env' | 'io'>): (() => GoogleSheetsClient) => {
  let client: GoogleSheetsClient | undefined;
  return () => {
    if (client) return client;
    const config = getGoogleSheetsConfig(ctx.env);
    if (!config) throw conflict(NOT_CONFIGURED);
    client = createGoogleSheetsClient(config, ctx.io);
    return client;
  };
};

export const syncProductsFromGoogle = async (
  client: GoogleSheetsClient,
  env: Env,
  apply: boolean,
  revalidate: AppContext['revalidate'],
): Promise<SheetImportResult> => importProductSheet(await client.readRange(env.GOOGLE_SHEETS_PRODUCT_RANGE), apply, revalidate);

export const syncMappingFromGoogle = async (
  client: GoogleSheetsClient,
  outfitNumber: number,
  apply: boolean,
  ctx: Pick<AppContext, 'env' | 'storage' | 'revalidate'>,
): Promise<SheetImportResult> =>
  // The whole tab holds every outfit, so the outfit-number column is required to tell them apart.
  importMappingSheet(await client.readRange(ctx.env.GOOGLE_SHEETS_MAPPING_RANGE), outfitNumber, apply, ctx, { requireOutfitColumn: true });
