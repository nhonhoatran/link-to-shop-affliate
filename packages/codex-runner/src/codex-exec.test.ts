import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runCodexExec, type CodexExecInput } from './codex-exec';
import { codexEnvironment } from './codex-isolation';

const fake = path.resolve(__dirname, '../test/fixtures/fake-codex.mjs');
let directory = '';
beforeEach(async () => { directory = await mkdtemp(path.join(tmpdir(), 'u30-runner-test-')); });
afterEach(async () => { await rm(directory, { recursive: true, force: true }); });

const input = (env: Record<string, string>, overrides: Partial<CodexExecInput> = {}): CodexExecInput => ({
  executable: process.execPath, args: [fake, '--no-daemon', '-a', 'never'], env: { ...codexEnvironment(), ...env },
  cwd: directory, prompt: 'prompt body', images: [], schemaPath: path.join(directory, 'schema.json'),
  outputPath: path.join(directory, 'result.json'), model: 'test-model', timeoutMs: 5000, maxOutputBytes: 64 * 1024,
  signal: new AbortController().signal, ...overrides,
});

describe('runCodexExec against a real fake-codex process', () => {
  it('returns the final message text and sends the prompt over stdin with the full exec argv', async () => {
    const text = await runCodexExec(input({ FAKE_CODEX_MODE: 'echo' }, { images: ['a.png', 'b.png'] }));
    const echoed = JSON.parse(text) as { prompt: string; images: string[]; argv: string[] };
    expect(echoed.prompt).toBe('prompt body');
    expect(echoed.images).toEqual(['a.png', 'b.png']);
    expect(echoed.argv).toEqual(expect.arrayContaining(['--no-daemon', '-a', 'never', 'exec', '--sandbox', 'read-only',
      '--skip-git-repo-check', '--ephemeral', '--ignore-rules', '--json', '--output-schema', '--model', 'test-model', '-']));
    expect(echoed.argv.indexOf('exec')).toBeGreaterThan(echoed.argv.indexOf('never'));
    expect(echoed.argv.at(-1)).toBe('-');
  });
  it('rejects tool events and fatal stream errors, scrubbing exact secrets from the message', async () => {
    await expect(runCodexExec(input({ FAKE_CODEX_MODE: 'tool' }))).rejects.toThrow('ngoài phạm vi');
    await expect(runCodexExec(input({ FAKE_CODEX_MODE: 'untyped-item' }))).rejects.toThrow('ngoài phạm vi');
    const secret = 'provider-key-Z9y8x7w6';
    const error = await runCodexExec(input({ FAKE_CODEX_MODE: 'fail', FAKE_CODEX_FAILURE: `bad key ${secret}` },
      { secrets: [secret], failurePrefix: 'Codex lỗi.' })).catch((caught: Error) => caught);
    expect((error as Error).message).toMatch(/^Codex lỗi\. bad key \[REDACTED\]$/);
  });
  it('scrubs exact secrets from a non-JSON stdout line that breaks the event parser', async () => {
    // The secret starts the line so V8's JSON.parse error snippet (which quotes the start of the bad line) includes it.
    const secret = 'Ab3dE6fG';
    const outcome = await runCodexExec(input({ FAKE_CODEX_MODE: 'raw-line', FAKE_CODEX_FAILURE: `${secret} gateway rejected` },
      { secrets: [secret] })).then(() => new Error('unexpectedly resolved'), (caught: Error) => caught);
    expect(outcome.message).not.toContain(secret);
  });
  it('accepts a nonfatal error item and scrubs credentials from a failing exit', async () => {
    await expect(runCodexExec(input({ FAKE_CODEX_MODE: 'soft-error' }))).resolves.toBe('{"ok":true}');
    const error = await runCodexExec(input({ FAKE_CODEX_MODE: 'stderr-fail', FAKE_CODEX_FAILURE: 'Bearer imp_1234567890abcdef' })).catch((caught: Error) => caught);
    expect((error as Error).message).toBe('Codex chưa chạy được. Bearer [REDACTED]');
  });
  it('stops on timeout and on an output flood', async () => {
    await expect(runCodexExec(input({ FAKE_CODEX_MODE: 'hang' }, { timeoutMs: 300 }))).rejects.toThrow('thời gian chờ');
    await expect(runCodexExec(input({ FAKE_CODEX_MODE: 'flood' }, { maxOutputBytes: 4096 }))).rejects.toThrow('vượt giới hạn');
  });
  it('reports an externally killed process (exit 137) distinctly', async () => {
    await expect(runCodexExec(input({ FAKE_CODEX_MODE: 'oom' }))).rejects.toThrow('exit 137');
  });
  it('bounds the final message file', async () => {
    const big = JSON.stringify({ pad: 'x'.repeat(5000) });
    await expect(runCodexExec(input({ FAKE_CODEX_MODE: 'ok', FAKE_CODEX_OUTPUT: big }, { maxOutputBytes: 4096 }))).rejects.toThrow('giới hạn');
  });
  it('cancels through the abort signal', async () => {
    const controller = new AbortController();
    const pending = runCodexExec(input({ FAKE_CODEX_MODE: 'hang' }, { signal: controller.signal }));
    setTimeout(() => controller.abort(), 200);
    await expect(pending).rejects.toThrow('Đã hủy');
  });
});
