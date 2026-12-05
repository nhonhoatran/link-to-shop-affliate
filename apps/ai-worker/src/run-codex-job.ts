import { isolateCodex, runCodexExec } from '@under30ss/codex-runner';
import type { AiWorkerRunRequest, AiWorkerRunResponse } from '@under30ss/shared';
import { checkFeatureOutput } from './feature-output-registry';
import { classifyJobError, jobFailure } from './job-failure';
import { InvalidImageError, createJobWorkspace } from './job-workspace';

export interface JobContext {
  executable: string;
  token: string;
  maxTimeoutSeconds: number;
  /** Parent directory of the per-job workspace; defaults to os.tmpdir() (a tmpfs in the container). */
  tmpRoot?: string;
}

const ISOLATION_OUTPUT_BYTES = 64 * 1024;
// JSONL events repeat the final message and add reasoning items, so the process stream gets headroom over the answer limit.
const STREAM_HEADROOM = 3;

export const runCodexJob = async (
  request: AiWorkerRunRequest, context: JobContext, clientSignal: AbortSignal,
): Promise<AiWorkerRunResponse> => {
  const { provider, limits } = request;
  const secrets = [provider.apiKey, context.token];
  const startedAt = Date.now();
  const totalMs = Math.min(limits.timeoutSeconds, context.maxTimeoutSeconds) * 1000;
  // One deadline for the whole job: both `mcp list` probes and `exec` draw from the same budget.
  const deadline = AbortSignal.timeout(totalMs);
  const signal = AbortSignal.any([clientSignal, deadline]);
  const remainingMs = () => Math.max(1, totalMs - (Date.now() - startedAt));
  const answerLimitBytes = limits.maxOutputKb * 1024;
  let workspace: Awaited<ReturnType<typeof createJobWorkspace>> | undefined;
  try {
    workspace = await createJobWorkspace(request, context.tmpRoot);
    // The base64 payloads are on disk now; release them so they are not held in memory for the whole Codex run.
    request.images.length = 0;
    const isolated = await isolateCodex({
      executable: context.executable, env: workspace.childEnv(),
      timeoutMs: remainingMs(), maxOutputBytes: ISOLATION_OUTPUT_BYTES, secrets,
    }, workspace.directory, signal);
    const text = await runCodexExec({
      ...isolated, env: workspace.childEnv(provider.apiKey), cwd: workspace.directory, prompt: request.prompt, images: workspace.imagePaths,
      schemaPath: workspace.schemaPath, outputPath: workspace.outputPath, model: provider.model,
      timeoutMs: remainingMs(), maxOutputBytes: answerLimitBytes * STREAM_HEADROOM, signal, secrets,
      failurePrefix: 'Codex chưa chạy được.',
    });
    if (Buffer.byteLength(text) > answerLimitBytes) return jobFailure('invalid_output', 'Kết quả của model vượt giới hạn dung lượng');
    const checked = checkFeatureOutput(request.feature, text);
    if (!checked.ok) return jobFailure('invalid_output', checked.message, secrets);
    return { ok: true, output: checked.output, durationMs: Date.now() - startedAt };
  } catch (error) {
    if (error instanceof InvalidImageError) return jobFailure('bad_request', error.message);
    return classifyJobError(error, { deadlineHit: deadline.aborted, clientGone: clientSignal.aborted }, secrets);
  } finally {
    await workspace?.dispose().catch(() => undefined);
  }
};
