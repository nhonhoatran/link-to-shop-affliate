import { Schema, model } from 'mongoose';
import { COMMISSION_UNITS, type CommissionUnit } from '@under30ss/shared';

export interface ProductSnapshotDoc {
  /** `YYYY-MM-DD` in the admin time zone. */
  date: string;
  code: string;
  price?: number;
  soldCount?: number;
  stock?: number;
  /** Stock is a placeholder number, so it is excluded from comparisons and alerts. */
  stockVirtual: boolean;
  commissionValue?: number;
  commissionUnit?: CommissionUnit;
}

const productSnapshotSchema = new Schema<ProductSnapshotDoc>(
  {
    date: { type: String, required: true },
    code: { type: String, required: true },
    price: Number,
    soldCount: Number,
    stock: Number,
    stockVirtual: { type: Boolean, default: false },
    commissionValue: Number,
    commissionUnit: { type: String, enum: COMMISSION_UNITS },
  },
  { collection: 'product_snapshots', timestamps: false },
);

productSnapshotSchema.index({ date: 1, code: 1 }, { unique: true });

export const ProductSnapshotModel = model<ProductSnapshotDoc>('ProductSnapshot', productSnapshotSchema);
