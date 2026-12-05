import { runBoundedProcess } from './bounded-process';
import type { IsolatedCodex } from './codex-isolation';
import { readBoundedText } from './read-bounded-text';
import { redactRuntimeError } from './redact-secrets';

/** Codex ended by SIGKILL / exit 137 without our timeout or abort: usually the kernel OOM killer. */
export const CODEX_KILLED_MESSAGE = 'Codex bị hệ điều hành dừng đột ngột (SIGKILL/exit 137), nhiều khả năng do thiếu bộ nhớ';

const ALLOWED_ITEM_TYPES = ['agent_message', 'reasoning', 'todo_list', 'error'];

export interface CodexExecInput extends IsolatedCodex {
  cwd: string; prompt: string; images: string[]; schemaPath: string; outputPath: string; model: string;
  timeoutMs: number; maxOutputBytes: number; signal: AbortSignal;
  /** Exact credential values to scrub from failure text, on top of the pattern-based redaction. */
  secrets?: readonly string[];
  failurePrefix?: string;
}

interface CodexEvent { type?: string; message?: string; error?: { message?: string }; item?: { type?: string } }

const parseEvent = (line: string): CodexEvent => {
  try {
    return JSON.parse(line) as CodexEvent;
  } catch {
    // The parser error quotes the line, which may carry a credential; never forward it.
    throw new Error('Codex trả về sự kiện không hợp lệ; đã dừng phân tích');
  }
};

const execOnce = async (input: CodexExecInput): Promise<string> => {
  const args = [...input.args, 'exec', '--sandbox', 'read-only', '--skip-git-repo-check', '--ephemeral', '--ignore-rules',
    '--json', '--color', 'never', ...input.images.flatMap((image) => ['--image', image]),
    '--output-schema', input.schemaPath, '--output-last-message', input.outputPath, '--model', input.model, '-'];
  let pending = '';
  let runtimeFailure: string | undefined;
  const processLine = (line: string) => {
    if (!line.trim()) return;
    const event = parseEvent(line);
    // Fail closed: an item whose type is missing or unknown is treated as a tool call.
    if (event.item && !ALLOWED_ITEM_TYPES.includes(event.item.type ?? '')) {
      throw new Error('Codex yêu cầu công cụ ngoài phạm vi; đã dừng phân tích');
    }
    if (event.type === 'turn.failed' || event.type === 'error') runtimeFailure = event.error?.message || event.message || 'Lượt phân tích thất bại';
  };
  const result = await runBoundedProcess({ executable: input.executable, env: input.env, args, cwd: input.cwd, signal: input.signal,
    stdin: input.prompt, timeoutMs: input.timeoutMs, maxOutputBytes: input.maxOutputBytes,
    onStdout: (chunk) => {
      pending += chunk;
      let newline: number;
      while ((newline = pending.indexOf('\n')) >= 0) { const line = pending.slice(0, newline); pending = pending.slice(newline + 1); processLine(line); }
    },
  });
  processLine(pending);
  if (result.exitCode === null || result.exitCode === 137) throw new Error(CODEX_KILLED_MESSAGE);
  if (result.exitCode !== 0 || runtimeFailure) {
    const detail = runtimeFailure || result.stderr || 'Kiểm tra đăng nhập, model và gateway rồi thử lại.';
    throw new Error(`${input.failurePrefix ?? 'Codex chưa chạy được.'} ${detail}`);
  }
  return readBoundedText(input.outputPath, input.maxOutputBytes);
};

export const runCodexExec = async (input: CodexExecInput): Promise<string> => {
  try {
    return await execOnce(input);
  } catch (error) {
    // eslint-disable-next-line preserve-caught-error -- the original error may hold an unredacted secret
    throw new Error(redactRuntimeError(error instanceof Error ? error.message : String(error), input.secrets));
  }
};
