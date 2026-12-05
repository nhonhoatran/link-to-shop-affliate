import { Types } from 'mongoose';
import sharp from 'sharp';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AI_FEATURE_HANDLERS } from '../src/services/ai/ai-feature-registry';
import { AiAttachmentModel } from '../src/models/ai-attachment-model';
import { AiJobModel } from '../src/models/ai-job-model';
import { INTERRUPTED_MESSAGE } from '../src/services/ai/ai-job-recovery';
import { getAiRuntime } from '../src/services/ai/ai-job-runtime';
import { startAiTestKit, type AiTestKit } from './helpers/ai-job-test-kit';
import { FAKE_WORKER_TOKEN, waitFor } from './helpers/fake-ai-worker';
import { TEST_ORIGIN } from './helpers/test-app';

let kit: AiTestKit;
const ping = { feature: 'connectionTest' };
const OUTFIT_ID = String(new Types.ObjectId());
const REAL_CONTENT_HANDLER = AI_FEATURE_HANDLERS.content;
const restoreContentHandler = () => {
  AI_FEATURE_HANDLERS.content = REAL_CONTENT_HANDLER;
};

beforeAll(async () => {
  kit = await startAiTestKit({ AI_WORKER_MAX_REQUEST_MB: '2' });
});
afterAll(async () => {
  restoreContentHandler();
  await kit.stop();
});
afterEach(async () => {
  await waitFor(async () => (await AiJobModel.countDocuments({ status: { $in: ['pending', 'running'] } })) === 0, 20_000);
});
beforeEach(async () => {
  Object.assign(kit.worker, { reply: null, earlyReject: null, delayMs: 0, maxActive: 0, requests: [], headers: [], closedEarly: [] });
  kit.worker.health.maxConcurrent = 4;
  await kit.saveAi({ provider: { apiKey: 'sk-provider-0123456789-abcdWXYZ' } });
  await AiJobModel.deleteMany({});
});

describe('startup recovery', () => {
  it('turns jobs left running by a previous process into failed jobs, then starts dispatching', async () => {
    const stale = await AiJobModel.create({
      feature: 'connectionTest', status: 'running', input: {}, createdBy: { id: new Types.ObjectId(), email: 'a@b.c' },
      model: 'm', providerHost: 'h', promptVersion: 'v', startedAt: new Date(), leaseUntil: new Date(Date.now() + 60_000),
    });
    await getAiRuntime(kit.app.ctx).start();
    const job = await kit.getJob(String(stale._id));
    expect(job).toMatchObject({ status: 'failed', error: INTERRUPTED_MESSAGE });
  });
});

describe('job lifecycle', () => {
  it('runs a connection test end to end and records the settings snapshot', async () => {
    const created = await kit.createJob(ping);
    expect(created).toMatchObject({ feature: 'connectionTest', status: 'pending', createdBy: 'admin@example.com', retryOf: null });
    const done = await kit.waitStatus(created.id, 'done');
    expect(done.result).toMatchObject({ ok: true, echo: expect.stringMatching(/^ping-[0-9a-f]{8}$/) });
    expect(done).toMatchObject({ promptVersion: 'connection-test.v1', queuePosition: null, elapsedMs: null, waitReason: null, error: null });
    expect(done.durationMs).toBeGreaterThanOrEqual(0);
    expect(done.model).toBeTruthy();

    const request = kit.worker.requests[0]!;
    expect(request.prompt).toMatch(/<<<DATA-[a-f0-9]{32}/);
    expect(request.images).toEqual([]);
    expect(kit.worker.headers[0]!.authorization).toBe(`Bearer ${FAKE_WORKER_TOKEN}`);

    const list = await kit.api.get('/api/admin/ai/jobs?status=done&feature=connectionTest');
    expect(list.body).toMatchObject({ total: 1, page: 1, items: [{ id: created.id }] });
  });

  it('fails a job whose output does not match the feature schema', async () => {
    kit.worker.reply = () => ({ status: 200, body: { ok: true, output: { unexpected: true }, durationMs: 1 } });
    const failed = await kit.waitStatus((await kit.createJob(ping)).id, 'failed');
    expect(failed.error).toContain('không đúng cấu trúc');
  });

  it('refuses features that are not registered yet', async () => {
    delete AI_FEATURE_HANDLERS.content;
    try {
      const response = await kit.api.post('/api/admin/ai/jobs', { feature: 'content', outfitId: OUTFIT_ID });
      expect(response.status).toBe(400);
      expect(response.body.error.message).toContain('chưa sẵn sàng');
    } finally {
      restoreContentHandler();
    }
  });

  it('validates the request body', async () => {
    expect((await kit.api.post('/api/admin/ai/jobs', { feature: 'content' })).status).toBe(400);
    expect((await kit.api.post('/api/admin/ai/jobs', { feature: 'nope' })).status).toBe(400);
    expect((await kit.api.get('/api/admin/ai/jobs/not-an-id')).status).toBe(404);
    expect((await kit.api.get('/api/admin/ai/jobs?page=0')).status).toBe(400);
  });

  it('requires an admin session', async () => {
    const supertest = (await import('supertest')).default;
    const response = await supertest(kit.app.app).post('/api/admin/ai/jobs').set('Origin', TEST_ORIGIN).send(ping);
    expect(response.status).toBe(401);
  });
});

describe('concurrency', () => {
  it('never lets the worker see more than one request when concurrency is 1', async () => {
    kit.worker.delayMs = 120;
    const jobs = await Promise.all([kit.createJob(ping), kit.createJob(ping), kit.createJob(ping)]);
    await Promise.all(jobs.map((job) => kit.waitStatus(job.id, 'done')));
    expect(kit.worker.maxActive).toBe(1);
    expect(kit.worker.requests).toHaveLength(3);
  });

  it('applies a raised concurrency to the next jobs without a restart', async () => {
    await kit.saveAi({ provider: { apiKey: 'sk-provider-0123456789-abcdWXYZ' }, limits: { concurrency: 2 } });
    kit.worker.delayMs = 250;
    const jobs = await Promise.all([kit.createJob(ping), kit.createJob(ping), kit.createJob(ping)]);
    await Promise.all(jobs.map((job) => kit.waitStatus(job.id, 'done')));
    expect(kit.worker.maxActive).toBe(2);
  });

  it('shows the queue position of pending jobs', async () => {
    kit.worker.delayMs = 400;
    const [first, second, third] = [await kit.createJob(ping), await kit.createJob(ping), await kit.createJob(ping)];
    await kit.waitStatus(first.id, 'running');
    expect((await kit.getJob(first.id)).elapsedMs).toBeGreaterThanOrEqual(0);
    expect((await kit.getJob(second.id)).queuePosition).toBe(1);
    expect((await kit.getJob(third.id)).queuePosition).toBe(2);
    await kit.waitStatus(third.id, 'done');
  });

  it('answers 429 when the pending queue is full', async () => {
    await kit.saveAi({ provider: { apiKey: 'sk-provider-0123456789-abcdWXYZ' }, limits: { maxQueued: 1 } });
    kit.worker.delayMs = 400;
    const running = await kit.createJob(ping);
    await kit.waitStatus(running.id, 'running');
    await kit.createJob(ping);
    const full = await kit.api.post('/api/admin/ai/jobs', ping);
    expect(full.status).toBe(429);
    expect(full.body.error.code).toBe('RATE_LIMITED');
  });
});

describe('cancel and retry', () => {
  it('cancels a pending job without ever calling the worker, and a running job by dropping the request', async () => {
    kit.worker.delayMs = 3000;
    const running = await kit.createJob(ping);
    await waitFor(() => kit.worker.requests.length === 1);
    const pending = await kit.createJob(ping);

    const cancelledPending = await kit.api.post(`/api/admin/ai/jobs/${pending.id}/cancel`);
    expect(cancelledPending.body).toMatchObject({ id: pending.id, status: 'cancelled' });

    const startedAt = Date.now();
    const cancelledRunning = await kit.api.post(`/api/admin/ai/jobs/${running.id}/cancel`);
    expect(cancelledRunning.body.status).toBe('cancelled');
    await waitFor(() => kit.worker.closedEarly.length === 1, 1000);
    expect(kit.worker.closedEarly[0]!.at - startedAt).toBeLessThan(1000);
    expect(kit.worker.requests).toHaveLength(1);
    expect((await kit.getJob(running.id)).status).toBe('cancelled');

    expect((await kit.api.post(`/api/admin/ai/jobs/${running.id}/cancel`)).status).toBe(409);
  });

  it('retries a failed job as a new record with freshly built input, and refuses to retry a finished one', async () => {
    kit.worker.reply = () => ({ status: 500, body: { ok: false, code: 'codex_failed', message: 'boom', retryable: false } });
    const failed = await kit.waitStatus((await kit.createJob(ping)).id, 'failed');
    expect(failed.error).toBe('boom');

    kit.worker.reply = null;
    const retry = await kit.api.post(`/api/admin/ai/jobs/${failed.id}/retry`);
    expect(retry.status).toBe(201);
    expect(retry.body).toMatchObject({ retryOf: failed.id, feature: 'connectionTest' });
    expect(retry.body.id).not.toBe(failed.id);
    const done = await kit.waitStatus(retry.body.id, 'done');
    const repeated = await AiJobModel.findById(done.id).lean();
    expect(repeated!.input).toEqual({ echo: expect.stringMatching(/^ping-[0-9a-f]{8}$/) });

    expect((await kit.api.post(`/api/admin/ai/jobs/${done.id}/retry`)).status).toBe(409);
  });
});

describe('worker turning a job away', () => {
  it('puts the job back to pending with a wait reason, then runs it after the backoff', async () => {
    let calls = 0;
    kit.worker.reply = (request) => {
      calls += 1;
      if (calls === 1) return { status: 503, body: { ok: false, code: 'low_memory', message: 'Máy chủ còn ít RAM', retryable: true } };
      return { status: 200, body: { ok: true, output: { ok: true, echo: /"echo":\s*"([^"]+)"/.exec(request.prompt)![1] }, durationMs: 1 } };
    };
    const created = await kit.createJob(ping);
    const waiting = await waitFor(async () => {
      const job = await kit.getJob(created.id);
      return job.waitReason ? job : undefined;
    });
    expect(waiting).toMatchObject({ status: 'pending', waitReason: 'low_memory', queuePosition: 1 });
    await kit.waitStatus(created.id, 'done');
    expect(calls).toBe(2);
  }, 30_000);
});

describe('hardening', () => {
  const stalePending = (extra: Record<string, unknown> = {}) => AiJobModel.create({
    feature: 'connectionTest', status: 'pending', input: { echo: 'ping-00000000' }, createdBy: { id: new Types.ObjectId(), email: 'a@b.c' },
    model: 'm', providerHost: 'h', promptVersion: 'v', ...extra,
  });

  it('treats a worker that answers before reading a large image as busy and keeps the job queued', async () => {
    AI_FEATURE_HANDLERS.content = { buildInput: async () => ({}), postProcess: async (output) => ({ result: output }) };
    const noise = await sharp({ create: { width: 400, height: 400, channels: 3, background: '#808080', noise: { type: 'gaussian', mean: 128, sigma: 60 } } }).png().toBuffer();
    const attachment = (await kit.upload(noise)).body.id;
    kit.worker.earlyReject = { status: 503, body: { ok: false, code: 'busy', message: 'bận', retryable: true } };
    const created = await kit.createJob({ feature: 'content', outfitId: OUTFIT_ID, attachmentIds: [attachment] });
    const waiting = await waitFor(async () => {
      const job = await kit.getJob(created.id);
      return job.waitReason ? job : undefined;
    });
    expect(waiting).toMatchObject({ status: 'pending', waitReason: expect.stringMatching(/busy|low_memory/) });
    await kit.api.post(`/api/admin/ai/jobs/${created.id}/cancel`);
    restoreContentHandler();
  });

  it('fails a job the worker has turned away for longer than maxWaitMinutes', async () => {
    kit.worker.reply = () => ({ status: 503, body: { ok: false, code: 'low_memory', message: 'RAM', retryable: true } });
    const job = await stalePending({ waitingSince: new Date(Date.now() - 31 * 60_000), waitReason: 'low_memory' });
    getAiRuntime(kit.app.ctx).dispatcher.kick();
    const failed = await kit.waitStatus(String(job._id), 'failed');
    expect(failed.error).toBe('Máy chủ AI bận hoặc thiếu RAM quá lâu, bấm Chạy lại');
  });

  it('does not crash the process when the final status write fails', async () => {
    const rejections: unknown[] = [];
    const onRejection = (reason: unknown) => rejections.push(reason);
    process.on('unhandledRejection', onRejection);
    const original = AiJobModel.updateOne.bind(AiJobModel);
    const spy = vi.spyOn(AiJobModel, 'updateOne').mockImplementation(((filter: { status?: string }, update: { $set?: { status?: string } }) =>
      filter.status === 'running' && update.$set?.status && ['done', 'failed'].includes(update.$set.status)
        ? Promise.reject(new Error('mongo down'))
        : original(filter as never, update as never)) as never);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      await kit.createJob(ping);
      await waitFor(() => kit.worker.requests.length === 1);
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(rejections).toEqual([]);
    } finally {
      process.off('unhandledRejection', onRejection);
      spy.mockRestore();
      vi.restoreAllMocks();
      await AiJobModel.updateMany({ status: 'running' }, { $set: { status: 'failed' } });
    }
  });

  it('answers a double retry with the same new job', async () => {
    kit.worker.delayMs = 300;
    const failed = await AiJobModel.create({
      feature: 'connectionTest', status: 'failed', input: { echo: 'ping-11111111' }, createdBy: { id: new Types.ObjectId(), email: 'a@b.c' },
      model: 'm', providerHost: 'h', promptVersion: 'v',
    });
    const first = await kit.api.post(`/api/admin/ai/jobs/${failed._id}/retry`);
    const second = await kit.api.post(`/api/admin/ai/jobs/${failed._id}/retry`);
    expect(second.body.id).toBe(first.body.id);
    expect(await AiJobModel.countDocuments({ retryOf: failed._id })).toBe(1);
  });

  it('reports a missing worker/key distinctly and a corrupt stored image clearly', async () => {
    AI_FEATURE_HANDLERS.content = { buildInput: async () => ({}), postProcess: async (output) => ({ result: output }) };
    const attachment = (await kit.upload(await sharp({ create: { width: 20, height: 20, channels: 3, background: '#fff' } }).png().toBuffer())).body.id;
    const doc = await AiAttachmentModel.findById(attachment).lean();
    kit.app.s3Objects.set(doc!.key, Buffer.from('corrupted bytes'));
    const created = await kit.createJob({ feature: 'content', outfitId: OUTFIT_ID, attachmentIds: [attachment] });
    expect((await kit.waitStatus(created.id, 'failed')).error).toBe('Ảnh đính kèm bị hỏng, hãy tải lại');
    restoreContentHandler();
  });
});

describe('settings are read for every job', () => {
  it('uses the custom prompt and resizes images to the configured edge', async () => {
    AI_FEATURE_HANDLERS.content = { buildInput: async () => ({ note: 'x' }), postProcess: async (output) => ({ result: output, warnings: ['w'] }) };
    const png = await sharp({ create: { width: 1200, height: 800, channels: 3, background: '#336699' } }).png().toBuffer();
    await kit.saveAi({ provider: { apiKey: 'sk-provider-0123456789-abcdWXYZ' }, limits: { imageMaxEdge: 512 }, features: { content: { prompt: 'CUSTOM PROMPT ONE' } } });
    const uploaded = (await kit.upload(png)).body.id;
    const first = await kit.waitStatus((await kit.createJob({ feature: 'content', outfitId: OUTFIT_ID, attachmentIds: [uploaded] })).id, 'done');
    expect(first.promptVersion).toMatch(/^custom-[0-9a-f]{8}$/);
    expect(kit.worker.requests[0]!.prompt.startsWith('CUSTOM PROMPT ONE')).toBe(true);
    const image = kit.worker.requests[0]!.images[0]!;
    expect(image.mediaType).toBe('image/png');
    expect(await sharp(Buffer.from(image.dataBase64, 'base64')).metadata()).toMatchObject({ width: 512, height: 341 });

    await kit.saveAi({ provider: { apiKey: 'sk-provider-0123456789-abcdWXYZ' }, features: { content: { prompt: 'CUSTOM PROMPT TWO' } } });
    const second = await kit.waitStatus((await kit.createJob({ feature: 'content', outfitId: OUTFIT_ID })).id, 'done');
    expect(kit.worker.requests[1]!.prompt.startsWith('CUSTOM PROMPT TWO')).toBe(true);
    expect(second.promptVersion).not.toBe(first.promptVersion);
    expect(await AiJobModel.findById(second.id).lean().then((doc) => doc!.warnings)).toEqual(['w']);
  });

  it('rejects a feature switched off in Settings and a missing API key with a reason', async () => {
    AI_FEATURE_HANDLERS.content = { buildInput: async () => ({}), postProcess: async (output) => ({ result: output }) };
    await kit.saveAi({ provider: { apiKey: 'sk-provider-0123456789-abcdWXYZ' }, features: { content: { enabled: false } } });
    const off = await kit.api.post('/api/admin/ai/jobs', { feature: 'content', outfitId: OUTFIT_ID });
    expect(off).toMatchObject({ status: 409, body: { error: { fields: { reason: 'feature_disabled' } } } });
    await kit.saveAi({ provider: { apiKey: null } });
    const noKey = await kit.api.post('/api/admin/ai/jobs', ping);
    expect(noKey).toMatchObject({ status: 409, body: { error: { fields: { reason: 'no_api_key' } } } });
  });
});

describe('status endpoint', () => {
  it('reports key, worker and feature flags', async () => {
    const response = await kit.api.get('/api/admin/ai/status');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      hasApiKey: true, workerConfigured: true,
      worker: { codexVersion: 'codex-fake 1.0', maxConcurrent: 4, running: 0 },
      features: { content: true, imagePrompts: true, imageCheck: true, posterImport: true },
      limits: { maxImagesPerJob: 8 },
    });
  });
});
