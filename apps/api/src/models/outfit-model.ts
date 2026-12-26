import { Schema, model, type Types } from 'mongoose';
import type { Anchor, ImageRef, OutfitStatus } from '@under30ss/shared';
import { opsSchema, type OutfitOpsDoc } from './outfit-ops-schema';
import { outfitSheetSourceSchema, type OutfitSheetSourceDoc } from './sheet-source-schema';

export type { LinkCheckDoc, LinkCheckItemDoc, OpsContentDoc, OpsStepDoc, OutfitOpsDoc } from './outfit-ops-schema';

export interface OutfitItemDoc {
  id: string;
  name: string;
  subtitle?: string;
  description?: string;
  image: ImageRef;
  side: 'left' | 'right';
  order: number;
  anchor?: Anchor;
  affiliateUrl: string;
  productCode?: string;
  variant?: string;
  price?: number;
  isFlashSale?: boolean;
  hidden?: boolean;
  promptHint?: string;
}

export interface OutfitDoc {
  htmlDocument?: string;
  importReference?: string;
  slug: string;
  number?: number;
  title: string;
  seoDescription?: string;
  modelImage: ImageRef;
  /** Finished 9:16 poster from Drive; `source` tells whether it has to be downloaded again. */
  posterImage?: ImageRef & { source: string };
  status: OutfitStatus;
  featured: boolean;
  showArrows?: boolean;
  // Absent on documents created before collections existed.
  collectionIds?: Types.ObjectId[];
  items: OutfitItemDoc[];
  // Absent until the first milestone or content edit.
  ops?: OutfitOpsDoc;
  // Present only on outfits owned by the Sheet automation.
  sheetSource?: OutfitSheetSourceDoc;
  searchText?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type OutfitRecord = OutfitDoc & { _id: Types.ObjectId };

const imageSchema = new Schema<ImageRef>(
  {
    key: { type: String, required: true },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
  },
  { _id: false },
);

const anchorSchema = new Schema<Anchor>({ x: { type: Number, required: true }, y: { type: Number, required: true } }, { _id: false });

const itemSchema = new Schema<OutfitItemDoc>(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    subtitle: String,
    description: String,
    image: { type: imageSchema, required: true },
    side: { type: String, enum: ['left', 'right'], required: true },
    order: { type: Number, required: true },
    anchor: anchorSchema,
    affiliateUrl: { type: String, default: '' },
    productCode: String,
    variant: String,
    price: Number,
    isFlashSale: Boolean,
    hidden: Boolean,
    promptHint: String,
  },
  { _id: false },
);

const outfitSchema = new Schema<OutfitDoc>(
  {
    htmlDocument: { type: String, select: false },
    importReference: { type: String, select: false },
    slug: { type: String, required: true, unique: true },
    number: Number,
    title: { type: String, required: true },
    seoDescription: String,
    modelImage: { type: imageSchema, required: true },
    posterImage: new Schema({ key: String, width: Number, height: Number, source: String }, { _id: false }),
    status: { type: String, enum: ['draft', 'published'], required: true, index: true },
    featured: { type: Boolean, default: false },
    showArrows: { type: Boolean, default: false },
    collectionIds: { type: [Schema.Types.ObjectId], default: [] },
    items: { type: [itemSchema], default: [] },
    ops: opsSchema,
    sheetSource: outfitSheetSourceSchema,
    // Derived from title, seoDescription and visible items on every write; see buildOutfitSearchText.
    searchText: { type: String, select: false },
  },
  { timestamps: true },
);

// At most one featured outfit; callers must clear the previous one first.
outfitSchema.index({ featured: 1 }, { unique: true, partialFilterExpression: { featured: true } });
outfitSchema.index({ updatedAt: -1 });
// Public list: filter on status, newest first, `_id` as the stable tie-breaker.
outfitSchema.index({ status: 1, updatedAt: -1, _id: -1 });
// Public feed order: featured first, then newest.
outfitSchema.index({ status: 1, featured: -1, updatedAt: -1, _id: -1 });

// Collection page and carousel tabs: published outfits of one collection, newest first.
outfitSchema.index({ collectionIds: 1, status: 1, updatedAt: -1, _id: -1 });
outfitSchema.index({ importReference: 1 }, { unique: true, partialFilterExpression: { importReference: { $type: 'string' } } });
// One outfit per short URL `/<number>`; outfits without a number are not indexed.
outfitSchema.index({ number: 1 }, { unique: true, partialFilterExpression: { number: { $type: 'number' } } });
outfitSchema.index({ 'sheetSource.key': 1 }, { unique: true, partialFilterExpression: { 'sheetSource.key': { $type: 'string' } } });
// Catalogue propagation and "used by" lookups.
outfitSchema.index({ 'items.productCode': 1 });

export const OutfitModel = model<OutfitDoc>('Outfit', outfitSchema);
