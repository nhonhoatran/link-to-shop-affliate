import {
  ALERT_TYPE_GROUPS,
  alertSeverityRank,
  buildAlertSearchText,
  type AlertSeverity,
  type AlertSubjectDto,
  type AlertType,
} from '@under30ss/shared';
import { OpsAlertModel } from '../../models/ops-alert-model';

export interface AlertCandidate {
  type: AlertType;
  severity: AlertSeverity;
  subject: AlertSubjectDto;
  message: string;
  hint?: string;
  details?: Record<string, unknown>;
}

export interface ReconcileResult {
  /** Candidates written (new, reopened or still open). */
  seen: number;
  closed: number;
}

// One round trip per chunk keeps the bulk command small for scopes with many rows.
const WRITE_CHUNK = 500;

export const alertFingerprint = (scope: string, candidate: Pick<AlertCandidate, 'type' | 'subject'>): string =>
  [candidate.type, scope, candidate.subject.kind, candidate.subject.key || `row-${candidate.subject.row ?? 0}`].join('|');

const toUpsert = (scope: string, candidate: AlertCandidate, now: Date) => {
  const { type, severity, subject, message, hint, details } = candidate;
  return {
    updateOne: {
      filter: { fingerprint: alertFingerprint(scope, candidate) },
      update: {
        $set: {
          type,
          group: ALERT_TYPE_GROUPS[type],
          severity,
          severityRank: alertSeverityRank(severity),
          scope,
          subject,
          message,
          lastSeenAt: now,
          searchText: buildAlertSearchText({ subject, message }),
          ...(hint ? { hint } : {}),
          ...(details ? { details } : {}),
        },
        $unset: { resolvedAt: 1, ...(hint ? {} : { hint: 1 }), ...(details ? {} : { details: 1 }) },
        $inc: { occurrences: 1 },
        $setOnInsert: { firstSeenAt: now },
      },
      upsert: true,
      // `occurrences` has a schema default that would collide with the $inc above.
      setDefaultsOnInsert: false,
    },
  };
};

/**
 * Makes the open alerts of `scope` equal `candidates`: upserts each one (reopening a closed alert, counting the sighting)
 * and closes the open ones no longer present. Callers skip this for a scope they could not evaluate.
 */
export const reconcileAlerts = async (scope: string, candidates: AlertCandidate[], now: Date): Promise<ReconcileResult> => {
  const unique = new Map(candidates.map((candidate) => [alertFingerprint(scope, candidate), candidate]));
  const writes = [...unique.values()].map((candidate) => toUpsert(scope, candidate, now));
  for (let start = 0; start < writes.length; start += WRITE_CHUNK) {
    await OpsAlertModel.bulkWrite(writes.slice(start, start + WRITE_CHUNK), { ordered: false });
  }
  const closed = await OpsAlertModel.updateMany(
    { scope, resolvedAt: null, fingerprint: { $nin: [...unique.keys()] } },
    { $set: { resolvedAt: now } },
  );
  return { seen: unique.size, closed: closed.modifiedCount };
};
