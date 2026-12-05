import { noteMarksVirtualStock, type SheetSyncSettings } from '@under30ss/shared';

type VirtualSettings = Pick<SheetSyncSettings, 'virtualStockThreshold' | 'virtualStockKeywords'>;

/** A placeholder stock number: huge, or the note says so. Such stock is neither compared nor alerted. */
export const isVirtualStock = (stock: number | undefined, note: string | undefined, settings: VirtualSettings): boolean =>
  (typeof stock === 'number' && stock >= settings.virtualStockThreshold) || noteMarksVirtualStock(note, settings.virtualStockKeywords);

export type StockLevel = 'out' | 'low' | 'ok' | 'unknown';

export const stockLevel = (stock: number | undefined, virtual: boolean, settings: Pick<SheetSyncSettings, 'lowStockThreshold'>): StockLevel => {
  if (virtual || typeof stock !== 'number') return 'unknown';
  if (stock <= 0) return 'out';
  return stock <= settings.lowStockThreshold ? 'low' : 'ok';
};
