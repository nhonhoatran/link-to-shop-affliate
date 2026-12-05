import { redactRuntimeError } from '@under30ss/codex-runner';
import { AI_OUTPUT_SCHEMAS, type AiWorkerRunResponse } from '@under30ss/shared';
import type { AppContext } from '../../lib/app-context';
import { AiJobModel, type AiJobRecord } from '../../models/ai-job-model';
import { AI_FEATURE_HANDLERS } from './ai-feature-registry';
import { AiRequestError, buildWorkerPayload, snapshotOf } from './ai-job-request-builder';
import { INTERRUPTED_MESSAGE, failInterruptedJobs } from './ai-job-recovery';
import { loadAiRuntimeSettings } from './ai-settings-service';
import type { AiWorkerClient } from './ai-worker-client';

// Technical pacing, not business values: how soon to retry after the worker turned a job away.
const BACKOFF_START_MS = 5_000;
const BACKOFF_MAX_MS = 60_000;
const WORKER_LIMIT_CACHE_MS = 30_000;
// Extra time on top of the job timeout for building the request and waiting for the worker.
const REQUEST_GRACE_MS = 30_000;
const LEASE_GRACE_MS = 120_000;

const NO_KEY_MESSAGE = 'Chưa có API key AI trong Settings › AI';
const NO_WORKER_MESSAGE = 'Chưa cấu hình worker AI trên máy chủ';
const WAITED_TOO_LONG_MESSAGE = 'Máy chủ AI bận hoặc thiếu RAM quá lâu, bấm Chạy lại';
// While jobs are waiting, look again at least this often even if no event wakes the dispatcher.
const POLL_MS = 5_000;
const MS_PER_MINUTE = 60_000;
const BAD_OUTPUT_MESSAGE = 'Kết quả AI không đúng cấu trúc, bấm Chạy lại';

type AbortReason = 'cancel' | 'shutdown';

export interface AiDispatcher {
  start(): void;
  kick(): void;
  /** Aborts a running job's worker request (the caller has already marked it cancelled). */
  abort(jobId: string): void;
  stop(): Promise<void>;
}

export const createAiDispatcher = (ctx: AppContext, client: AiWorkerClient | null): AiDispatcher => {
  const controllers = new Map<string, AbortController>();
  const active = new Set<Promise<void>>();
  let stopped = true;
  let ticking = false;
  let again = false;
  let blockedUntil = 0;
  let backoffMs = BACKOFF_START_MS;
  let timer: NodeJS.Timeout | undefined;
  let buildChain: Promise<unknown> = Promise.resolve();
  let workerLimit: { value: number | null; at: number } = { value: null, at: 0 };

  const workerMaxConcurrent = async (): Promise<number | null> => {
    if (!client) return null;
    if (Date.now() - workerLimit.at > WORKER_LIMIT_CACHE_MS) {
      workerLimit = { value: (await client.health())?.maxConcurrent ?? null, at: Date.now() };
    }
    return workerLimit.value;
  };

  const arm = (delayMs: number): void => {
    clearTimeout(timer);
    timer = setTimeout(() => void tick(), delayMs);
    timer.unref();
  };

  const finish = async (job: AiJobRecord, set: Record<string, unknown>): Promise<void> => {
    const finishedAt = new Date();
    await AiJobModel.updateOne(
      { _id: job._id, status: 'running' },
      { $set: { ...set, finishedAt, durationMs: job.startedAt ? finishedAt.getTime() - job.startedAt.getTime() : 0 }, $unset: { leaseUntil: 1, waitReason: 1, waitingSince: 1 } },
    );
  };
  const fail = (job: AiJobRecord, message: string, apiKey: string | null) =>
    finish(job, { status: 'failed', error: redactRuntimeError(message, [apiKey, ctx.env.AI_WORKER_TOKEN].filter((secret): secret is string => Boolean(secret))) });

  const requeue = async (job: AiJobRecord, reason: 'low_memory' | 'busy', maxWaitMinutes: number, apiKey: string): Promise<void> => {
    const waitingSince = job.waitingSince ?? new Date();
    if (Date.now() - waitingSince.getTime() > maxWaitMinutes * MS_PER_MINUTE) return fail(job, WAITED_TOO_LONG_MESSAGE, apiKey);
    await AiJobModel.updateOne(
      { _id: job._id, status: 'running' },
      { $set: { status: 'pending', waitReason: reason, waitingSince }, $unset: { startedAt: 1, leaseUntil: 1 } },
    );
    blockedUntil = Date.now() + backoffMs;
    arm(backoffMs);
    backoffMs = Math.min(backoffMs * 2, BACKOFF_MAX_MS);
  };

  const complete = async (job: AiJobRecord, response: Extract<AiWorkerRunResponse, { ok: true }>, apiKey: string): Promise<void> => {
    const parsed = AI_OUTPUT_SCHEMAS[job.feature].safeParse(response.output);
    if (!parsed.success) return fail(job, BAD_OUTPUT_MESSAGE, apiKey);
    const handler = AI_FEATURE_HANDLERS[job.feature];
    if (!handler) return fail(job, 'Tính năng này chưa sẵn sàng', apiKey);
    const { result, warnings } = await handler.postProcess(parsed.data, job, ctx);
    await finish(job, { status: 'done', result, warnings: warnings ?? [] });
  };

  const handleResponse = async (job: AiJobRecord, response: AiWorkerRunResponse, apiKey: string, maxWaitMinutes: number): Promise<void> => {
    if (response.ok) {
      backoffMs = BACKOFF_START_MS;
      return complete(job, response, apiKey);
    }
    if (response.retryable && (response.code === 'low_memory' || response.code === 'busy')) return requeue(job, response.code, maxWaitMinutes, apiKey);
    if (response.code === 'cancelled') return finish(job, { status: 'cancelled' });
    return fail(job, response.message, apiKey);
  };

  const runJob = async (job: AiJobRecord, controller: AbortController): Promise<void> => {
    let apiKey: string | null = null;
    // A cancel already wrote its own state; only a shutdown leaves the job running and needs closing.
    const closeIfAborted = async (): Promise<boolean> => {
      if (!controller.signal.aborted) return false;
      if (controller.signal.reason === ('shutdown' satisfies AbortReason)) await fail(job, INTERRUPTED_MESSAGE, apiKey);
      return true;
    };
    try {
      const runtime = await loadAiRuntimeSettings();
      apiKey = runtime.apiKey;
      if (!client) return await fail(job, NO_WORKER_MESSAGE, apiKey);
      if (!apiKey) return await fail(job, NO_KEY_MESSAGE, apiKey);
      const { promptVersion, model, providerHost } = snapshotOf(job, runtime);
      await AiJobModel.updateOne({ _id: job._id, status: 'running' }, { $set: { promptVersion, model, providerHost } });
      // Only one request is assembled at a time so images never pile up in memory.
      const built = buildChain.then(() => {
        if (controller.signal.aborted) throw new Error('aborted');
        return buildWorkerPayload(job, runtime, apiKey!, ctx);
      });
      buildChain = built.catch(() => undefined);
      const payload = await built;
      const timeoutMs = runtime.settings.limits.timeoutSeconds * 1000 + REQUEST_GRACE_MS;
      const response = await client.run(payload, { signal: controller.signal, timeoutMs });
      if (await closeIfAborted()) return;
      await handleResponse(job, response, apiKey, runtime.settings.limits.maxWaitMinutes);
    } catch (error) {
      if (await closeIfAborted()) return;
      const known = error instanceof AiRequestError;
      if (!known) console.error('[ai] job crashed:', error instanceof Error ? error.name : 'unknown error');
      await fail(job, known ? error.message : 'Lỗi nội bộ khi chạy job AI', apiKey);
    }
  };

  /** Puts a job claimed during shutdown back in the queue instead of leaving it running. */
  const release = async (job: AiJobRecord): Promise<void> => {
    await AiJobModel.updateOne(
      { _id: job._id, status: 'running' },
      { $set: { status: 'pending' }, $inc: { attempt: -1 }, $unset: { startedAt: 1, leaseUntil: 1 } },
    );
  };

  const claimNext = async (): Promise<AiJobRecord | null> => {
    const { settings } = await loadAiRuntimeSettings();
    const limit = Math.min(settings.limits.concurrency, (await workerMaxConcurrent()) ?? settings.limits.concurrency);
    if ((await AiJobModel.countDocuments({ status: 'running' })) >= limit) return null;
    const now = Date.now();
    return AiJobModel.findOneAndUpdate(
      { status: 'pending' },
      {
        $set: { status: 'running', startedAt: new Date(now), leaseUntil: new Date(now + (settings.limits.timeoutSeconds * 1000) + REQUEST_GRACE_MS + LEASE_GRACE_MS) },
        $inc: { attempt: 1 },
        $unset: { waitReason: 1 },
      },
      { sort: { createdAt: 1, _id: 1 }, returnDocument: 'after' },
    ).lean<AiJobRecord>();
  };

  const launch = (job: AiJobRecord): void => {
    const controller = new AbortController();
    const id = String(job._id);
    controllers.set(id, controller);
    // A failed status write (database hiccup) must not become an unhandled rejection, which would stop the process.
    const task: Promise<void> = runJob(job, controller)
      .catch((error: unknown) => console.error('[ai] job task failed:', error instanceof Error ? error.name : 'unknown error'))
      .finally(() => {
        controllers.delete(id);
        active.delete(task);
        kick();
      });
    active.add(task);
  };

  const tick = async (): Promise<void> => {
    if (ticking) {
      again = true;
      return;
    }
    ticking = true;
    try {
      do {
        again = false;
        await failInterruptedJobs({ expiredBefore: new Date(), exceptIds: [...controllers.keys()] });
        while (!stopped && Date.now() >= blockedUntil) {
          const job = await claimNext();
          if (!job) break;
          if (stopped) {
            await release(job);
            break;
          }
          launch(job);
        }
      } while (again && !stopped);
      // Nothing else wakes the dispatcher when the worker keeps refusing or a status write was lost.
      if (!stopped && (await AiJobModel.exists({ status: 'pending' }))) arm(Math.max(blockedUntil - Date.now(), POLL_MS));
    } catch (error) {
      console.error('[ai] dispatcher tick failed:', error instanceof Error ? error.name : 'unknown error');
      if (!stopped) arm(POLL_MS);
    } finally {
      ticking = false;
    }
  };

  const kick = (): void => {
    if (!stopped) void tick();
  };

  return {
    start() {
      stopped = false;
      kick();
    },
    kick,
    abort(jobId) {
      controllers.get(jobId)?.abort('cancel' satisfies AbortReason);
    },
    async stop() {
      stopped = true;
      clearTimeout(timer);
      for (const controller of controllers.values()) controller.abort('shutdown' satisfies AbortReason);
      await Promise.allSettled([...active]);
    },
  };
};
