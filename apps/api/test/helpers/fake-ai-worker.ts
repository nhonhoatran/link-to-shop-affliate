import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { AiWorkerRunRequest } from '@under30ss/shared';

export const FAKE_WORKER_TOKEN = 'fake-worker-token-0123456789-abcdefghijklmnop';

export interface WorkerReply {
  status: number;
  body: unknown;
  /** Drop the connection without answering. */
  drop?: boolean;
}

export interface FakeWorker {
  url: string;
  requests: AiWorkerRunRequest[];
  headers: IncomingHttpHeaders[];
  /** Highest number of /run requests in flight at once. */
  maxActive: number;
  /** Request ids whose connection closed before the worker answered, with the time it was noticed. */
  closedEarly: { jobId: string; at: number }[];
  /** Replaces the default answer; receives the parsed request. */
  reply: ((request: AiWorkerRunRequest) => Promise<WorkerReply> | WorkerReply) | null;
  delayMs: number;
  /** Answers as soon as the headers arrive, without reading the body, then drops the socket (a worker that is busy or low on RAM). */
  earlyReject: WorkerReply | null;
  earlyRejects: number;
  health: { maxConcurrent: number; running: number };
  stop(): Promise<void>;
}

const outputFor = (request: AiWorkerRunRequest): unknown => {
  if (request.feature === 'content') {
    return { caption: 'c', hashtags: '#a', pinnedComment: 'Link: {{link}}', reviewReasons: [] };
  }
  const echo = /"echo":\s*"([^"]+)"/.exec(request.prompt)?.[1] ?? '';
  return { ok: true, echo };
};

export const startFakeWorker = async (): Promise<FakeWorker> => {
  let active = 0;
  const worker: FakeWorker = {
    url: '', requests: [], headers: [], maxActive: 0, closedEarly: [], reply: null, delayMs: 0, earlyReject: null, earlyRejects: 0,
    health: { maxConcurrent: 4, running: 0 }, stop: async () => undefined,
  };
  const server: Server = createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, codexVersion: 'codex-fake 1.0', freeMemoryMb: 1500, ...worker.health }));
      return;
    }
    if (worker.earlyReject) {
      worker.earlyRejects += 1;
      res.writeHead(worker.earlyReject.status, { 'Content-Type': 'application/json', Connection: 'close' });
      res.end(JSON.stringify(worker.earlyReject.body), () => req.socket.destroy());
      return;
    }
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const request = JSON.parse(Buffer.concat(chunks).toString('utf8')) as AiWorkerRunRequest;
      worker.requests.push(request);
      worker.headers.push(req.headers);
      active += 1;
      worker.maxActive = Math.max(worker.maxActive, active);
      let answered = false;
      res.on('close', () => {
        if (!answered) worker.closedEarly.push({ jobId: request.jobId, at: Date.now() });
      });
      void (async () => {
        await new Promise((resolve) => setTimeout(resolve, worker.delayMs));
        if (res.destroyed) return;
        const reply = worker.reply ? await worker.reply(request) : { status: 200, body: { ok: true, output: outputFor(request), durationMs: 5 } };
        answered = true;
        if (reply.drop) {
          res.socket?.destroy();
          return;
        }
        res.writeHead(reply.status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(reply.body));
      })().finally(() => {
        active -= 1;
      });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  worker.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  worker.stop = () => new Promise<void>((resolve) => {
    server.closeAllConnections();
    server.close(() => resolve());
  });
  return worker;
};

export const waitFor = async <T>(read: () => Promise<T | undefined | false> | T | undefined | false, timeoutMs = 15_000): Promise<T> => {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await read();
    if (value) return value;
    if (Date.now() > deadline) throw new Error('waitFor timed out');
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
};
