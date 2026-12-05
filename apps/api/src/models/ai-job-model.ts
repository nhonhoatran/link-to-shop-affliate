import { Schema, model, type Types } from 'mongoose';
import type { AiFeature, AiJobStatus, AiJobWaitReason } from '@under30ss/shared';

export interface AiJobDoc {
  feature: AiFeature;
  status: AiJobStatus;
  outfitId?: Types.ObjectId;
  attachmentIds: Types.ObjectId[];
  /** Non-secret data placed inside the prompt's data fence; the assembled prompt itself is never stored. */
  input: unknown;
  createdBy: { id: Types.ObjectId; email: string };
  model: string;
  providerHost: string;
  promptVersion: string;
  result?: unknown;
  warnings: string[];
  error?: string;
  retryOf?: Types.ObjectId;
  waitReason?: AiJobWaitReason;
  /** First time the worker turned this job away; cleared when the job finishes. */
  waitingSince?: Date;
  attempt: number;
  startedAt?: Date;
  finishedAt?: Date;
  durationMs?: number;
  leaseUntil?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type AiJobRecord = AiJobDoc & { _id: Types.ObjectId };

const schema = new Schema<AiJobDoc>(
  {
    feature: { type: String, required: true },
    status: { type: String, required: true },
    outfitId: Schema.Types.ObjectId,
    attachmentIds: { type: [Schema.Types.ObjectId], default: [] },
    input: { type: Schema.Types.Mixed },
    createdBy: { type: new Schema({ id: Schema.Types.ObjectId, email: String }, { _id: false }), required: true },
    model: { type: String, required: true },
    providerHost: { type: String, required: true },
    promptVersion: { type: String, required: true },
    result: { type: Schema.Types.Mixed },
    warnings: { type: [String], default: [] },
    error: String,
    retryOf: Schema.Types.ObjectId,
    waitReason: String,
    waitingSince: Date,
    attempt: { type: Number, default: 0 },
    startedAt: Date,
    finishedAt: Date,
    durationMs: Number,
    leaseUntil: Date,
  },
  { timestamps: true, collection: 'ai_jobs' },
);

schema.index({ status: 1, createdAt: 1 });
schema.index({ outfitId: 1, feature: 1, createdAt: -1 });
schema.index({ createdAt: -1 });

export const AiJobModel = model<AiJobDoc>('AiJob', schema);
