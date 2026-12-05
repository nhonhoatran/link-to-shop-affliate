import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CODEX_MODEL, POSTER_ANALYSIS_JSON_SCHEMA } from '@under30ss/shared';
import type * as runner from '@under30ss/codex-runner';
import { isolateCodex, runCodexExec } from '@under30ss/codex-runner';
import { analyzePoster } from '../../src/main/codex-adapter';
import { cleanupDirectories, imageFixture, posterFixture, settingsFixture, temporaryDirectory } from './test-fixtures';

vi.mock('@under30ss/codex-runner', async (importOriginal) => ({
  ...(await importOriginal<typeof runner>()), isolateCodex: vi.fn(), runCodexExec: vi.fn(),
}));
beforeEach(() => {
  vi.mocked(runCodexExec).mockReset();
  vi.mocked(isolateCodex).mockReset().mockResolvedValue({ executable: 'test-codex.exe', args: ['--no-daemon'], env: {} });
});
afterEach(cleanupDirectories);
const setup = async () => {
  const directory = await temporaryDirectory();
  const source = path.join(directory, 'original-sensitive-name.png');
  await writeFile(source, await imageFixture());
  const workRoot = path.join(directory, 'agent-work'); await mkdir(workRoot);
  return { source, workRoot, settings: settingsFixture(), signal: new AbortController().signal };
};
const answer = (result: unknown = posterFixture()) => vi.mocked(runCodexExec).mockImplementation(async () => JSON.stringify(result));

describe('Codex image analysis adapter', () => {
  it('rejects a website import token pasted into the prompt before starting the AI subprocess', async () => {
    const fixture = await setup();
    fixture.settings.prompt.text = `Do not send this credential: u30_import_${'x'.repeat(32)}`;
    await expect(analyzePoster(fixture.source, fixture.settings, fixture.workRoot, fixture.signal)).rejects.toThrow('token website');
    expect(isolateCodex).not.toHaveBeenCalled(); expect(runCodexExec).not.toHaveBeenCalled();
  });
  it('hands the isolated runtime only the copied image and schema, sends the prompt and cleans up its workspace', async () => {
    const fixture = await setup(); fixture.settings.cli.model = 'selected-model'; fixture.settings.cli.profile = 'chosen-profile';
    let schemaOnDisk: unknown;
    vi.mocked(runCodexExec).mockImplementation(async (input) => {
      schemaOnDisk = JSON.parse(await readFile(input.schemaPath, 'utf8'));
      return JSON.stringify(posterFixture());
    });
    expect(await analyzePoster(fixture.source, fixture.settings, fixture.workRoot, fixture.signal)).toEqual(posterFixture());
    const input = vi.mocked(runCodexExec).mock.calls[0]![0];
    expect(input).toMatchObject({ prompt: fixture.settings.prompt.text, model: 'selected-model', executable: 'test-codex.exe',
      timeoutMs: fixture.settings.limits.analysisTimeoutMs, maxOutputBytes: fixture.settings.limits.maxOutputBytes,
      failurePrefix: 'Codex chưa phân tích được ảnh.' });
    expect(input.images).toHaveLength(1);
    expect(path.basename(input.images[0]!)).toBe('input.png');
    expect(input.images).not.toContain(fixture.source);
    expect(schemaOnDisk).toEqual(JSON.parse(JSON.stringify(POSTER_ANALYSIS_JSON_SCHEMA)));
    expect(vi.mocked(isolateCodex).mock.calls[0]![0]).toMatchObject({ profile: 'chosen-profile',
      timeoutMs: fixture.settings.limits.analysisTimeoutMs, maxOutputBytes: fixture.settings.limits.maxOutputBytes });
    expect(await readdir(fixture.workRoot)).toEqual([]);
    expect((await readFile(fixture.source)).length).toBeGreaterThan(0);
  });
  it('omits the profile when none is configured', async () => {
    const fixture = await setup(); answer();
    await analyzePoster(fixture.source, fixture.settings, fixture.workRoot, fixture.signal);
    expect(vi.mocked(isolateCodex).mock.calls[0]![0].profile).toBeUndefined();
  });
  it.each(['', 'gpt-6-astra'])('always passes the supported default model explicitly for legacy model %s', async (model) => {
    const fixture = await setup(); answer(); fixture.settings.cli.model = model;
    await analyzePoster(fixture.source, fixture.settings, fixture.workRoot, fixture.signal);
    expect(vi.mocked(runCodexExec).mock.calls[0]![0].model).toBe(DEFAULT_CODEX_MODEL);
  });
  it('rejects malformed output and duplicate item identities, always cleaning the workspace', async () => {
    const fixture = await setup();
    const duplicate = posterFixture(); duplicate.items.push({ ...duplicate.items[0]! }); answer(duplicate);
    await expect(analyzePoster(fixture.source, fixture.settings, fixture.workRoot, fixture.signal)).rejects.toThrow('trùng');
    answer({ arbitrary: true });
    await expect(analyzePoster(fixture.source, fixture.settings, fixture.workRoot, fixture.signal)).rejects.toThrow();
    expect(await readdir(fixture.workRoot)).toEqual([]);
  });
  it('redacts provider credentials from runtime failures and still cleans up', async () => {
    const fixture = await setup();
    vi.mocked(runCodexExec).mockRejectedValue(new Error('Codex chưa phân tích được ảnh. Bearer imp_1234567890abcdef'));
    const error = await analyzePoster(fixture.source, fixture.settings, fixture.workRoot, fixture.signal).catch((caught: Error) => caught);
    expect((error as Error).message).toContain('[REDACTED]');
    expect((error as Error).message).not.toContain('imp_1234567890abcdef');
    expect(await readdir(fixture.workRoot)).toEqual([]);
  });
});
