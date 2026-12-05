import supertest from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AI_API_PATHS, POSTER_IMPORT_API_PATHS, posterImportListSchema } from '@under30ss/shared';
import { AiJobModel } from '../src/models/ai-job-model';
import { AiPosterReviewModel } from '../src/models/ai-poster-review-model';
import { POSTER_ONE_IMAGE_MESSAGE, POSTER_UNSUPPORTED_WARNING } from '../src/services/ai/ai-input-poster';
import { cleanupAiData } from '../src/services/ai/ai-job-cleanup';
import { POSTER_NOT_DONE_MESSAGE, POSTER_STALE_MESSAGE } from '../src/services/ai/ai-poster-review-service';
import { startAiTestKit, type AiTestKit } from './helpers/ai-job-test-kit';
import { waitFor } from './helpers/fake-ai-worker';
import { TEST_ORIGIN } from './helpers/test-app';
import { makePoster, posterAnalysis, posterHelpers, resetPosterData } from './helpers/poster-import-kit';

let kit: AiTestKit;
let poster: Buffer;
let helpers: ReturnType<typeof posterHelpers>;

beforeAll(async () => {
  kit = await startAiTestKit();
  poster = await makePoster();
  helpers = posterHelpers(kit, poster);
});
afterAll(async () => {
  await kit.stop();
});
afterEach(async () => {
  await waitFor(async () => (await AiJobModel.countDocuments({ status: { $in: ['pending', 'running'] } })) === 0, 20_000);
});
beforeEach(() => resetPosterData(kit));

describe('AI poster import: analysis and review', () => {
  it('creates a revisioned review from the analysis when the job is done', async () => {
    const { jobId, attachmentId } = await helpers.analyse();
    const { review, status, source } = await helpers.detail(jobId);
    expect(status).toBe('review');
    expect(review).toMatchObject({ jobId, attachmentId, filename: 'poster-1.png', revision: 1, locked: false, receipt: null });
    expect(review!.draft).toMatchObject({ title: 'Look thu dong', slug: 'look-thu-dong', collection: { slug: 'look-thu-dong' } });
    expect(review!.draft.items.map((item) => item.id)).toEqual(['a1', 'b1']);
    expect(source).toEqual({ attachmentId, width: 300, height: 600, contentPath: AI_API_PATHS.attachmentContent.replace(':id', attachmentId) });
    expect((await kit.api.get(source!.contentPath)).status).toBe(200);
    expect(kit.worker.requests[0]!.images).toHaveLength(1);
  });

  it('lists poster jobs with a status filter and server-side pages', async () => {
    const first = await helpers.analyse('khác-1.png');
    await helpers.analyse('poster-2.png');
    const all = posterImportListSchema.parse((await kit.api.get(POSTER_IMPORT_API_PATHS.list)).body);
    expect(all).toMatchObject({ total: 2, page: 1, activeCount: 0 });
    expect(all.items[0]).toMatchObject({ status: 'review', filename: 'poster-2.png', itemCount: 2, reviewReasonCount: 1, adminOutfitPath: null });
    expect(all.items[1]!.thumbnailPath).toBe(POSTER_IMPORT_API_PATHS.thumbnail(first.jobId));

    const paged = (await kit.api.get(`${POSTER_IMPORT_API_PATHS.list}?pageSize=1&page=2`)).body;
    expect(paged.items.map((item: { jobId: string }) => item.jobId)).toEqual([first.jobId]);
    expect(paged.total).toBe(2);
    expect((await kit.api.get(`${POSTER_IMPORT_API_PATHS.list}?status=review`)).body.total).toBe(2);
    expect((await kit.api.get(`${POSTER_IMPORT_API_PATHS.list}?status=created`)).body.total).toBe(0);
    expect((await kit.api.get(`${POSTER_IMPORT_API_PATHS.list}?status=bogus`)).status).toBe(400);

    const thumbnail = await kit.api.get(POSTER_IMPORT_API_PATHS.thumbnail(first.jobId));
    expect(thumbnail.status).toBe(200);
    expect(thumbnail.headers['content-type']).toBe('image/webp');
  });

  it('keeps a UTF-8 file name and shows failed jobs', async () => {
    kit.worker.reply = () => ({ status: 500, body: { ok: false, code: 'codex_failed', message: 'boom', retryable: false } });
    const attachment = (await kit.upload(poster, 'áo khoác.png')).body;
    const job = await kit.createJob({ feature: 'posterImport', attachmentIds: [attachment.id] });
    await kit.waitStatus(job.id, 'failed');
    const row = (await kit.api.get(`${POSTER_IMPORT_API_PATHS.list}?status=failed`)).body.items[0];
    expect(row).toMatchObject({ status: 'failed', filename: 'áo khoác.png', itemCount: null, error: 'boom' });
    expect((await helpers.detail(job.id)).review).toBeNull();
  });

  it('accepts exactly one poster per job and warns about an unsupported layout', async () => {
    const one = (await kit.upload(poster)).body.id;
    const two = (await kit.upload(poster)).body.id;
    const refused = await kit.api.post('/api/admin/ai/jobs', { feature: 'posterImport', attachmentIds: [one, two] });
    expect(refused.status).toBe(400);
    expect(refused.body.error.message).toBe(POSTER_ONE_IMAGE_MESSAGE);

    kit.worker.reply = () => ({ status: 200, body: { ok: true, durationMs: 1, output: { ...posterAnalysis(), status: 'unsupported' } } });
    const done = await kit.waitStatus((await kit.createJob({ feature: 'posterImport', attachmentIds: [one] })).id, 'done');
    expect(done.warnings).toEqual([POSTER_UNSUPPORTED_WARNING]);
  });

  it('saves a new revision and refuses a stale one or an invalid body', async () => {
    const { jobId } = await helpers.analyse();
    const { review } = await helpers.detail(jobId);
    const saved = await helpers.save(jobId, 1, { ...review!.draft, title: 'Tieu de moi' });
    expect(saved.status).toBe(200);
    expect(saved.body.review).toMatchObject({ revision: 2, draft: { title: 'Tieu de moi' } });

    const stale = await helpers.save(jobId, 1, review!.draft);
    expect(stale.status).toBe(409);
    expect(stale.body.error.message).toBe(POSTER_STALE_MESSAGE);
    expect((await helpers.detail(jobId)).review!.draft.title).toBe('Tieu de moi');

    const invalid = await helpers.save(jobId, 2, { ...review!.draft, title: 'x'.repeat(200) });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.fields).toHaveProperty(['draft.title']);
  });

  it('refuses save and apply while the job is not done', async () => {
    const { jobId } = await helpers.analyse();
    const { review } = await helpers.detail(jobId);
    await AiJobModel.updateOne({ _id: jobId }, { $set: { status: 'cancelled' } });
    const save = await helpers.save(jobId, 1, review!.draft);
    expect(save.status).toBe(409);
    expect(save.body.error.message).toBe(POSTER_NOT_DONE_MESSAGE);
    expect((await helpers.apply(jobId, 1)).status).toBe(409);
  });

  it('answers 401 without a session on every poster route', async () => {
    const { jobId } = await helpers.analyse();
    const anonymous = supertest(kit.app.app);
    expect((await anonymous.get(POSTER_IMPORT_API_PATHS.list)).status).toBe(401);
    expect((await anonymous.get(POSTER_IMPORT_API_PATHS.byJob(jobId))).status).toBe(401);
    expect((await anonymous.get(POSTER_IMPORT_API_PATHS.thumbnail(jobId))).status).toBe(401);
    expect((await anonymous.put(POSTER_IMPORT_API_PATHS.draft(jobId)).set('Origin', TEST_ORIGIN).send({})).status).toBe(401);
    expect((await anonymous.post(POSTER_IMPORT_API_PATHS.apply(jobId)).set('Origin', TEST_ORIGIN).send({ revision: 1 })).status).toBe(401);
  });

  it('removes the review together with its expired job', async () => {
    const { jobId } = await helpers.analyse();
    await cleanupAiData(kit.app.ctx, Date.now() + 400 * 24 * 60 * 60 * 1000);
    expect(await AiPosterReviewModel.countDocuments({ jobId })).toBe(0);
    expect((await kit.api.get(POSTER_IMPORT_API_PATHS.byJob(jobId))).status).toBe(404);
  });
});
