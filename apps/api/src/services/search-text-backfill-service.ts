import type { Types } from 'mongoose';
import { buildCollectionSearchText, buildOutfitSearchText } from '@under30ss/shared';
import { CollectionModel, type CollectionRecord } from '../models/collection-model';
import { OutfitModel, type OutfitRecord } from '../models/outfit-model';

// Technical batch size for bulk writes, not a business value.
const BATCH_SIZE = 500;

export interface BackfillCount {
  scanned: number;
  updated: number;
}

export interface SearchTextBackfillResult {
  outfits: BackfillCount;
  collections: BackfillCount;
}

interface StoredSearchText {
  _id: Types.ObjectId;
  searchText?: string;
}

type UpdateOp = { updateOne: { filter: Record<string, unknown>; update: { $set: { searchText: string } } } };

/**
 * The filter also pins the value that was read, so a concurrent admin edit (which writes its own fresh
 * searchText) is never overwritten by this pass.
 */
const toUpdate = (record: StoredSearchText, searchText: string): UpdateOp => ({
  updateOne: { filter: { _id: record._id, searchText: record.searchText ?? null }, update: { $set: { searchText } } },
});

// Counts what the database actually changed: an op skipped by a concurrent edit is not reported as updated.
const rewriteStale = async <T extends StoredSearchText>(
  records: AsyncIterable<T>,
  build: (record: T) => string,
  flush: (ops: UpdateOp[]) => Promise<{ modifiedCount: number }>,
): Promise<BackfillCount> => {
  const count: BackfillCount = { scanned: 0, updated: 0 };
  let batch: UpdateOp[] = [];
  for await (const record of records) {
    count.scanned += 1;
    const expected = build(record);
    if (record.searchText === expected) continue;
    batch.push(toUpdate(record, expected));
    if (batch.length >= BATCH_SIZE) {
      count.updated += (await flush(batch)).modifiedCount;
      batch = [];
    }
  }
  if (batch.length > 0) count.updated += (await flush(batch)).modifiedCount;
  return count;
};

/**
 * Brings every stored searchText in line with the current builders. Idempotent: only differing documents
 * are written, and `timestamps: false` keeps `updatedAt` (and so the public feed order) unchanged.
 */
export const backfillSearchText = async (): Promise<SearchTextBackfillResult> => {
  const outfits = await rewriteStale(
    OutfitModel.find({})
      .select({ title: 1, seoDescription: 1, items: 1, searchText: 1 })
      .lean<Pick<OutfitRecord, '_id' | 'title' | 'seoDescription' | 'items' | 'searchText'>>()
      .cursor(),
    buildOutfitSearchText,
    (ops) => OutfitModel.bulkWrite(ops, { timestamps: false }),
  );
  const collections = await rewriteStale(
    CollectionModel.find({})
      .select({ name: 1, slug: 1, searchText: 1 })
      .lean<Pick<CollectionRecord, '_id' | 'name' | 'slug' | 'searchText'>>()
      .cursor(),
    buildCollectionSearchText,
    (ops) => CollectionModel.bulkWrite(ops, { timestamps: false }),
  );
  return { outfits, collections };
};

export const formatBackfillSummary = ({ outfits, collections }: SearchTextBackfillResult): string =>
  `searchText backfill: ${outfits.updated}/${outfits.scanned} outfits, ${collections.updated}/${collections.scanned} collections updated`;
