import { Types } from 'mongoose';
import sharp from 'sharp';
import supertest from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { API_PATHS } from '@under30ss/shared';
import { AiAttachmentModel } from '../src/models/ai-attachment-model';
import { AiJobModel } from '../src/models/ai-job-model';
import { cleanupAiData } from '../src/services/ai/ai-job-cleanup';
import { adminApi } from './helpers/content-api';
import { TEST_ORIGIN, loggedInAgent, makePng, startTestApp, type TestApp } from './helpers/test-app';

const DAY_MS = 24 * 60 * 60 * 1000;
let app: TestApp;
let agent: Awaited<ReturnType<typeof loggedInAgent>>;

const upload = (file: Buffer, filename: string, contentType: string) =>
  agent.post('/api/admin/ai/attachments').set('Origin', TEST_ORIGIN).attach('file', file, { filename, contentType });

beforeAll(async () => {
  app = await startTestApp({ UPLOAD_MAX_MB: '1' });
  agent = await loggedInAgent(app);
});
afterAll(async () => {
  await app.stop();
});

describe('AI attachments', () => {
  it('stores a validated image privately and streams it back with safe headers', async () => {
    const png = await makePng(300, 200);
    const response = await upload(png, 'a.png', 'image/png');
    expect(response.status).toBe(201);
    expect(response.body).toEqual({ id: expect.any(String), width: 300, height: 200 });

    const doc = await AiAttachmentModel.findById(response.body.id).lean();
    expect(doc).toMatchObject({ key: `private/ai/${response.body.id}.png`, mime: 'image/png', bytes: png.length });
    expect(app.s3Objects.get(doc!.key)).toEqual(png);

    const stream = await agent.get(`/api/admin/ai/attachments/${response.body.id}/content`);
    expect(stream.status).toBe(200);
    expect(stream.headers).toMatchObject({ 'content-type': 'image/png', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' });
    expect(Buffer.from(stream.body)).toEqual(png);
  });

  it('rejects spoofed, unsupported and oversized files', async () => {
    const png = await makePng(20, 20);
    expect((await upload(Buffer.from('not an image at all'), 'fake.png', 'image/png')).status).toBe(400);
    expect((await upload(png, 'lie.jpg', 'image/jpeg')).status).toBe(400);
    expect((await upload(Buffer.from('<svg/>'), 'x.svg', 'image/svg+xml')).status).toBe(400);
    expect((await upload(Buffer.alloc(2 * 1024 * 1024), 'big.png', 'image/png')).status).toBe(413);
    expect((await agent.post('/api/admin/ai/attachments').set('Origin', TEST_ORIGIN)).status).toBe(400);
  });

  it('answers 401 without a session and 404 for unknown attachments', async () => {
    const png = await makePng(20, 20);
    const anonymous = await supertest(app.app).post('/api/admin/ai/attachments').set('Origin', TEST_ORIGIN).attach('file', png, { filename: 'a.png', contentType: 'image/png' });
    expect(anonymous.status).toBe(401);
    const id = String(new Types.ObjectId());
    expect((await supertest(app.app).get(`/api/admin/ai/attachments/${id}/content`)).status).toBe(401);
    expect((await agent.get(`/api/admin/ai/attachments/${id}/content`)).status).toBe(404);
    expect((await agent.get('/api/admin/ai/attachments/bad/content')).status).toBe(404);
  });

  it('rejects images above the megapixel limit from Settings and removes the file when saving fails', async () => {
    const api = adminApi(agent);
    const site = { siteName: 'Under30ss', seoTitle: 'Under30ss', seoDescription: '' };
    expect((await api.put(API_PATHS.admin.settings, { ...site, ai: { limits: { maxImageMegapixels: 4 } } })).status).toBe(200);
    const big = await upload(await makePng(2500, 2000), 'big.png', 'image/png');
    expect(big.status).toBe(400);
    expect(big.body.error.message).toContain('4 megapixel');
    expect((await upload(await makePng(1500, 1500), 'ok.png', 'image/png')).status).toBe(201);
    await api.put(API_PATHS.admin.settings, { ...site });

    const before = app.s3Objects.size;
    const spy = vi.spyOn(AiAttachmentModel, 'create').mockRejectedValueOnce(new Error('mongo down') as never);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect((await upload(await makePng(20, 20), 'x.png', 'image/png')).status).toBe(500);
    spy.mockRestore();
    vi.restoreAllMocks();
    expect(app.s3Objects.size).toBe(before);
  });

  it('reports AI as unconfigured when no worker is set, and refuses new jobs', async () => {
    const api = adminApi(agent);
    expect((await api.get('/api/admin/ai/status')).body).toMatchObject({ hasApiKey: false, workerConfigured: false, worker: null });
    const job = await api.post('/api/admin/ai/jobs', { feature: 'connectionTest' });
    expect(job).toMatchObject({ status: 409, body: { error: { fields: { reason: 'worker_not_configured' } } } });
  });

  it('cleans expired attachments from S3 and the database but keeps ones a queued job needs', async () => {
    const png = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#fff' } }).png().toBuffer();
    const old = (await upload(png, 'o.png', 'image/png')).body.id as string;
    const kept = (await upload(png, 'k.png', 'image/png')).body.id as string;
    await AiJobModel.create({
      feature: 'posterImport', status: 'pending', attachmentIds: [kept], input: {}, createdBy: { id: new Types.ObjectId(), email: 'a@b.c' },
      model: 'm', providerHost: 'h', promptVersion: 'v',
    });
    await AiJobModel.create({
      feature: 'connectionTest', status: 'done', input: {}, createdBy: { id: new Types.ObjectId(), email: 'a@b.c' },
      model: 'm', providerHost: 'h', promptVersion: 'v',
    });

    const result = await cleanupAiData(app.ctx, Date.now() + 8 * DAY_MS);
    expect(result.attachments).toBeGreaterThanOrEqual(1);
    expect(await AiAttachmentModel.findById(old)).toBeNull();
    expect(app.s3Deletes).toContain(`private/ai/${old}.png`);
    expect(await AiAttachmentModel.findById(kept)).not.toBeNull();

    const later = await cleanupAiData(app.ctx, Date.now() + 200 * DAY_MS);
    expect(later.jobs).toBe(1);
    expect(await AiJobModel.countDocuments({ status: 'pending' })).toBe(1);
  });
});
