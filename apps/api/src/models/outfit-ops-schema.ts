import { Schema } from 'mongoose';
import {
  LINK_CHECK_ITEM_STATUSES,
  LINK_CHECK_PAGE_STATUSES,
  OPS_STAGES,
  OPS_STEP_KEYS,
  type LinkCheckItemStatus,
  type LinkCheckPageStatus,
  type OpsStage,
  type OpsStepKey,
} from '@under30ss/shared';

export interface OpsStepDoc {
  doneAt: Date;
  by: string;
}

export interface OpsContentDoc {
  caption?: string;
  hashtags?: string;
  pinnedComment?: string;
  tiktokUrl?: string;
  postedAt?: string;
  handoffNote?: string;
}

export interface LinkCheckItemDoc {
  itemId: string;
  name: string;
  status: LinkCheckItemStatus;
  httpStatus?: number;
  finalHost?: string;
  message?: string;
}

export interface LinkCheckDoc {
  checkedAt: Date;
  page: { status: LinkCheckPageStatus; path?: string; httpStatus?: number; message?: string };
  items: LinkCheckItemDoc[];
}

/** Admin-only operations progress; written with `timestamps: false` so it never reorders the feed. */
export interface OutfitOpsDoc {
  stage: OpsStage;
  steps: Partial<Record<OpsStepKey, OpsStepDoc>>;
  content: OpsContentDoc;
  /** Last destination check; replaced by each run. */
  linkCheck?: LinkCheckDoc;
  /** Incremented on every ops write; guards read-modify-write against concurrent admins. */
  revision: number;
}

const opsStepSchema = new Schema<OpsStepDoc>(
  { doneAt: { type: Date, required: true }, by: { type: String, required: true } },
  { _id: false },
);

const opsStepsSchema = new Schema<Partial<Record<OpsStepKey, OpsStepDoc>>>(
  Object.fromEntries(OPS_STEP_KEYS.map((key) => [key, opsStepSchema])),
  { _id: false },
);

const opsContentSchema = new Schema<OpsContentDoc>(
  {
    caption: String,
    hashtags: String,
    pinnedComment: String,
    tiktokUrl: String,
    postedAt: String,
    handoffNote: String,
  },
  { _id: false },
);

const linkCheckItemSchema = new Schema<LinkCheckItemDoc>(
  {
    itemId: { type: String, required: true },
    name: { type: String, required: true },
    status: { type: String, enum: LINK_CHECK_ITEM_STATUSES, required: true },
    httpStatus: Number,
    finalHost: String,
    message: String,
  },
  { _id: false },
);

const linkCheckSchema = new Schema<LinkCheckDoc>(
  {
    checkedAt: { type: Date, required: true },
    page: {
      type: new Schema(
        { status: { type: String, enum: LINK_CHECK_PAGE_STATUSES, required: true }, path: String, httpStatus: Number, message: String },
        { _id: false },
      ),
      required: true,
    },
    items: { type: [linkCheckItemSchema], default: [] },
  },
  { _id: false },
);

export const opsSchema = new Schema<OutfitOpsDoc>(
  {
    stage: { type: String, enum: OPS_STAGES, default: 'new' },
    steps: { type: opsStepsSchema, default: () => ({}) },
    content: { type: opsContentSchema, default: () => ({}) },
    linkCheck: linkCheckSchema,
    revision: { type: Number, default: 0 },
  },
  { _id: false },
);
