import { CODEX_CANCELLED_MESSAGE, CODEX_KILLED_MESSAGE, CODEX_TIMEOUT_MESSAGE, redactRuntimeError } from '@under30ss/codex-runner';
import type { AiWorkerFailureCode, AiWorkerRunResponse } from '@under30ss/shared';

export type JobFailure = Extract<AiWorkerRunResponse, { ok: false }>;

const RETRYABLE: readonly AiWorkerFailureCode[] = ['low_memory', 'busy'];

export const HTTP_STATUS: Record<AiWorkerFailureCode, number> = {
  bad_request: 400, busy: 503, low_memory: 503, timeout: 504, cancelled: 499, invalid_output: 422, codex_failed: 500,
};

export const jobFailure = (code: AiWorkerFailureCode, message: string, secrets: readonly string[] = []): JobFailure => ({
  ok: false, code, message: redactRuntimeError(message, secrets), retryable: RETRYABLE.includes(code),
});

export const OUT_OF_MEMORY_MESSAGE = 'out_of_memory: Codex bị hệ điều hành dừng vì thiếu bộ nhớ';

export const classifyJobError = (
  error: unknown, state: { deadlineHit: boolean; clientGone: boolean }, secrets: readonly string[],
): JobFailure => {
  const message = error instanceof Error ? error.message : String(error);
  if (state.clientGone || (message.includes(CODEX_CANCELLED_MESSAGE) && !state.deadlineHit)) return jobFailure('cancelled', 'Job đã bị hủy');
  if (state.deadlineHit || message.includes(CODEX_TIMEOUT_MESSAGE)) return jobFailure('timeout', 'Hết thời gian xử lý của job');
  if (message.includes(CODEX_KILLED_MESSAGE)) return jobFailure('codex_failed', OUT_OF_MEMORY_MESSAGE);
  return jobFailure('codex_failed', message, secrets);
};
