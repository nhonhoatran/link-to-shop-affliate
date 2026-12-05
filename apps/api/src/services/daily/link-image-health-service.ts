import type { SheetSyncSettings } from '@under30ss/shared';
import type { ExternalIo } from '../../lib/external-io';
import { LinkHealthModel } from '../../models/link-health-model';
import { checkLinkHealth, probeImageHealth } from '../url-probe-service';
import { reconcileLinkAlerts } from './link-health-alerts';
import { loadHealthStates, nextHealthState, saveHealthState, type HealthState } from './link-health-state';
import { collectHealthTargets, type HealthTarget } from './link-health-targets';

/** Technical guard: lease renewal cadence while probing (the lease is far longer than 20 probes at the slowest delay). */
const RENEW_EVERY_TARGETS = 20;

export interface LinkHealthDeps {
  io?: ExternalIo;
  /** Called before each probe batch: extends the lease and throws RunAbortedError when the job must stop. */
  renew?: () => Promise<void>;
  sleep?: (ms: number) => Promise<void>;
  now: Date;
  timeZone: string;
}

export interface LinkHealthSummary {
  checked: number;
  unverified: number;
  dead: number;
}

const defaultSleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const probe = (target: HealthTarget, io: ExternalIo) => (target.kind === 'affiliate' ? checkLinkHealth(target.url, io) : probeImageHealth(target.url, io));

/**
 * Probes every target strictly one at a time (a pause between requests keeps the shop and the 2.9 GB server calm),
 * stores the result, then opens or closes the `daily:links` alerts. A scope that did not finish is left untouched.
 */
export const runLinkImageHealthCheck = async (settings: Pick<SheetSyncSettings, 'healthCheckDelayMs' | 'deadAfterFailedDays'>, deps: LinkHealthDeps): Promise<LinkHealthSummary> => {
  const sleep = deps.sleep ?? defaultSleep;
  const io = deps.io ?? {};
  const targets = await collectHealthTargets();
  const states = await loadHealthStates(targets.map((target) => target.id));
  const fresh = new Map<string, HealthState>();

  for (const [index, target] of targets.entries()) {
    if (index % RENEW_EVERY_TARGETS === 0) await deps.renew?.();
    if (index > 0) await sleep(settings.healthCheckDelayMs);
    const outcome = await probe(target, io);
    const state = nextHealthState(states.get(target.id), outcome.status, outcome.httpStatus, deps.now, deps.timeZone);
    await saveHealthState(target, state);
    fresh.set(target.id, state);
  }

  await deps.renew?.();
  const dead = await reconcileLinkAlerts(targets, fresh, settings.deadAfterFailedDays, deps.now);
  return { checked: targets.length, unverified: [...fresh.values()].filter((state) => state.lastStatus === 'unverified').length, dead };
};

/** Health rows no target points at any more (product or outfit gone, URL changed). Only valid after a full check. */
export const pruneUnreferencedLinkHealth = async (checkedSince: Date): Promise<number> =>
  (await LinkHealthModel.deleteMany({ lastCheckedAt: { $lt: checkedSince } })).deletedCount;
