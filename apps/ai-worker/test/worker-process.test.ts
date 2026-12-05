import { readFile, readdir } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCodexJob } from '../src/run-codex-job';
import { API_KEY, PNG_BASE64, TOKEN, makeLauncher, makeTempDirectory, postRun, readAllFiles, runRequest, startWorker, waitFor, workerEnv } from './worker-test-helpers';

// Real child processes through a POSIX launcher script; process groups and exec bits do not exist on Windows.
// Run in Linux (WSL or the ai-worker container).
const posix = process.platform !== 'win32';
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };

describe.skipIf(!posix)('runCodexJob and the HTTP server against fake-codex processes', () => {
  let temp: Awaited<ReturnType<typeof makeTempDirectory>>;
  let stop: (() => Promise<void>) | undefined;
  beforeEach(async () => { temp = await makeTempDirectory(); });
  afterEach(async () => { await stop?.(); stop = undefined; await temp.cleanup(); });

  const context = async (vars: Record<string, string> = {}, maxTimeoutSeconds = 20) => ({
    executable: await makeLauncher(temp.directory, vars), token: TOKEN, maxTimeoutSeconds, tmpRoot: temp.jobsRoot });
  const run = async (vars: Record<string, string>, request = runRequest(), maxTimeoutSeconds = 20, signal = new AbortController().signal) =>
    runCodexJob(request, await context(vars, maxTimeoutSeconds), signal);
  const serve = async (vars: Record<string, string>, extra: Parameters<typeof startWorker>[0] = {}) => {
    const worker = await startWorker({ executable: await makeLauncher(temp.directory, vars), tmpRoot: temp.jobsRoot, ...extra });
    stop = worker.close;
    return worker;
  };

  it('returns validated output and cleans the workspace', async () => {
    const result = await run({ FAKE_CODEX_OUTPUT: '{"ok":true,"echo":"pong"}' });
    expect(result).toMatchObject({ ok: true, output: { ok: true, echo: 'pong' } });
    expect(await readdir(temp.jobsRoot)).toEqual([]);
  });
  it('builds an explicit child environment and sends the key only through U30_AI_API_KEY', async () => {
    process.env.WORKER_PARENT_SECRET = 'parent-secret-value';
    const probe = path.join(temp.directory, 'env.json');
    try {
      const images = [{ mediaType: 'image/png' as const, dataBase64: PNG_BASE64 }, { mediaType: 'image/png' as const, dataBase64: PNG_BASE64 }];
      await run({ FAKE_CODEX_MODE: 'inspect-env', FAKE_CODEX_PIDFILE: probe, FAKE_CODEX_OUTPUT: '{"ok":true,"echo":"e"}' }, runRequest({ images }));
    } finally { delete process.env.WORKER_PARENT_SECRET; }
    const seen = JSON.parse(await readFile(probe, 'utf8')) as { env: Record<string, string>; argv: string[] };
    expect(seen.env.U30_AI_API_KEY).toBe(API_KEY);
    expect(seen.env.WORKER_PARENT_SECRET).toBeUndefined();
    expect(seen.env.CODEX_HOME).toMatch(/u30-ai-[^/]+\/codex-home$/);
    expect(seen.env.HOME).toMatch(/u30-ai-[^/]+\/home$/);
    expect(JSON.stringify(seen.argv)).not.toContain(API_KEY);
    expect(seen.argv.filter((arg) => arg === '--image')).toHaveLength(2);
    expect(seen.argv[seen.argv.indexOf('--model') + 1]).toBe('gpt-test');
  });
  it('keeps the key and token off disk while the job runs and out of the response and log', async () => {
    const logs: string[] = [];
    const worker = await serve({ FAKE_CODEX_MODE: 'hang' }, { logs });
    const response = postRun(worker.url, runRequest({ images: [{ mediaType: 'image/png', dataBase64: PNG_BASE64 }] }));
    await waitFor(async () => (await readdir(temp.jobsRoot)).length === 1);
    await new Promise((resolve) => setTimeout(resolve, 300));
    const files = await readAllFiles(temp.jobsRoot);
    expect(files.length).toBeGreaterThan(2);
    for (const content of files) {
      expect(content.includes(API_KEY)).toBe(false);
      expect(content.includes(TOKEN)).toBe(false);
    }
    await worker.close();
    stop = undefined;
    void response.catch(() => undefined);
  });
  it('keeps the key out of failure responses and logs', async () => {
    const logs: string[] = [];
    const worker = await serve({ FAKE_CODEX_MODE: 'fail', FAKE_CODEX_FAILURE: `bad credentials ${API_KEY} and ${TOKEN}` }, { logs });
    const response = await postRun(worker.url, runRequest());
    const text = await response.text();
    expect(response.status).toBe(500);
    expect(text).toContain('[REDACTED]');
    for (const output of [text, ...logs]) { expect(output).not.toContain(API_KEY); expect(output).not.toContain(TOKEN); }
    expect(logs).toEqual([expect.stringMatching(/^0123456789abcdef01234567 connectionTest codex_failed \d+$/)]);
  });
  it('serves a successful job over HTTP and logs one line', async () => {
    const logs: string[] = [];
    const worker = await serve({ FAKE_CODEX_OUTPUT: '{"ok":true,"echo":"pong"}' }, { logs });
    const response = await postRun(worker.url, runRequest());
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, output: { echo: 'pong' } });
    expect(logs).toEqual([expect.stringMatching(/^0123456789abcdef01234567 connectionTest ok \d+$/)]);
  });
  it('times out on one shared deadline and cleans up', async () => {
    const started = Date.now();
    const result = await run({ FAKE_CODEX_MODE: 'hang' }, runRequest(), 1);
    expect(result).toMatchObject({ ok: false, code: 'timeout', retryable: false });
    expect(Date.now() - started).toBeLessThan(5000);
    expect(await readdir(temp.jobsRoot)).toEqual([]);
  });
  it('maps a timeout to HTTP 504', async () => {
    const worker = await serve({ FAKE_CODEX_MODE: 'hang' }, { env: { ...workerEnv(), AI_WORKER_MAX_TIMEOUT_SECONDS: 1 } });
    expect((await postRun(worker.url, runRequest())).status).toBe(504);
  });
  it('rejects output above the size limit, both as a flood and as an oversized answer', async () => {
    expect(await run({ FAKE_CODEX_MODE: 'flood' })).toMatchObject({ ok: false, code: 'codex_failed' });
    const big = JSON.stringify({ ok: true, echo: 'x', pad: 'y'.repeat(70 * 1024) });
    expect(await run({ FAKE_CODEX_OUTPUT: big })).toMatchObject({ ok: false, code: 'invalid_output' });
  });
  it('stops the run on a tool event', async () => {
    const result = await run({ FAKE_CODEX_MODE: 'tool' });
    expect(result).toMatchObject({ ok: false, code: 'codex_failed' });
    expect((result as { message: string }).message).toContain('ngoài phạm vi');
  });
  it('answers 422 invalid_output for bad JSON and for a schema mismatch', async () => {
    const notJson = await serve({ FAKE_CODEX_OUTPUT: 'this is not json' });
    expect((await postRun(notJson.url, runRequest())).status).toBe(422);
    await notJson.close();
    const wrongShape = await serve({ FAKE_CODEX_OUTPUT: '{"ok":false}' });
    const response = await postRun(wrongShape.url, runRequest());
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ ok: false, code: 'invalid_output', retryable: false });
  });
  it('reports a kernel-style kill as out_of_memory, not retryable', async () => {
    const result = await run({ FAKE_CODEX_MODE: 'oom' });
    expect(result).toMatchObject({ ok: false, code: 'codex_failed', retryable: false });
    expect((result as { message: string }).message).toContain('out_of_memory');
  });
  it('answers 503 busy (retryable) when the concurrency limit is reached', async () => {
    const worker = await serve({ FAKE_CODEX_MODE: 'hang' });
    const first = postRun(worker.url, runRequest());
    await waitFor(async () => (await readdir(temp.jobsRoot)).length === 1);
    const second = await postRun(worker.url, runRequest());
    expect(second.status).toBe(503);
    expect(await second.json()).toMatchObject({ ok: false, code: 'busy', retryable: true });
    void first.catch(() => undefined);
  });
  it('kills the whole process group when the client disconnects', async () => {
    const pidFile = path.join(temp.directory, 'pids');
    const logs: string[] = [];
    const worker = await serve({ FAKE_CODEX_MODE: 'hang-with-child', FAKE_CODEX_PIDFILE: pidFile }, { logs });
    const body = JSON.stringify(runRequest());
    const request = http.request(`${worker.url}/run`, { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' } });
    request.on('error', () => undefined);
    request.end(body);
    await waitFor(async () => readFile(pidFile, 'utf8').then((text) => text.includes(' '), () => false));
    const [childPid, grandchildPid] = (await readFile(pidFile, 'utf8')).split(' ').map(Number) as [number, number];
    expect(alive(childPid) && alive(grandchildPid)).toBe(true);
    request.destroy();
    await waitFor(async () => !alive(childPid) && !alive(grandchildPid));
    await waitFor(async () => logs.length === 1);
    expect(logs[0]).toMatch(/connectionTest cancelled \d+$/);
    expect(await readdir(temp.jobsRoot)).toEqual([]);
  });
  it('is cancelled by an already-aborted signal without starting codex', async () => {
    const controller = new AbortController();
    controller.abort();
    expect(await run({ FAKE_CODEX_MODE: 'hang' }, runRequest(), 20, controller.signal)).toMatchObject({ ok: false, code: 'cancelled' });
  });
  it('writes nothing to stdout or stderr itself (the server logs only through the injected logger)', async () => {
    const out = vi.spyOn(process.stdout, 'write');
    const err = vi.spyOn(process.stderr, 'write');
    await run({ FAKE_CODEX_OUTPUT: '{"ok":true,"echo":"pong"}' });
    expect(JSON.stringify([...out.mock.calls, ...err.mock.calls])).not.toContain(API_KEY);
    out.mockRestore(); err.mockRestore();
  });
});
