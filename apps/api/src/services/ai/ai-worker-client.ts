import http from 'node:http';
import https from 'node:https';
import { aiWorkerHealthSchema, aiWorkerRunResponseSchema, type AiWorkerHealth, type AiWorkerRunResponse } from '@under30ss/shared';

export interface RunOptions {
  signal: AbortSignal;
  timeoutMs: number;
}

/** The serialized request. The client takes the buffer out (sets it to null) so it is not kept alive while the job runs. */
export interface RunPayload {
  body: Buffer | null;
}

export interface AiWorkerClient {
  /** Never throws: transport problems come back as `ok: false` with a fixed message (no body, no headers). */
  run(payload: RunPayload, options: RunOptions): Promise<AiWorkerRunResponse>;
  /** Null when the worker does not answer in time or answers with something unexpected. */
  health(timeoutMs?: number): Promise<AiWorkerHealth | null>;
}

type Failure = Extract<AiWorkerRunResponse, { ok: false }>;

const MAX_RESPONSE_BYTES = 8 * 1024 * 1024;
const HEALTH_TIMEOUT_MS = 2000;

const failure = (code: Failure['code'], message: string, retryable = false): Failure => ({ ok: false, code, message, retryable });

interface RawResponse { status: number; text: string }

// node:http instead of fetch: undici caps the wait for response headers at 300 s, shorter than a long job.
// agent: false = one connection per job, so aborting one request can never disturb another.
const exchange = (
  url: URL,
  init: { method: 'GET' | 'POST'; headers: Record<string, string | number>; body?: Buffer; signal: AbortSignal },
): Promise<RawResponse> =>
  new Promise((resolve, reject) => {
    let responded = false;
    const transport = url.protocol === 'https:' ? https : http;
    const req = transport.request(url, { method: init.method, headers: init.headers, signal: init.signal, agent: false }, (res) => {
      responded = true;
      const chunks: Buffer[] = [];
      let size = 0;
      res.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > MAX_RESPONSE_BYTES) {
          req.destroy(new Error('Worker response too large'));
          return;
        }
        chunks.push(chunk);
      });
      res.on('end', () => resolve({ status: res.statusCode ?? 0, text: Buffer.concat(chunks).toString('utf8') }));
      res.on('error', reject);
    });
    // Tells the caller whether the worker had started answering when the connection broke.
    req.on('error', (error) => reject(Object.assign(error, { responded })));
    req.end(init.body);
  });

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

const failureForStatus = (status: number): Failure => {
  if (status === 401 || status === 403) return failure('bad_request', 'Worker AI từ chối token xác thực');
  if (status === 413) return failure('bad_request', 'Yêu cầu gửi tới worker AI quá lớn');
  return failure('codex_failed', `Worker AI trả mã lỗi ${status}`);
};

/** Runs `work` with a controller that aborts on the caller's signal or after `timeoutMs`. Plain timers instead of
 * AbortSignal.any/timeout: those composite signals crashed the Node process in long test runs on Windows. */
const withAbort = async <T>(
  caller: AbortSignal | undefined,
  timeoutMs: number,
  work: (signal: AbortSignal) => Promise<T>,
): Promise<{ value: T } | { error: unknown; timedOut: boolean }> => {
  const controller = new AbortController();
  let timedOut = false;
  const onCallerAbort = () => controller.abort();
  caller?.addEventListener('abort', onCallerAbort, { once: true });
  if (caller?.aborted) controller.abort();
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  try {
    return { value: await work(controller.signal) };
  } catch (error) {
    return { error, timedOut };
  } finally {
    clearTimeout(timer);
    caller?.removeEventListener('abort', onCallerAbort);
  }
};

export const createAiWorkerClient = (baseUrl: string, token: string): AiWorkerClient => {
  const endpoint = (path: string) => new URL(path, baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`);

  return {
    async run(payload, { signal, timeoutMs }) {
      const length = payload.body?.length ?? 0;
      const takeBody = (): Buffer => {
        const body = payload.body ?? Buffer.alloc(0);
        payload.body = null;
        return body;
      };
      const outcome = await withAbort(signal, timeoutMs, (linked) =>
        exchange(endpoint('run'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Content-Length': length, Authorization: `Bearer ${token}` },
          body: takeBody(),
          signal: linked,
        }),
      );
      if ('error' in outcome) {
        if (signal.aborted) return failure('cancelled', 'Job đã bị hủy');
        if (outcome.timedOut) return failure('timeout', 'Hết thời gian chờ worker AI');
        const { code, responded } = outcome.error as NodeJS.ErrnoException & { responded?: boolean };
        // A worker that is busy or short of RAM may answer before reading a large body; that surfaces as a reset.
        if (!responded && (code === 'ECONNRESET' || code === 'EPIPE')) return failure('busy', 'Worker AI đang bận, sẽ thử lại', true);
        return failure('codex_failed', `Không kết nối được worker AI${typeof code === 'string' ? ` (${code})` : ''}`);
      }
      const raw = outcome.value;
      const parsed = aiWorkerRunResponseSchema.safeParse(parseJson(raw.text));
      if (parsed.success) return parsed.data;
      return raw.status === 200 ? failure('codex_failed', 'Worker AI trả dữ liệu không hợp lệ') : failureForStatus(raw.status);
    },

    async health(timeoutMs = HEALTH_TIMEOUT_MS) {
      const outcome = await withAbort(undefined, timeoutMs, (signal) => exchange(endpoint('health'), { method: 'GET', headers: {}, signal }));
      if ('error' in outcome) return null;
      const parsed = aiWorkerHealthSchema.safeParse(parseJson(outcome.value.text));
      return outcome.value.status === 200 && parsed.success ? parsed.data : null;
    },
  };
};
