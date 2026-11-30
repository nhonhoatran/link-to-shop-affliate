import { z } from 'zod';
import { outfitNumberSchema } from './outfit-schemas';

/**
 * Pasted sheet data (tab-separated, as copied from Google Sheets) or the text of a CSV/TSV file,
 * header row included. Kept well under the 1 MB JSON body limit.
 */
export const SHEET_IMPORT_MAX_CHARS = 500_000;
const sheetTextSchema = z.string().min(1).max(SHEET_IMPORT_MAX_CHARS);

/** Tab "0. product": upsert the catalogue by product code. */
export const productSheetImportRequestSchema = z.strictObject({ text: sheetTextSchema });
export type ProductSheetImportRequest = z.infer<typeof productSheetImportRequestSchema>;

/** Tab "2. outfit_product": the rows of one outfit, matched to its items by product code. */
export const mappingSheetImportRequestSchema = z.strictObject({ text: sheetTextSchema, outfitNumber: outfitNumberSchema });
export type MappingSheetImportRequest = z.infer<typeof mappingSheetImportRequestSchema>;

export const SHEET_ROW_ACTIONS = ['create', 'update', 'unchanged', 'skip', 'error'] as const;
export type SheetRowAction = (typeof SHEET_ROW_ACTIONS)[number];

export interface SheetImportRowResult {
  /** 1-based row number in the pasted text (the header row included). */
  row: number;
  /** Product code of the row, as normalised; empty when it could not be read. */
  key: string;
  action: SheetRowAction;
  /** Field names that change (create/update). */
  changes: string[];
  /** Reasons for errors and skips, and warnings such as an unverified commission unit. */
  messages: string[];
}

export interface SheetImportColumn {
  field: string;
  header: string;
}

export interface SheetImportResult {
  /** False for a preview, or when nothing could be applied. */
  applied: boolean;
  /** 1-based row of the detected header; 0 when no header row was recognised. */
  headerRow: number;
  columns: SheetImportColumn[];
  unknownHeaders: string[];
  /** Required fields with no matching column; nothing is applied while this is not empty. */
  missingRequired: string[];
  rows: SheetImportRowResult[];
  summary: Record<SheetRowAction, number>;
  /** Messages about the whole import (e.g. an outfit-level rule that blocks applying). */
  messages: string[];
  /** Outfits whose items received new price/link data from the catalogue. */
  propagatedOutfits: number;
}

export const SHEET_IMPORT_PATHS = {
  productsPreview: '/api/admin/sheet-import/products/preview',
  productsApply: '/api/admin/sheet-import/products/apply',
  mappingPreview: '/api/admin/sheet-import/mapping/preview',
  mappingApply: '/api/admin/sheet-import/mapping/apply',
} as const;

/** Stores a picture from an https link (e.g. the shop image of a product) through the upload pipeline. */
export const MEDIA_FROM_URL_PATH = '/api/admin/media/from-url';
export const mediaFromUrlRequestSchema = z.strictObject({
  url: z.string().trim().min(1).max(2048),
  kind: z.enum(['model', 'item']),
});
export type MediaFromUrlRequest = z.infer<typeof mediaFromUrlRequestSchema>;
