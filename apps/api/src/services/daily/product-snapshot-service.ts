import type { SheetSyncSettings } from '@under30ss/shared';
import { ProductModel, type ProductDoc } from '../../models/product-model';
import { ProductSnapshotModel, type ProductSnapshotDoc } from '../../models/product-snapshot-model';
import { isVirtualStock } from './virtual-stock';

// Keeps each bulk command small so a large catalogue never builds one huge write.
const WRITE_BATCH = 500;

type SnapshotSource = Pick<ProductDoc, 'code' | 'price' | 'soldCount' | 'stock' | 'note' | 'commissionValue' | 'commissionUnit'>;
type SnapshotSettings = Pick<SheetSyncSettings, 'virtualStockThreshold' | 'virtualStockKeywords'>;

const FIELDS = ['price', 'soldCount', 'stock', 'commissionValue', 'commissionUnit'] as const;

/** Absent product fields are unset, so rerunning the same day after a Sheet edit leaves no stale value behind. */
const toUpsert = (date: string, product: SnapshotSource, settings: SnapshotSettings) => {
  const set: Partial<ProductSnapshotDoc> = { stockVirtual: isVirtualStock(product.stock, product.note, settings) };
  const unset: Record<string, 1> = {};
  for (const field of FIELDS) {
    if (product[field] === undefined || product[field] === null) unset[field] = 1;
    else Object.assign(set, { [field]: product[field] });
  }
  return {
    updateOne: {
      filter: { date, code: product.code },
      update: { $set: set, ...(Object.keys(unset).length > 0 ? { $unset: unset } : {}) },
      upsert: true,
    },
  };
};

/** One row per product for `date` (upsert on `{date, code}`), streamed from the catalogue in batches. Returns the row count. */
export const snapshotProducts = async (date: string, settings: SnapshotSettings): Promise<number> => {
  const cursor = ProductModel.find({}, { code: 1, price: 1, soldCount: 1, stock: 1, note: 1, commissionValue: 1, commissionUnit: 1 }).lean<SnapshotSource[]>().cursor();
  let batch: ReturnType<typeof toUpsert>[] = [];
  let total = 0;
  const flush = async () => {
    if (batch.length === 0) return;
    await ProductSnapshotModel.bulkWrite(batch, { ordered: false });
    total += batch.length;
    batch = [];
  };
  for await (const product of cursor) {
    batch.push(toUpsert(date, product, settings));
    if (batch.length >= WRITE_BATCH) await flush();
  }
  await flush();
  return total;
};
