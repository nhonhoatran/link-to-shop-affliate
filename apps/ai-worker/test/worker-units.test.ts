import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildCodexConfigToml, tomlString } from '../src/codex-home-config';
import { checkFeatureOutput } from '../src/feature-output-registry';
import { InvalidImageError, createJobWorkspace } from '../src/job-workspace';
import { parseMemAvailableMb } from '../src/memory-guard';
import { isAuthorized } from '../src/request-auth';
import { loadWorkerEnv } from '../src/worker-env';
import { API_KEY, PNG_BASE64, TOKEN, makeTempDirectory, readAllFiles, runRequest } from './worker-test-helpers';

describe('TOML generation', () => {
  it('escapes quotes, backslashes, newlines and other control characters', () => {
    expect(tomlString('a"b')).toBe('"a\\"b"');
    expect(tomlString('a\\b')).toBe('"a\\\\b"');
    expect(tomlString('a\nb\r\tc')).toBe('"a\\nb\\r\\tc"');
    expect(tomlString('a\u0001b')).toBe('"a\\u0001b"');
  });
  it('cannot be broken out of by an injected value and never contains the key', () => {
    const toml = buildCodexConfigToml({ baseUrl: 'https://x.test/v1', model: 'm"\nmodel_provider = "evil' });
    expect(toml.split('\n').filter((line) => line.startsWith('model_provider'))).toEqual(['model_provider = "u30"']);
    expect(toml).toContain('env_key = "U30_AI_API_KEY"');
    expect(toml).not.toContain(API_KEY);
  });
});

describe('request authorization', () => {
  it('accepts only the exact bearer token', () => {
    expect(isAuthorized(`Bearer ${TOKEN}`, TOKEN)).toBe(true);
    expect(isAuthorized(`Bearer ${TOKEN}x`, TOKEN)).toBe(false);
    expect(isAuthorized(TOKEN, TOKEN)).toBe(false);
    expect(isAuthorized(undefined, TOKEN)).toBe(false);
    expect(isAuthorized('Bearer ', TOKEN)).toBe(false);
  });
});

describe('environment and memory parsing', () => {
  it('applies defaults, enforces the token length and hides the token in errors', () => {
    expect(loadWorkerEnv({ AI_WORKER_TOKEN: TOKEN })).toMatchObject({ PORT: 4100, AI_WORKER_MAX_CONCURRENCY: 1,
      AI_WORKER_MAX_REQUEST_MB: 40, AI_WORKER_MAX_TIMEOUT_SECONDS: 900, AI_WORKER_MIN_FREE_MEMORY_MB_FLOOR: 300, CODEX_EXECUTABLE: 'codex' });
    expect(() => loadWorkerEnv({ AI_WORKER_TOKEN: 'short-secret' })).toThrow('at least 32');
    expect(() => loadWorkerEnv({ AI_WORKER_TOKEN: 'short-secret' })).not.toThrow(/short-secret/);
    expect(() => loadWorkerEnv({ AI_WORKER_TOKEN: 'change-me-ai-worker-token-at-least-32-chars' })).toThrow('placeholder');
    expect(() => loadWorkerEnv({ AI_WORKER_TOKEN: TOKEN, AI_WORKER_MAX_CONCURRENCY: '5' })).toThrow();
    expect(() => loadWorkerEnv({ AI_WORKER_TOKEN: TOKEN, AI_WORKER_MAX_REQUEST_MB: '65' })).toThrow();
  });
  it('reads MemAvailable from meminfo text', () => {
    expect(parseMemAvailableMb('MemTotal: 3072612 kB\nMemAvailable:    1992294 kB\n')).toBe(1945);
    expect(parseMemAvailableMb('MemTotal: 3072612 kB\n')).toBeNull();
  });
});

describe('feature output check', () => {
  it('accepts valid output and rejects bad JSON or schema without echoing content', () => {
    expect(checkFeatureOutput('connectionTest', '{"ok":true,"echo":"pong"}')).toEqual({ ok: true, output: { ok: true, echo: 'pong' } });
    const notJson = checkFeatureOutput('connectionTest', `secret ${API_KEY}`);
    expect(notJson.ok).toBe(false);
    const wrong = checkFeatureOutput('connectionTest', JSON.stringify({ ok: true, echo: 'x', extra: API_KEY }));
    expect(wrong.ok).toBe(false);
    expect(JSON.stringify([notJson, wrong])).not.toContain(API_KEY);
  });
});

describe('job workspace', () => {
  const cleanups: Array<() => Promise<void>> = [];
  afterEach(async () => { await Promise.all(cleanups.splice(0).map((cleanup) => cleanup())); });

  it('lays out worker-named files, keeps the key off disk and removes everything on dispose', async () => {
    const temp = await makeTempDirectory();
    cleanups.push(temp.cleanup);
    const workspace = await createJobWorkspace(runRequest({ images: [{ mediaType: 'image/png', dataBase64: PNG_BASE64 }] }), temp.jobsRoot);
    expect(workspace.imagePaths.map((file) => path.basename(file))).toEqual(['image-1.png']);
    expect((await readdir(workspace.directory)).sort()).toEqual(['codex-home', 'home', 'images', 'schema.json', 'tmp']);
    expect(await readFile(path.join(workspace.directory, 'codex-home', 'config.toml'), 'utf8')).toContain('base_url = "https://gateway.example.com/v1"');
    if (process.platform !== 'win32') expect((await stat(workspace.imagePaths[0]!)).mode & 0o777).toBe(0o600);
    for (const content of await readAllFiles(workspace.directory)) expect(content.includes(API_KEY)).toBe(false);
    const env = workspace.childEnv(API_KEY);
    expect(Object.keys(env).sort()).toEqual(['CODEX_HOME', 'HOME', 'LANG', 'PATH', 'TMPDIR', 'U30_AI_API_KEY']);
    expect(env.U30_AI_API_KEY).toBe(API_KEY);
    await workspace.dispose();
    expect(await readdir(temp.jobsRoot)).toEqual([]);
  });
  it('rejects an image whose bytes do not match the declared type and leaves nothing behind', async () => {
    const temp = await makeTempDirectory();
    cleanups.push(temp.cleanup);
    const bad = runRequest({ images: [{ mediaType: 'image/jpeg', dataBase64: PNG_BASE64 }] });
    await expect(createJobWorkspace(bad, temp.jobsRoot)).rejects.toBeInstanceOf(InvalidImageError);
    expect(await readdir(temp.jobsRoot)).toEqual([]);
  });
});
