import { Schema, model } from 'mongoose';
import { PRODUCT_IMAGE_RUN_STATUSES, type ProductImageResultDto, type ProductImageRunStatus } from '@under30ss/shared';

export interface ProductImageRunDoc {
  status: ProductImageRunStatus;
  startedAt: Date;
  finishedAt?: Date;
  startedBy?: string;
  /** Where the run saved to; the connected folder may change later. */
  folderId?: string;
  folderName?: string;
  total: number;
  results: ProductImageResultDto[];
  error?: string;
}

const productImageRunSchema = new Schema<ProductImageRunDoc>(
  {
    status: { type: String, enum: PRODUCT_IMAGE_RUN_STATUSES, required: true },
    startedAt: { type: Date, required: true },
    finishedAt: Date,
    startedBy: String,
    folderId: String,
    folderName: String,
    total: { type: Number, default: 0 },
    results: { type: [{ type: Schema.Types.Mixed }], default: [] },
    error: String,
  },
  { collection: 'product_image_runs', timestamps: false },
);
productImageRunSchema.index({ startedAt: -1, _id: -1 });

export const ProductImageRunModel = model<ProductImageRunDoc>('ProductImageRun', productImageRunSchema);
