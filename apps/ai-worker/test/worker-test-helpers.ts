import { chmod, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { AiWorkerRunRequest } from '@under30ss/shared';
import { createWorkerServer, type WorkerServerDeps } from '../src/create-worker-server';

export const TOKEN = 'worker-token-0123456789-abcdefghijklmnop';
export const API_KEY = 'provider-key-Qx7Lm2Vb9Rt4';
export const fakeCodex = path.resolve(__dirname, '../../../packages/codex-runner/test/fixtures/fake-codex.mjs');

export const PNG_BASE64 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]).toString('base64');

export const runRequest = (overrides: Partial<AiWorkerRunRequest> = {}): AiWorkerRunRequest => ({
  jobId: '0123456789abcdef01234567', feature: 'connectionTest', prompt: 'say pong', images: [],
  provider: { baseUrl: 'https://gateway.example.com/v1', model: 'gpt-test', apiKey: API_KEY },
  limits: { timeoutSeconds: 30, maxOutputKb: 64, minFreeMemoryMb: 300 }, ...overrides,
});

const quote = (value: string) => `'${value.replaceAll("'", "'\\''")}'`;

/** POSIX-only: a spawnable executable that runs fake-codex.mjs with fixed FAKE_CODEX_* variables. */
export const makeLauncher = async (directory: string, vars: Record<string, string> = {}): Promise<string> => {
  const file = path.join(directory, `codex-${Math.random().toString(36).slice(2)}`);
  const exports = Object.entries(vars).map(([name, value]) => `export ${name}=${quote(value)}`).join('\n');
  await writeFile(file, `#!/bin/sh\n${exports}\nexec ${quote(process.execPath)} ${quote(fakeCodex)} "$@"\n`);
  await chmod(file, 0o755);
  return file;
};

export const makeTempDirectory = async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'u30-worker-test-'));
  await mkdir(path.join(directory, 'jobs'));
  return { directory, jobsRoot: path.join(directory, 'jobs'), cleanup: () => rm(directory, { recursive: true, force: true }) };
};

export const workerEnv = (overrides: Partial<WorkerServerDeps['env']> = {}): WorkerServerDeps['env'] => ({
  AI_WORKER_TOKEN: TOKEN, AI_WORKER_MAX_CONCURRENCY: 1, AI_WORKER_MAX_REQUEST_MB: 1,
  AI_WORKER_MAX_TIMEOUT_SECONDS: 30, AI_WORKER_MIN_FREE_MEMORY_MB_FLOOR: 300, ...overrides,
});

export const startWorker = async (deps: Partial<WorkerServerDeps> & { logs?: string[] } = {}) => {
  const logs = deps.logs ?? [];
  const server = createWorkerServer({ env: workerEnv(), executable: 'unused', codexVersion: 'codex-cli fake',
    readMemAvailableMb: async () => null, log: (line) => logs.push(line), ...deps });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return { server, port, url: `http://127.0.0.1:${port}`, logs,
    close: () => new Promise<void>((resolve) => { server.closeAllConnections(); server.close(() => resolve()); }) };
};

export const postRun = (url: string, body: unknown, token: string | null = TOKEN) => fetch(`${url}/run`, {
  method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body),
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
});

export const readAllFiles = async (directory: string): Promise<Buffer[]> => {
  const found: Buffer[] = [];
  for (const entry of await readdir(directory, { withFileTypes: true, recursive: true }).catch(() => [])) {
    if (entry.isFile()) found.push(await readFile(path.join(entry.parentPath, entry.name)).catch(() => Buffer.alloc(0)));
  }
  return found;
};

export const waitFor = async (check: () => Promise<boolean>, timeoutMs = 10_000) => {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)); }
  throw new Error('waitFor timed out');
};
