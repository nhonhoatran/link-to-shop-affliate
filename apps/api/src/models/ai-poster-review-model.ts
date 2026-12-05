import { Schema, model, type Types } from 'mongoose';
import type { DesktopDraft, ImportOperationReceipt } from '@under30ss/shared';

export interface AiPosterReviewDoc {
  jobId: Types.ObjectId;
  attachmentId: Types.ObjectId;
  filename: string;
  draft: DesktopDraft;
  revision: number;
  /** Import receipt of the current revision; its presence (other than a plain failure) locks the draft. */
  receipt?: ImportOperationReceipt | null;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type AiPosterReviewRecord = AiPosterReviewDoc & { _id: Types.ObjectId };

const schema = new Schema<AiPosterReviewDoc>(
  {
    jobId: { type: Schema.Types.ObjectId, required: true },
    attachmentId: { type: Schema.Types.ObjectId, required: true },
    filename: { type: String, required: true },
    draft: { type: Schema.Types.Mixed, required: true },
    revision: { type: Number, required: true, default: 1 },
    receipt: { type: Schema.Types.Mixed, default: null },
    createdBy: { type: Schema.Types.ObjectId, required: true },
  },
  { timestamps: true, collection: 'ai_poster_reviews', minimize: false },
);

schema.index({ jobId: 1 }, { unique: true });

export const AiPosterReviewModel = model<AiPosterReviewDoc>('AiPosterReview', schema);
