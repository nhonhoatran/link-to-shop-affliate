import { Schema, model, type Types } from 'mongoose';

export interface AiAttachmentDoc {
  ownerAdminId: Types.ObjectId;
  key: string;
  mime: string;
  width: number;
  height: number;
  bytes: number;
  sha256: string;
  /** Original upload name; absent on attachments stored before it was kept. */
  filename?: string;
  createdAt: Date;
}

export type AiAttachmentRecord = AiAttachmentDoc & { _id: Types.ObjectId };

const schema = new Schema<AiAttachmentDoc>(
  {
    ownerAdminId: { type: Schema.Types.ObjectId, required: true },
    key: { type: String, required: true },
    mime: { type: String, required: true },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    bytes: { type: Number, required: true },
    sha256: { type: String, required: true },
    filename: String,
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'ai_attachments' },
);

schema.index({ createdAt: 1 });

export const AiAttachmentModel = model<AiAttachmentDoc>('AiAttachment', schema);
