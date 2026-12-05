import type { AppContext } from '../../lib/app-context';
import { createAiDispatcher, type AiDispatcher } from './ai-job-dispatcher';
import { createThrottledCleanup } from './ai-job-cleanup';
import { failInterruptedJobs } from './ai-job-recovery';
import { createAiWorkerClient, type AiWorkerClient } from './ai-worker-client';

export interface AiRuntime {
  ctx: AppContext;
  /** Null when AI_WORKER_URL or AI_WORKER_TOKEN is not set: AI is off. */
  client: AiWorkerClient | null;
  dispatcher: AiDispatcher;
  maybeCleanup(): Promise<void>;
  /** Closes jobs a previous process left running, cleans old data, then starts dispatching. */
  start(): Promise<void>;
  /** Stops dispatching and aborts running jobs (they end as interrupted). */
  stop(): Promise<void>;
}

const runtimes = new WeakMap<AppContext, AiRuntime>();

/** One runtime per app context, so the routes and server.ts share the same dispatcher. */
export const getAiRuntime = (ctx: AppContext): AiRuntime => {
  const existing = runtimes.get(ctx);
  if (existing) return existing;
  const { AI_WORKER_URL: url, AI_WORKER_TOKEN: token } = ctx.env;
  const client = url && token ? createAiWorkerClient(url, token) : null;
  const dispatcher = createAiDispatcher(ctx, client);
  const maybeCleanup = createThrottledCleanup(ctx);
  const runtime: AiRuntime = {
    ctx,
    client,
    dispatcher,
    maybeCleanup,
    async start() {
      try {
        await failInterruptedJobs();
        await maybeCleanup();
      } finally {
        // Queued jobs must still run when recovery fails.
        dispatcher.start();
      }
    },
    stop: () => dispatcher.stop(),
  };
  runtimes.set(ctx, runtime);
  return runtime;
};
