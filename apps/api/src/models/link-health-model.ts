import { Schema, model } from 'mongoose';

export const LINK_HEALTH_KINDS = ['affiliate', 'product-image', 'model-image'] as const;
export type LinkHealthKind = (typeof LINK_HEALTH_KINDS)[number];

/**
 * Result of the latest probe. `unverified` = the host blocked it (403/429/captcha) and never counts as a failure.
 * "Dead" is derived, not stored: consecutiveFailedDays >= the deadAfterFailedDays setting.
 */
export const LINK_HEALTH_STATUSES = ['ok', 'error', 'unverified'] as const;
export type LinkHealthStatus = (typeof LINK_HEALTH_STATUSES)[number];

export interface LinkHealthDoc {
  /** Hash of the URL, so one URL is probed once however many outfits use it. */
  _id: string;
  url: string;
  kind: LinkHealthKind;
  consecutiveFailedDays: number;
  lastStatus: LinkHealthStatus;
  lastHttpStatus?: number;
  lastCheckedAt: Date;
  /** Last probe that counted as a failure; a failure day is counted once however often the job reruns that day. */
  lastFailedAt?: Date;
}

const linkHealthSchema = new Schema<LinkHealthDoc>(
  {
    _id: { type: String, required: true },
    url: { type: String, required: true },
    kind: { type: String, enum: LINK_HEALTH_KINDS, required: true },
    consecutiveFailedDays: { type: Number, default: 0 },
    lastStatus: { type: String, enum: LINK_HEALTH_STATUSES, required: true },
    lastHttpStatus: Number,
    lastCheckedAt: { type: Date, required: true },
    lastFailedAt: Date,
  },
  { collection: 'link_health', timestamps: false },
);

export const LinkHealthModel = model<LinkHealthDoc>('LinkHealth', linkHealthSchema);
