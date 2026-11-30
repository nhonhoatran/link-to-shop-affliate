import { Schema, model, type Types } from 'mongoose';
import type { CommissionUnit } from '@under30ss/shared';

export interface ProductDoc {
  code: string;
  name: string;
  affiliateUrl: string;
  /** Duplicate-check key of the link; stored only when the link is not empty. */
  affiliateUrlKey?: string;
  imageUrl?: string;
  price?: number;
  isFlashSale?: boolean;
  soldCount?: number;
  stock?: number;
  variants?: string;
  commissionValue?: number;
  commissionUnit?: CommissionUnit;
  note?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type ProductRecord = ProductDoc & { _id: Types.ObjectId };

const productSchema = new Schema<ProductDoc>(
  {
    code: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    affiliateUrl: { type: String, default: '' },
    affiliateUrlKey: String,
    imageUrl: String,
    price: Number,
    isFlashSale: Boolean,
    soldCount: Number,
    stock: Number,
    variants: String,
    commissionValue: Number,
    commissionUnit: { type: String, enum: ['percent', 'vnd'] },
    note: String,
  },
  { timestamps: true },
);

// One catalogue row per affiliate link; products without a link are not indexed.
productSchema.index({ affiliateUrlKey: 1 }, { unique: true, partialFilterExpression: { affiliateUrlKey: { $type: 'string' } } });
productSchema.index({ updatedAt: -1 });

export const ProductModel = model<ProductDoc>('Product', productSchema);
