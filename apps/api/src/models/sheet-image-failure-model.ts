import { Schema, model } from 'mongoose';

export interface SheetImageFailureDoc {
  /** SHA-256 of the download URL: the URL itself (it may carry a private Drive id) is never stored. */
  _id: string;
  lastFailedAt: Date;
  failCount: number;
}

const schema = new Schema<SheetImageFailureDoc>(
  { _id: { type: String, required: true }, lastFailedAt: { type: Date, required: true }, failCount: { type: Number, required: true } },
  { versionKey: false },
);

export const SheetImageFailureModel = model<SheetImageFailureDoc>('SheetImageFailure', schema, 'sheet_image_failures');
