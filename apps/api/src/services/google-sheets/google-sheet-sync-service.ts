import type { GoogleSheetSyncStatus, SheetImportResult } from '@under30ss/shared';
import type { AppContext } from '../../lib/app-context';
import { conflict } from '../../lib/app-error';
import type { ExternalIo } from '../../lib/external-io';
import { importMappingSheet } from '../sheet-import/mapping-sheet-import-service';
import { importProductSheet } from '../sheet-import/product-sheet-import-service';
import { loadGoogleSheetSettings } from './google-sheet-settings-service';
import { createGoogleSheetsClient } from './google-sheets-client';

export const NOT_CONFIGURED_MESSAGE = 'Chưa cấu hình đồng bộ Google Sheet — vào Cài đặt > Đồng bộ Google Sheet để nhập link Sheet và API key';

export const getGoogleSyncStatus = async (): Promise<GoogleSheetSyncStatus> => {
  const { config, productRange, mappingRange } = await loadGoogleSheetSettings();
  return { configured: config !== null, productRange, mappingRange };
};

/** Settings are read on every call, so a change saved in the admin applies without a restart. Throws 409 when off. */
const openGoogleSheet = async (io: ExternalIo | undefined) => {
  const settings = await loadGoogleSheetSettings();
  if (!settings.config) throw conflict(NOT_CONFIGURED_MESSAGE);
  return { ...settings, client: createGoogleSheetsClient(settings.config, io) };
};

export const syncProductsFromGoogle = async (
  ctx: Pick<AppContext, 'io' | 'revalidate'>,
  apply: boolean,
): Promise<SheetImportResult> => {
  const { client, productRange } = await openGoogleSheet(ctx.io);
  return importProductSheet(await client.readRange(productRange), apply, ctx.revalidate);
};

export const syncMappingFromGoogle = async (
  outfitNumber: number,
  apply: boolean,
  ctx: Pick<AppContext, 'env' | 'io' | 'storage' | 'revalidate'>,
): Promise<SheetImportResult> => {
  const { client, mappingRange } = await openGoogleSheet(ctx.io);
  // The whole tab holds every outfit, so the outfit-number column is required to tell them apart.
  return importMappingSheet(await client.readRange(mappingRange), outfitNumber, apply, ctx, { requireOutfitColumn: true });
};
