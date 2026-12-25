import { Schema, type Types } from 'mongoose';

/** Bookkeeping the Sheet automation keeps on every outfit/collection it owns; never part of a public DTO. */
export interface SheetSourceBase {
  /** `sheet:outfit:<code>` / `sheet:collection:<code>`; kept apart from `importReference`, which belongs to desktop imports. */
  key: string;
  lastSeenAt: Date;
  /** Set while the row is gone from the Sheet. */
  missingSince?: Date;
}

export interface OutfitSheetSourceDoc extends SheetSourceBase {
  htmlHash?: string;
  hasHtml?: boolean;
  htmlAspectRatio?: number | undefined;
  /** The file declares no size, so `htmlAspectRatio` is a guess and the frame must stay scrollable. */
  htmlScrolls?: boolean;
  /** Source URL and the key of the image generated from it, so an image is only fetched again when the URL changes. */
  modelImage?: { url: string; key: string };
  items: { productCode: string; itemId: string; imageUrl?: string; imageKey?: string }[];
}

export interface CollectionSheetSourceDoc extends SheetSourceBase {
  cover?: { outfitKey: string; imageKey: string };
  /** Last "Link trang" path seen in the Sheet, to spot a change after the slug was fixed. */
  pagePath?: string;
  memberOutfitIds: Types.ObjectId[];
}

const baseFields = {
  key: { type: String, required: true },
  lastSeenAt: { type: Date, required: true },
  missingSince: Date,
};

export const outfitSheetSourceSchema = new Schema<OutfitSheetSourceDoc>(
  {
    ...baseFields,
    htmlHash: String,
    hasHtml: Boolean,
    htmlAspectRatio: Number,
    htmlScrolls: Boolean,
    modelImage: new Schema({ url: String, key: String }, { _id: false }),
    items: {
      type: [
        new Schema({ productCode: String, itemId: String, imageUrl: String, imageKey: String }, { _id: false }),
      ],
      default: [],
    },
  },
  { _id: false },
);

export const collectionSheetSourceSchema = new Schema<CollectionSheetSourceDoc>(
  {
    ...baseFields,
    cover: new Schema({ outfitKey: String, imageKey: String }, { _id: false }),
    pagePath: String,
    memberOutfitIds: { type: [Schema.Types.ObjectId], default: [] },
  },
  { _id: false },
);
