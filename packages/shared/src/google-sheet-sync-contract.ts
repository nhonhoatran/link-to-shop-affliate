import { z } from 'zod';
import { outfitNumberSchema } from './outfit-schemas';

/** Read-only sync straight from the Google Sheet (link-shared Sheet + API key, set in site settings); the pasted-text import stays available. */
export const GOOGLE_SHEET_SYNC_PATHS = {
  status: '/api/admin/sheet-import/google',
  productsPreview: '/api/admin/sheet-import/google/products/preview',
  productsApply: '/api/admin/sheet-import/google/products/apply',
  mappingPreview: '/api/admin/sheet-import/google/mapping/preview',
  mappingApply: '/api/admin/sheet-import/google/mapping/apply',
} as const;

/** Never carries the spreadsheet id or any credential. */
export interface GoogleSheetSyncStatus {
  configured: boolean;
  /** Tab (A1 range) read for the product catalogue. */
  productRange: string;
  /** Tab (A1 range) read for the outfit mapping. */
  mappingRange: string;
}

/** Products come from the whole tab; the body stays an (empty) object so the request is always JSON. */
export const googleProductSyncRequestSchema = z.strictObject({});
export type GoogleProductSyncRequest = z.infer<typeof googleProductSyncRequestSchema>;

export const googleMappingSyncRequestSchema = z.strictObject({ outfitNumber: outfitNumberSchema });
export type GoogleMappingSyncRequest = z.infer<typeof googleMappingSyncRequestSchema>;
