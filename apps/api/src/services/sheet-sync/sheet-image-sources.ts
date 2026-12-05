import type { ImageRef, MediaKind } from '@under30ss/shared';
import type { AppContext } from '../../lib/app-context';
import { AppError } from '../../lib/app-error';
import { errorTag } from '../automation/automation-lifecycle';
import { storeImage } from '../media-service';
import { fetchRemoteImage } from '../remote-image-fetch-service';
import { getUploadMaxMb } from '../settings-service';
import { DRIVE_SHARE_HINT } from './sheet-drive-link';
import { clearFailure, loadFailures, recordFailure } from './sheet-image-failures';

const BYTES_PER_MB = 1024 * 1024;

export type FetchContext = Pick<AppContext, 'env' | 'storage' | 'io'>;

export interface PlannedFetch {
  kind: MediaKind;
  /** What the admin sees in messages: "ảnh mẫu", "ảnh món P01". */
  label: string;
  fetchUrl: string;
  drive: boolean;
  /** The failure of this image stops the whole outfit (a new outfit needs its model image). */
  blocksOutfit: boolean;
  onStored(image: ImageRef): void;
  /** Called when the image could not be used now (failed or left for the next run); the plan reverts or drops its part. */
  onUnavailable(): void;
}

export interface FetchBudget {
  remaining: number;
  fetched: number;
  pending: number;
}

/** One image of one outfit; `group` ties the images of an outfit together (a blocking failure stops the rest of its group). */
export interface QueueEntry<G = unknown> {
  fetch: PlannedFetch;
  group: G;
}

export interface FetchProblem<G = unknown> {
  entry: QueueEntry<G>;
  /** `postponed`: budget used up. `cooling`: this source failed recently and is not retried yet. */
  kind: 'failed' | 'postponed' | 'cooling';
  reason?: string;
  retryAt?: Date;
}

export interface QueueOptions {
  budget: FetchBudget;
  /** How long a source that failed is left alone. */
  retryMs: number;
  now: Date;
  /** Plan only: same order, budget and cooldown, but nothing is downloaded or remembered. */
  dryRun: boolean;
  /** Extends the lease and may throw to abort the run. */
  beforeEach?: () => Promise<void>;
}

const failureReason = (error: unknown, fetch: PlannedFetch): string => {
  if (error instanceof AppError) {
    const reason = error.fields?.url ?? error.message;
    return fetch.drive ? `${reason} — ${DRIVE_SHARE_HINT}` : reason;
  }
  console.error(`[sheet-sync] image fetch failed: ${errorTag(error)}`);
  return 'Không xử lý được ảnh này';
};

const download = async (ctx: FetchContext, fetch: PlannedFetch): Promise<ImageRef> => {
  const buffer = await fetchRemoteImage(fetch.fetchUrl, {
    timeoutMs: ctx.env.REMOTE_IMAGE_FETCH_TIMEOUT_MS,
    maxBytes: (await getUploadMaxMb(ctx.env)) * BYTES_PER_MB,
    lookup: ctx.io?.lookup,
    request: ctx.io?.request,
  });
  return storeImage(ctx, fetch.kind, buffer);
};

/**
 * Sources never tried (or that worked before) go first, retries of failed sources after them, so dead links cannot
 * starve the rest of the budget. An outfit's other images follow its blocking image, so they are not downloaded for
 * an outfit that cannot be created.
 */
const orderEntries = <G>(entries: QueueEntry<G>[], failures: ReadonlyMap<string, unknown>): QueueEntry<G>[] => {
  const own = (entry: QueueEntry<G>): number => (failures.has(entry.fetch.fetchUrl) ? 1 : 0);
  const groupTier = new Map<G, number>();
  for (const entry of entries) if (entry.fetch.blocksOutfit) groupTier.set(entry.group, Math.max(groupTier.get(entry.group) ?? 0, own(entry)));
  const tier = (entry: QueueEntry<G>): number => Math.max(own(entry), groupTier.get(entry.group) ?? 0);
  return entries.map((entry, index) => ({ entry, index })).sort((a, b) => tier(a.entry) - tier(b.entry) || a.index - b.index).map(({ entry }) => entry);
};

/** Runs the fetches one after another (memory) until the budget is used up; the rest wait for the next run. */
export const runFetchQueue = async <G>(ctx: FetchContext, entries: QueueEntry<G>[], options: QueueOptions): Promise<FetchProblem<G>[]> => {
  const { budget, retryMs, now, dryRun } = options;
  const failures = await loadFailures([...new Set(entries.map((entry) => entry.fetch.fetchUrl))]);
  const problems: FetchProblem<G>[] = [];
  // Once a blocking image is unavailable the outfit is not written, so its other images would be stored for nothing.
  const blocked = new Map<G, 'postponed' | 'failed'>();
  for (const entry of orderEntries(entries, failures)) {
    const { fetch, group } = entry;
    const failure = failures.get(fetch.fetchUrl);
    const state = blocked.get(group);
    const stop = (kind: 'failed' | 'postponed', problem?: Omit<FetchProblem<G>, 'entry'>): void => {
      fetch.onUnavailable();
      if (problem) problems.push({ entry, ...problem });
      if (fetch.blocksOutfit) blocked.set(group, kind);
    };
    if (state === 'failed') {
      fetch.onUnavailable();
    } else if (failure && now.getTime() - failure.lastFailedAt.getTime() < retryMs) {
      stop('failed', { kind: 'cooling', retryAt: new Date(failure.lastFailedAt.getTime() + retryMs) });
    } else if (state === 'postponed' || budget.remaining <= 0) {
      budget.pending += 1;
      stop('postponed', { kind: 'postponed' });
    } else if (dryRun) {
      budget.remaining -= 1;
    } else {
      await options.beforeEach?.();
      budget.remaining -= 1;
      try {
        fetch.onStored(await download(ctx, fetch));
        budget.fetched += 1;
        if (failure) await clearFailure(fetch.fetchUrl);
      } catch (error) {
        await recordFailure(fetch.fetchUrl, now);
        stop('failed', { kind: 'failed', reason: failureReason(error, fetch) });
      }
    }
  }
  return problems;
};
