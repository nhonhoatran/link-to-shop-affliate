#!/usr/bin/env node
// Stand-in for the Codex CLI used by runner, worker and API tests. Behaviour is selected with FAKE_CODEX_* variables.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const argv = process.argv.slice(2);
const mode = process.env.FAKE_CODEX_MODE ?? 'ok';
const emit = (event) => process.stdout.write(`${JSON.stringify(event)}\n`);
const valueOf = (flag) => argv[argv.indexOf(flag) + 1];

if (argv.includes('mcp') && argv.includes('list')) {
  process.stdout.write(process.env.FAKE_CODEX_MCP ?? '[]');
  process.exit(0);
}
if (argv.includes('--version')) {
  process.stdout.write('codex-cli fake\n');
  process.exit(0);
}

let prompt = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => { prompt += chunk; });
process.stdin.on('end', () => {
  const output = valueOf('--output-last-message');
  const images = argv.flatMap((value, index) => (value === '--image' ? [argv[index + 1]] : []));
  if (mode === 'hang') { setInterval(() => {}, 1000); return; }
  if (mode === 'flood') { process.stdout.write('x'.repeat(200_000)); setInterval(() => {}, 1000); return; }
  if (mode === 'oom') process.exit(137);
  if (mode === 'hang-with-child') {
    const grandchild = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
    writeFileSync(process.env.FAKE_CODEX_PIDFILE, `${process.pid} ${grandchild.pid}`);
    setInterval(() => {}, 1000);
    return;
  }
  if (mode === 'inspect-env') { writeFileSync(process.env.FAKE_CODEX_PIDFILE, JSON.stringify({ env: process.env, cwd: process.cwd(), argv })); }
  if (mode === 'tool') { emit({ type: 'item.started', item: { type: 'command_execution' } }); setInterval(() => {}, 1000); return; }
  if (mode === 'untyped-item') { emit({ type: 'item.started', item: { name: 'shell' } }); setInterval(() => {}, 1000); return; }
  if (mode === 'stderr-fail') { process.stderr.write(process.env.FAKE_CODEX_FAILURE ?? 'failed'); process.exit(1); }
  if (mode === 'raw-line') { process.stdout.write(`${process.env.FAKE_CODEX_FAILURE ?? ''}\n`); setInterval(() => {}, 1000); return; }
  if (mode === 'soft-error') emit({ type: 'item.completed', item: { type: 'error' } });
  if (mode === 'fail') { emit({ type: 'error', message: process.env.FAKE_CODEX_FAILURE ?? 'Gateway rejected the turn' }); process.exit(1); }
  emit({ type: 'item.completed', item: { type: 'agent_message' } });
  const body = mode === 'echo' ? JSON.stringify({ prompt, images, argv }) : (process.env.FAKE_CODEX_OUTPUT ?? '{"ok":true}');
  writeFileSync(output, body);
  emit({ type: 'turn.completed' });
});
