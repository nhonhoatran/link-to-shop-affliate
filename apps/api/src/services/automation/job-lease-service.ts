import { randomUUID } from 'node:crypto';
import { isDuplicateKey } from '../../lib/mongo-query-helpers';
import { JobLeaseModel } from '../../models/job-lease-model';

/** Technical guard: long enough for one step (read + write), short enough that a crashed process frees the lease soon. */
export const AUTOMATION_LEASE_TTL_MS = 10 * 60_000;
export const AUTOMATION_LEASE_NAME = 'sheet-automation';

type Clock = () => number;

/** A running job must stop writing: its lease was lost or the server is stopping. `message` is fit for the admin. */
export class RunAbortedError extends Error {}

export class LeaseLostError extends RunAbortedError {
  constructor() {
    super('Mất quyền chạy (lượt chạy quá lâu nên khoá bị hết hạn) — lượt này dừng để tránh ghi chồng');
  }
}

/** Atomic: takes a free or expired lease, or renews one this owner already holds. A live lease of another owner makes the upsert collide on _id. */
export const acquireLease = async (name: string, owner: string, ttlMs: number, now: Clock = Date.now): Promise<boolean> => {
  const at = now();
  try {
    await JobLeaseModel.findOneAndUpdate(
      { _id: name, $or: [{ leaseUntil: { $lt: new Date(at) } }, { owner }] },
      { $set: { owner, leaseUntil: new Date(at + ttlMs) } },
      { upsert: true },
    );
    return true;
  } catch (error) {
    if (isDuplicateKey(error)) return false;
    throw error;
  }
};

/** False when the lease was lost (expired and taken over). */
export const renewLease = async (name: string, owner: string, ttlMs: number, now: Clock = Date.now): Promise<boolean> =>
  (await JobLeaseModel.updateOne({ _id: name, owner }, { $set: { leaseUntil: new Date(now() + ttlMs) } })).matchedCount > 0;

export const releaseLease = async (name: string, owner: string): Promise<void> => {
  await JobLeaseModel.deleteOne({ _id: name, owner });
};

export const isLeaseHeld = async (name: string, now: Clock = Date.now): Promise<boolean> =>
  (await JobLeaseModel.exists({ _id: name, leaseUntil: { $gt: new Date(now()) } })) !== null;

export interface HeldLease {
  /** Extends the lease; call before each step of a long job. Throws LeaseLostError when it can no longer be extended. */
  renew(): Promise<void>;
  release(): Promise<void>;
}

/** Null when another owner holds the lease. */
export const acquireHeldLease = async (name: string, ttlMs: number, now: Clock = Date.now): Promise<HeldLease | null> => {
  const owner = randomUUID();
  if (!(await acquireLease(name, owner, ttlMs, now))) return null;
  return {
    renew: async () => {
      if (!(await renewLease(name, owner, ttlMs, now))) throw new LeaseLostError();
    },
    release: () => releaseLease(name, owner).catch(() => undefined),
  };
};

/** Runs `job` while holding the lease; resolves to null (job not run) when another owner holds it. */
export const withLease = async <T>(
  name: string,
  ttlMs: number,
  job: (lease: HeldLease) => Promise<T>,
  now: Clock = Date.now,
): Promise<{ value: T } | null> => {
  const lease = await acquireHeldLease(name, ttlMs, now);
  if (!lease) return null;
  try {
    return { value: await job(lease) };
  } finally {
    await lease.release();
  }
};
