import type { LinkHealthDoc, LinkHealthStatus } from '../../models/link-health-model';
import { LinkHealthModel } from '../../models/link-health-model';
import { todayInTimeZone } from '../../lib/calendar-date';
import type { HealthTarget } from './link-health-targets';

export type HealthState = Pick<LinkHealthDoc, 'consecutiveFailedDays' | 'lastStatus' | 'lastHttpStatus' | 'lastCheckedAt' | 'lastFailedAt'>;

export const loadHealthStates = async (ids: readonly string[]): Promise<Map<string, HealthState>> => {
  const found = await LinkHealthModel.find({ _id: { $in: [...ids] } }).lean<(HealthState & { _id: string })[]>();
  return new Map(found.map((doc) => [doc._id, doc]));
};

/**
 * Failure days count calendar days, not probes: an error on a day that already counted one keeps the count (even with an
 * unverified probe in between), so rerunning the daily job cannot push a link toward "dead". Unverified neither adds nor resets.
 */
export const nextHealthState = (previous: HealthState | undefined, status: LinkHealthStatus, httpStatus: number | undefined, now: Date, timeZone: string): HealthState => {
  const base = { lastStatus: status, ...(httpStatus !== undefined ? { lastHttpStatus: httpStatus } : {}), lastCheckedAt: now };
  if (status === 'ok') return { ...base, consecutiveFailedDays: 0 };
  const before = previous?.consecutiveFailedDays ?? 0;
  const lastFailedAt = previous?.lastFailedAt;
  if (status === 'unverified') return { ...base, consecutiveFailedDays: before, ...(lastFailedAt ? { lastFailedAt } : {}) };
  const countedToday = lastFailedAt !== undefined && todayInTimeZone(timeZone, lastFailedAt) === todayInTimeZone(timeZone, now);
  return { ...base, consecutiveFailedDays: countedToday ? before : before + 1, lastFailedAt: now };
};

export const saveHealthState = async (target: HealthTarget, state: HealthState): Promise<void> => {
  const { lastHttpStatus, lastFailedAt, ...rest } = state;
  const unset = { ...(lastHttpStatus === undefined ? { lastHttpStatus: 1 } : {}), ...(lastFailedAt === undefined ? { lastFailedAt: 1 } : {}) };
  await LinkHealthModel.updateOne(
    { _id: target.id },
    {
      $set: { url: target.url, kind: target.kind, ...rest, ...(lastHttpStatus !== undefined ? { lastHttpStatus } : {}), ...(lastFailedAt ? { lastFailedAt } : {}) },
      ...(Object.keys(unset).length > 0 ? { $unset: unset } : {}),
    },
    { upsert: true },
  );
};

export const isDead = (state: HealthState | undefined, deadAfterFailedDays: number): boolean =>
  state?.lastStatus === 'error' && state.consecutiveFailedDays >= deadAfterFailedDays;
