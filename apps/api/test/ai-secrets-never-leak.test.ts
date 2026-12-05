import { afterAll, beforeAll, beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { AiAttachmentModel } from '../src/models/ai-attachment-model';
import { AiJobModel } from '../src/models/ai-job-model';
import { PROVIDER_KEY, startAiTestKit, type AiTestKit } from './helpers/ai-job-test-kit';
import { FAKE_WORKER_TOKEN } from './helpers/fake-ai-worker';
import { makePng } from './helpers/test-app';

let kit: AiTestKit;
let logged: string[];
const bodies: unknown[] = [];

beforeAll(async () => {
  kit = await startAiTestKit();
});
afterAll(async () => {
  await kit.stop();
});
beforeEach(() => {
  logged = [];
  for (const method of ['log', 'info', 'warn', 'error'] as const) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => void logged.push(args.map(String).join(' ')));
  }
});
afterEach(() => vi.restoreAllMocks());

describe('secrets never leave the API', () => {
  it('keeps the provider key and the worker token out of responses, stored documents and logs', async () => {
    const record = async (response: { body: unknown }) => {
      bodies.push(response.body);
      return response;
    };
    const attachment = await kit.upload(await makePng(40, 40));
    bodies.push(attachment.body);

    kit.worker.reply = () => ({ status: 500, body: { ok: false, code: 'codex_failed', message: `gateway rejected key ${PROVIDER_KEY} and Bearer ${FAKE_WORKER_TOKEN}`, retryable: false } });
    const leaky = await kit.waitStatus((await kit.createJob({ feature: 'connectionTest' })).id, 'failed');
    expect(leaky.error).toContain('[REDACTED]');

    kit.worker.reply = () => ({ status: 200, drop: true, body: null });
    const dropped = await kit.waitStatus((await kit.createJob({ feature: 'connectionTest' })).id, 'failed');
    expect(dropped.error).toContain('Không kết nối được worker AI');

    kit.worker.reply = null;
    const ok = await kit.waitStatus((await kit.createJob({ feature: 'connectionTest' })).id, 'done');
    await record(await kit.api.post(`/api/admin/ai/jobs/${leaky.id}/retry`));
    await kit.waitStatus(ok.id, 'done');

    for (const path of ['/api/admin/ai/jobs', `/api/admin/ai/jobs/${leaky.id}`, `/api/admin/ai/jobs/${dropped.id}`, '/api/admin/ai/status']) {
      await record(await kit.api.get(path));
    }
    bodies.push(leaky, dropped, ok);

    const stored = JSON.stringify([
      await AiJobModel.find().lean(),
      await AiAttachmentModel.find().lean(),
    ]);
    const everything = [JSON.stringify(bodies), stored, logged.join('\n'), [...kit.app.s3Objects.keys()].join('\n')].join('\n');
    expect(everything).not.toContain(PROVIDER_KEY);
    expect(everything).not.toContain(FAKE_WORKER_TOKEN);
    expect(JSON.stringify(bodies)).not.toContain(PROVIDER_KEY.slice(0, 20));
  });
});
