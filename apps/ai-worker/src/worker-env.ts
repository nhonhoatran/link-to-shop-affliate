import { z } from 'zod';

const integer = (fallback: number, min: number, max: number) => z.coerce.number().int().min(min).max(max).default(fallback);

const workerEnvSchema = z.object({
  PORT: integer(4100, 1, 65535),
  AI_WORKER_TOKEN: z.string().min(32, 'AI_WORKER_TOKEN needs at least 32 characters')
    .refine((value) => !/change-me|replace-with/i.test(value), 'AI_WORKER_TOKEN is still a placeholder'),
  AI_WORKER_MAX_CONCURRENCY: integer(1, 1, 4),
  AI_WORKER_MAX_REQUEST_MB: integer(40, 1, 64),
  AI_WORKER_MAX_TIMEOUT_SECONDS: integer(900, 30, 3600),
  AI_WORKER_MIN_FREE_MEMORY_MB_FLOOR: integer(300, 0, 8192),
  CODEX_EXECUTABLE: z.string().min(1).default('codex'),
});

export type WorkerEnv = z.infer<typeof workerEnvSchema>;

export const loadWorkerEnv = (source: NodeJS.ProcessEnv = process.env): WorkerEnv => {
  const parsed = workerEnvSchema.safeParse(source);
  if (!parsed.success) {
    // Names and rules only; the token value must never reach the log.
    const issues = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ');
    throw new Error(`Invalid ai-worker environment: ${issues}`);
  }
  return parsed.data;
};
