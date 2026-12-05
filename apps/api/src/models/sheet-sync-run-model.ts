import { Schema, model } from 'mongoose';
import {
  SYNC_RUN_KINDS,
  SYNC_RUN_STATUSES,
  SYNC_RUN_TRIGGERS,
  type SyncRunIssueDto,
  type SyncRunKind,
  type SyncRunStatus,
  type SyncRunTrigger,
  type SheetTabLinkDto,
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
  /** Sync runs only: tab ids of the Sheet read, for links from the admin; absent when they could not be read. */
  sheetLinks?: { spreadsheetId: string; tabs: SheetTabLinkDto[] };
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
    sheetLinks: { type: Schema.Types.Mixed, default: undefined },
  },
  { collection: 'sheet_sync_runs', timestamps: false, minimize: false },
);

// Run history (newest first, optionally one kind) and the latest run of a kind; _id breaks startedAt ties for stable pages.
sheetSyncRunSchema.index({ kind: 1, startedAt: -1, _id: -1 });
sheetSyncRunSchema.index({ startedAt: -1, _id: -1 });
// Orphan sweep (failStaleSyncRuns): only the few running runs are indexed.
sheetSyncRunSchema.index({ startedAt: 1 }, { partialFilterExpression: { status: 'running' } });

export const SheetSyncRunModel = model<SheetSyncRunDoc>('SheetSyncRun', sheetSyncRunSchema);
