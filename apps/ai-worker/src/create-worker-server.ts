import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { aiWorkerRunRequestSchema, type AiWorkerHealth } from '@under30ss/shared';
import { HTTP_STATUS, jobFailure, type JobFailure } from './job-failure';
import { freeMemoryForHealth, readMemAvailableMb, type MemoryReader } from './memory-guard';
import { BodyTooLargeError, readRequestBody } from './read-request-body';
import { isAuthorized } from './request-auth';
import { runCodexJob } from './run-codex-job';
import type { WorkerEnv } from './worker-env';

export interface WorkerServerDeps {
  env: Pick<WorkerEnv, 'AI_WORKER_TOKEN' | 'AI_WORKER_MAX_CONCURRENCY' | 'AI_WORKER_MAX_REQUEST_MB'
    | 'AI_WORKER_MAX_TIMEOUT_SECONDS' | 'AI_WORKER_MIN_FREE_MEMORY_MB_FLOOR'>;
  executable: string;
  codexVersion: string | null;
  readMemAvailableMb?: MemoryReader;
  tmpRoot?: string;
  log?: (line: string) => void;
}

// Only the time to receive the request (up to the body cap); it does not limit how long a job may run before it replies.
const REQUEST_RECEIVE_TIMEOUT_MS = 120_000;

const sendJson = (res: ServerResponse, status: number, body: unknown) => {
  if (res.headersSent || res.writableEnded) return;
  const payload = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(payload),
    ...(status === 200 ? {} : { Connection: 'close' }) });
  res.end(payload);
};

const sendFailure = (res: ServerResponse, failure: JobFailure, status = HTTP_STATUS[failure.code]) => sendJson(res, status, failure);

export const createWorkerServer = (deps: WorkerServerDeps): Server => {
  const { env } = deps;
  const readMemory = deps.readMemAvailableMb ?? readMemAvailableMb;
  const log = deps.log ?? ((line: string) => { process.stdout.write(`${line}\n`); });
  const maxBodyBytes = env.AI_WORKER_MAX_REQUEST_MB * 1024 * 1024;
  let running = 0;

  const health = async (res: ServerResponse) => {
    const body: AiWorkerHealth = {
      ok: true, codexVersion: deps.codexVersion, running, maxConcurrent: env.AI_WORKER_MAX_CONCURRENCY,
      freeMemoryMb: await freeMemoryForHealth(readMemory),
    };
    sendJson(res, 200, body);
  };

  const run = async (req: IncomingMessage, res: ServerResponse) => {
    if (!isAuthorized(req.headers.authorization, env.AI_WORKER_TOKEN)) {
      return sendFailure(res, jobFailure('bad_request', 'Không được phép'), 401);
    }
    const early = await readMemory();
    if (early !== null && early < env.AI_WORKER_MIN_FREE_MEMORY_MB_FLOOR) {
      log('- - low_memory 0');
      return sendFailure(res, jobFailure('low_memory', `Máy chủ còn ${early} MB RAM trống, cần tối thiểu ${env.AI_WORKER_MIN_FREE_MEMORY_MB_FLOOR} MB`));
    }
    if (running >= env.AI_WORKER_MAX_CONCURRENCY) return sendFailure(res, jobFailure('busy', 'Worker đang bận'));
    running += 1;
    const startedAt = Date.now();
    const controller = new AbortController();
    res.once('close', () => { if (!res.writableEnded) controller.abort(); });
    let label = '- -';
    let failure: JobFailure | undefined;
    try {
      failure = await handleRun(req, res, controller.signal, (value) => { label = value; });
    } catch {
      failure = jobFailure('codex_failed', 'Lỗi nội bộ của worker');
      sendFailure(res, failure);
    } finally {
      running -= 1;
      log(`${label} ${failure ? failure.code : 'ok'} ${Date.now() - startedAt}`);
    }
  };

  const handleRun = async (req: IncomingMessage, res: ServerResponse, signal: AbortSignal, setLabel: (value: string) => void) => {
    let parsed: ReturnType<typeof parseRequest>;
    try {
      parsed = parseRequest(await readRequestBody(req, maxBodyBytes));
    } catch (error) {
      const tooLarge = error instanceof BodyTooLargeError;
      const failure = jobFailure('bad_request', tooLarge ? 'Body vượt giới hạn cho phép' : 'Không đọc được body');
      sendFailure(res, failure, tooLarge ? 413 : 400);
      return failure;
    }
    if (!parsed.ok) { sendFailure(res, parsed.failure); return parsed.failure; }
    const request = parsed.request;
    setLabel(`${request.jobId} ${request.feature}`);
    const available = await readMemory();
    const floor = Math.max(request.limits.minFreeMemoryMb, env.AI_WORKER_MIN_FREE_MEMORY_MB_FLOOR);
    if (available !== null && available < floor) {
      const failure = jobFailure('low_memory', `Máy chủ còn ${available} MB RAM trống, cần tối thiểu ${floor} MB`);
      sendFailure(res, failure);
      return failure;
    }
    const result = await runCodexJob(request, { executable: deps.executable, token: env.AI_WORKER_TOKEN,
      maxTimeoutSeconds: env.AI_WORKER_MAX_TIMEOUT_SECONDS, tmpRoot: deps.tmpRoot }, signal);
    if (result.ok) { sendJson(res, 200, result); return undefined; }
    sendFailure(res, result);
    return result;
  };

  const server = createServer((req, res) => {
    const route = (req.method ?? 'GET') + ' ' + (req.url ?? '/').split('?')[0];
    const task = route === 'GET /health' ? health(res) : route === 'POST /run' ? run(req, res)
      : Promise.resolve(sendFailure(res, jobFailure('bad_request', 'Không tìm thấy đường dẫn'), 404));
    task.catch(() => sendFailure(res, jobFailure('codex_failed', 'Lỗi nội bộ của worker')));
  });
  server.requestTimeout = REQUEST_RECEIVE_TIMEOUT_MS;
  return server;
};

const parseRequest = (raw: Buffer): { ok: true; request: ReturnType<typeof aiWorkerRunRequestSchema.parse> } | { ok: false; failure: JobFailure } => {
  let json: unknown;
  try {
    json = JSON.parse(raw.toString('utf8'));
  } catch {
    return { ok: false, failure: jobFailure('bad_request', 'Body không phải JSON hợp lệ') };
  }
  const result = aiWorkerRunRequestSchema.safeParse(json);
  if (result.success) return { ok: true, request: result.data };
  const where = [...new Set(result.error.issues.map((issue) => issue.path.join('.') || '(root)'))].slice(0, 10).join(', ');
  return { ok: false, failure: jobFailure('bad_request', `Request sai cấu trúc tại: ${where}`) };
};
