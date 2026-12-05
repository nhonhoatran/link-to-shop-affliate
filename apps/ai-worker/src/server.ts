import { runBoundedProcess, codexExecutable } from '@under30ss/codex-runner';
import { createWorkerServer } from './create-worker-server';
import { loadWorkerEnv } from './worker-env';

const readCodexVersion = async (executable: string): Promise<string | null> => {
  try {
    const result = await runBoundedProcess({ executable, args: ['--version'], cwd: process.cwd(),
      env: { PATH: process.env.PATH }, timeoutMs: 15_000, maxOutputBytes: 4096, signal: new AbortController().signal });
    return result.exitCode === 0 ? result.stdout.trim().slice(0, 100) || null : null;
  } catch {
    return null;
  }
};

const main = async () => {
  const env = loadWorkerEnv();
  const executable = codexExecutable(env.CODEX_EXECUTABLE);
  const codexVersion = await readCodexVersion(executable);
  const server = createWorkerServer({ env, executable, codexVersion });
  server.listen(env.PORT, '0.0.0.0', () => {
    process.stdout.write(`ai-worker listening on ${env.PORT}, codex ${codexVersion ?? 'unavailable'}\n`);
  });
  const shutdown = () => {
    // Closing connections aborts running jobs, which kills their process groups.
    server.close(() => process.exit(0));
    server.closeAllConnections();
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
};

main().catch((error: unknown) => {
  process.stderr.write(`ai-worker failed to start: ${error instanceof Error ? error.message : 'unknown error'}\n`);
  process.exit(1);
});
