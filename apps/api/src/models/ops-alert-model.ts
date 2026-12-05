import { Schema, model, type Types } from 'mongoose';
import {
  ALERT_GROUPS,
  ALERT_SEVERITIES,
  ALERT_SUBJECT_KINDS,
  ALERT_TYPES,
  type AlertGroup,
  type AlertSeverity,
  type AlertSubjectDto,
  type AlertType,
} from '@under30ss/shared';

export interface OpsAlertDoc {
  /** Identity of one problem (type + scope + subject); reopening an alert reuses the same document. */
  fingerprint: string;
  type: AlertType;
  group: AlertGroup;
  severity: AlertSeverity;
  /** alertSeverityRank(severity), written together with it. */
  severityRank: number;
  scope: string;
  subject: AlertSubjectDto;
  message: string;
  hint?: string;
  details?: Record<string, unknown>;
  firstSeenAt: Date;
  lastSeenAt: Date;
  resolvedAt?: Date;
  occurrences: number;
  /** buildAlertSearchText(alert), written on every upsert. */
  searchText?: string;
}

export type OpsAlertRecord = OpsAlertDoc & { _id: Types.ObjectId };

const opsAlertSchema = new Schema<OpsAlertDoc>(
  {
    fingerprint: { type: String, required: true, unique: true },
    type: { type: String, enum: ALERT_TYPES, required: true },
    group: { type: String, enum: ALERT_GROUPS, required: true },
    severity: { type: String, enum: ALERT_SEVERITIES, required: true },
    severityRank: { type: Number, required: true },
    scope: { type: String, required: true },
    subject: new Schema(
      { kind: { type: String, enum: ALERT_SUBJECT_KINDS, required: true }, key: String, label: String, tab: String, row: Number },
      { _id: false },
    ),
    message: { type: String, required: true },
    hint: String,
    details: Schema.Types.Mixed,
    firstSeenAt: { type: Date, required: true },
    lastSeenAt: { type: Date, required: true },
    resolvedAt: Date,
    occurrences: { type: Number, default: 1 },
    searchText: { type: String, select: false },
  },
  { collection: 'ops_alerts', timestamps: false },
);

// Alert list: open first, critical first (by rank) then recency; chips filter by group; reconcile walks one scope.
opsAlertSchema.index({ resolvedAt: 1, severityRank: 1, lastSeenAt: -1, _id: 1 });
opsAlertSchema.index({ group: 1, resolvedAt: 1 });
opsAlertSchema.index({ scope: 1, resolvedAt: 1 });

export const OpsAlertModel = model<OpsAlertDoc>('OpsAlert', opsAlertSchema);
