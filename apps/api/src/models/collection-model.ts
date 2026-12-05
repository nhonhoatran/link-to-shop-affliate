import { Schema, model, type Types } from 'mongoose';
import type { ImageRef, OutfitStatus } from '@under30ss/shared';
import { collectionSheetSourceSchema, type CollectionSheetSourceDoc } from './sheet-source-schema';

export interface CollectionDoc {
  importReference?: string;
  slug: string;
  name: string;
  description?: string;
  coverImage?: ImageRef;
  status: OutfitStatus;
  order: number;
  seoDescription?: string;
  // Present only on collections owned by the Sheet automation.
  sheetSource?: CollectionSheetSourceDoc;
  searchText?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type CollectionRecord = CollectionDoc & { _id: Types.ObjectId };

const collectionSchema = new Schema<CollectionDoc>(
  {
    importReference: { type: String, select: false },
    slug: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    description: String,
    coverImage: new Schema<ImageRef>({ key: String, width: Number, height: Number }, { _id: false }),
    status: { type: String, enum: ['draft', 'published'], required: true },
    order: { type: Number, required: true },
    seoDescription: String,
    sheetSource: collectionSheetSourceSchema,
    // Derived from name and slug on every write; see buildCollectionSearchText.
    searchText: { type: String, select: false },
  },
  { timestamps: true },
);

// Public list and `auto` tiles: published only, in display order.
collectionSchema.index({ status: 1, order: 1, _id: 1 });
collectionSchema.index({ 'sheetSource.key': 1 }, { unique: true, partialFilterExpression: { 'sheetSource.key': { $type: 'string' } } });
collectionSchema.index({ importReference: 1 }, { unique: true, partialFilterExpression: { importReference: { $type: 'string' } } });

export const CollectionModel = model<CollectionDoc>('Collection', collectionSchema);

/** A published collection without a cover image (legacy data) cannot be drawn as a card, so it stays hidden. */
export const PUBLISHED_COLLECTION_FILTER = { status: 'published', 'coverImage.key': { $exists: true } } as const;
