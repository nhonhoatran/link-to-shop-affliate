import type { ProductInput } from '@under30ss/shared';
import { badRequest } from '../../lib/app-error';
import { OutfitModel, type OutfitRecord } from '../../models/outfit-model';
import { ProductModel, type ProductRecord } from '../../models/product-model';
import { toProductInput } from '../product-mapper';
import type { SheetTable } from '../sheet-import/sheet-table';
import { sheetKeyOf } from './sheet-outfit-write';

const COLUMN_LABELS: Record<string, string> = { htmlVersion: 'Bản HTML', outfitNumber: 'Mã outfit', title: 'Tên outfit', status: 'Trạng thái', productCode: 'Mã SP', code: 'Mã collection', name: 'Tên collection' };

/** A tab without a header or a required column was not evaluated: that is a failed read, never "no rows". */
export const assertReadable = (table: SheetTable, tabName: string): void => {
  if (table.headerRow === 0) throw badRequest(`Tab "${tabName}" không đọc được: không tìm thấy hàng tiêu đề`);
  if (table.missingRequired.length > 0) {
    throw badRequest(`Tab "${tabName}" không đọc được: thiếu cột ${table.missingRequired.map((field) => COLUMN_LABELS[field] ?? field).join(', ')}`);
  }
};

export const loadProducts = async (codes: readonly string[]): Promise<Map<string, ProductInput>> => {
  if (codes.length === 0) return new Map();
  const records = await ProductModel.find({ code: { $in: [...new Set(codes)] } }).lean<ProductRecord[]>();
  return new Map(records.map((record) => [record.code, toProductInput(record)]));
};

export interface ExistingOutfits {
  /** Outfits the sync already owns, by `sheetSource.key`. */
  owned: Map<string, OutfitRecord>;
  /** Outfits with a matching number that the sync does not own yet (candidates to adopt). */
  adoptable: Map<number, OutfitRecord>;
}

export const loadOutfits = async (numbers: readonly number[]): Promise<ExistingOutfits> => {
  const records = await OutfitModel.find({
    $or: [{ 'sheetSource.key': { $type: 'string' } }, ...(numbers.length > 0 ? [{ number: { $in: [...numbers] } }] : [])],
  }).lean<OutfitRecord[]>();
  const owned = new Map<string, OutfitRecord>();
  const adoptable = new Map<number, OutfitRecord>();
  for (const record of records) {
    if (record.sheetSource?.key) owned.set(record.sheetSource.key, record);
    else if (typeof record.number === 'number') adoptable.set(record.number, record);
  }
  return { owned, adoptable };
};

export const findExisting = (existing: ExistingOutfits, number: number): OutfitRecord | undefined =>
  existing.owned.get(sheetKeyOf(number)) ?? existing.adoptable.get(number);
