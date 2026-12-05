import type { HeldLease } from './job-lease-service';
import { RunAbortedError } from './job-lease-service';

/**
 * Longest wait for running jobs at shutdown. Must stay below the compose `stop_grace_period` of the api service
 * (60 s), otherwise Docker kills the process before the stopped run could be recorded.
 */
export const SHUTDOWN_WAIT_MS = 45_000;

export class ServerStoppingError extends RunAbortedError {
  constructor() {
    super('dừng do khởi động lại server');
  }
}

let stopping = false;
const active = new Set<Promise<unknown>>();

export const markStopping = (): void => {
  stopping = true;
};
export const resetStopping = (): void => {
  stopping = false;
};
export const isStopping = (): boolean => stopping;

/** Jobs call this between steps: it aborts once the server is stopping, and otherwise extends the lease. */
export const guardedRenew = (lease: HeldLease) => async (): Promise<void> => {
  if (stopping) throw new ServerStoppingError();
  await lease.renew();
};

export const trackWork = <T>(work: Promise<T>): Promise<T> => {
  active.add(work);
  const forget = () => void active.delete(work);
  work.then(forget, forget);
  return work;
};

/** Resolves when all tracked work has settled or after SHUTDOWN_WAIT_MS, whichever comes first. */
export const drainActiveWork = async (waitMs: number = SHUTDOWN_WAIT_MS): Promise<void> => {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, waitMs);
  });
  await Promise.race([Promise.allSettled([...active]).then(() => undefined), timeout]);
  clearTimeout(timer);
};

/** Error name plus the Mongo/driver `code` when present; never the message, which can carry cell content. */
export const errorTag = (error: unknown): string => {
  if (!(error instanceof Error)) return typeof error;
  const code = (error as { code?: unknown }).code;
  return code === undefined ? error.name : `${error.name} (code ${String(code)})`;
};
