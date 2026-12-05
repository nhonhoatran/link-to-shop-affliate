import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { POSTER_ANALYSIS_JSON_SCHEMA, posterAnalysisSchema, resolveCodexModel, type DesktopSettings, type PosterAnalysis } from '@under30ss/shared';
import { codexEnvironment, codexExecutable, isolateCodex, redactRuntimeError, runCodexExec } from '@under30ss/codex-runner';

export { redactRuntimeError };

export const analyzePoster = async (
  sourcePath: string, settings: DesktopSettings, workRoot: string, signal: AbortSignal,
): Promise<PosterAnalysis> => {
  if (/u30_import_[A-Za-z0-9_-]{16,}/.test(settings.prompt.text)) throw new Error('Prompt chứa token website; hãy xóa token khỏi prompt trước khi phân tích');
  await mkdir(workRoot, { recursive: true });
  const directory = await mkdtemp(path.join(workRoot, 'analysis-'));
  try {
    const image = path.join(directory, 'input.png');
    const schema = path.join(directory, 'schema.json');
    const output = path.join(directory, 'result.json');
    await copyFile(sourcePath, image);
    await writeFile(schema, JSON.stringify(POSTER_ANALYSIS_JSON_SCHEMA));
    const { analysisTimeoutMs: timeoutMs, maxOutputBytes } = settings.limits;
    const isolated = await isolateCodex({ executable: codexExecutable(settings.cli.executable), profile: settings.cli.profile || undefined,
      env: codexEnvironment(), timeoutMs, maxOutputBytes }, directory, signal);
    const text = await runCodexExec({ ...isolated, cwd: directory, signal, prompt: settings.prompt.text, images: [image],
      schemaPath: schema, outputPath: output, model: resolveCodexModel(settings.cli.model), timeoutMs, maxOutputBytes,
      failurePrefix: 'Codex chưa phân tích được ảnh.' });
    return posterAnalysisSchema.parse(JSON.parse(text));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Không phân tích được ảnh';
    // eslint-disable-next-line preserve-caught-error -- Raw provider causes may contain credentials.
    throw new Error(redactRuntimeError(message));
  } finally {
    // Only the private directory allocated above is removed; source files stay untouched.
    await rm(directory, { recursive: true, force: true });
  }
};
