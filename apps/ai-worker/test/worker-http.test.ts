import { afterEach, describe, expect, it } from 'vitest';
import { TOKEN, API_KEY, postRun, runRequest, startWorker, workerEnv } from './worker-test-helpers';

let stop: (() => Promise<void>) | undefined;
afterEach(async () => { await stop?.(); stop = undefined; });
const start = async (...args: Parameters<typeof startWorker>) => { const worker = await startWorker(...args); stop = worker.close; return worker; };

describe('worker HTTP boundary', () => {
  it('serves health without credentials', async () => {
    const worker = await start({ readMemAvailableMb: async () => 1234 });
    const body = await (await fetch(`${worker.url}/health`)).json();
    expect(body).toEqual({ ok: true, codexVersion: 'codex-cli fake', running: 0, maxConcurrent: 1, freeMemoryMb: 1234 });
  });
  it('rejects missing, wrong and malformed credentials with 401 and a generic message', async () => {
    const worker = await start();
    for (const token of [null, 'wrong-token', `${TOKEN}x`]) {
      const response = await postRun(worker.url, runRequest(), token);
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({ ok: false, code: 'bad_request', retryable: false });
    }
  });
  it('answers 400 for invalid JSON or schema without echoing the body', async () => {
    const worker = await start();
    const notJson = await postRun(worker.url, `{"secret":"${API_KEY}"`);
    expect(notJson.status).toBe(400);
    const extra = await postRun(worker.url, { ...runRequest(), surprise: API_KEY });
    expect(extra.status).toBe(400);
    const shortTimeout = await postRun(worker.url, runRequest({ limits: { timeoutSeconds: 1, maxOutputKb: 64, minFreeMemoryMb: 300 } }));
    expect(shortTimeout.status).toBe(400);
    const texts = [await notJson.text(), await extra.text(), await shortTimeout.text()];
    for (const text of texts) expect(text).not.toContain(API_KEY);
    expect(texts[2]).toContain('limits.timeoutSeconds');
  });
  it('answers 413 bad_request when the body exceeds the configured cap', async () => {
    const worker = await start({ env: workerEnv({ AI_WORKER_MAX_REQUEST_MB: 1 }) });
    const response = await postRun(worker.url, runRequest({ prompt: 'x'.repeat(1.2 * 1024 * 1024) }));
    expect(response.status).toBe(413);
    expect(await response.json()).toMatchObject({ ok: false, code: 'bad_request', retryable: false });
  });
  it('answers 503 low_memory (retryable) using the larger of the request limit and the floor, before spawning anything', async () => {
    const logs: string[] = [];
    const worker = await start({ logs, readMemAvailableMb: async () => 350 });
    const response = await postRun(worker.url, runRequest({ limits: { timeoutSeconds: 30, maxOutputKb: 64, minFreeMemoryMb: 500 } }));
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ ok: false, code: 'low_memory', retryable: true });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatch(/^0123456789abcdef01234567 connectionTest low_memory \d+$/);
  });
  it('rejects on the env floor before reading the body', async () => {
    const logs: string[] = [];
    const worker = await start({ logs, readMemAvailableMb: async () => 100 });
    const response = await postRun(worker.url, 'not even json');
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: 'low_memory', retryable: true });
    expect(logs[0]).toMatch(/^- - low_memory \d+$/);
  });
  it('skips the memory check where /proc/meminfo is unavailable (reader returns null)', async () => {
    const worker = await start({ executable: 'definitely-not-a-real-codex-binary', readMemAvailableMb: async () => null });
    const response = await postRun(worker.url, runRequest());
    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({ code: 'codex_failed' });
  });
  it('returns 404 for unknown routes', async () => {
    const worker = await start();
    expect((await fetch(`${worker.url}/nope`)).status).toBe(404);
  });
});
