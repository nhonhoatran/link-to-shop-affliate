import { Schema, model } from 'mongoose';
import {
  SYNC_RUN_KINDS,
  SYNC_RUN_STATUSES,
  SYNC_RUN_TRIGGERS,
  type SyncRunIssueDto,
  type SyncRunKind,
  type SyncRunStatus,
  type SyncRunTrigger,
  type SyncStatusValueDto,
  type SyncTab,
  type SyncTabCounts,
} from '@under30ss/shared';

export interface SheetSyncRunDoc {
  kind: SyncRunKind;
  trigger: SyncRunTrigger;
  apply: boolean;
  status: SyncRunStatus;
  startedAt: Date;
  finishedAt?: Date;
  tabs: Partial<Record<SyncTab, SyncTabCounts>>;
  /** Capped at MAX_SYNC_RUN_ISSUES by the writer. */
  issues: SyncRunIssueDto[];
  issueCount: number;
  statusValues: SyncStatusValueDto[];
  images: { fetched: number; pending: number };
  error?: string;
}

const sheetSyncRunSchema = new Schema<SheetSyncRunDoc>(
  {
    kind: { type: String, enum: SYNC_RUN_KINDS, required: true },
    trigger: { type: String, enum: SYNC_RUN_TRIGGERS, required: true },
    apply: { type: Boolean, required: true },
    status: { type: String, enum: SYNC_RUN_STATUSES, required: true },
    startedAt: { type: Date, required: true },
    finishedAt: Date,
    // Plain objects written by the run service; shapes are the shared contract types.
    tabs: { type: Schema.Types.Mixed, default: {} },
    issues: { type: [{ type: Schema.Types.Mixed }], default: [] },
    issueCount: { type: Number, default: 0 },
    statusValues: { type: [{ type: Schema.Types.Mixed }], default: [] },
    images: { type: new Schema({ fetched: Number, pending: Number }, { _id: false }), default: () => ({ fetched: 0, pending: 0 }) },
    error: String,
  },
  { collection: 'sheet_sync_runs', timestamps: false, minimize: false },
);

sheetSyncRunSchema.index({ kind: 1, startedAt: -1 });

export const SheetSyncRunModel = model<SheetSyncRunDoc>('SheetSyncRun', sheetSyncRunSchema);
