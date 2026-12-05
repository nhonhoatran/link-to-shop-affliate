import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiJobModel } from '../src/models/ai-job-model';
import { AiPosterReviewModel } from '../src/models/ai-poster-review-model';
import { CollectionModel } from '../src/models/collection-model';
import { ImportOperationModel } from '../src/models/import-operation-model';
import { ImportSessionModel } from '../src/models/import-session-model';
import { OutfitModel } from '../src/models/outfit-model';
import { cleanupAiData } from '../src/services/ai/ai-job-cleanup';
import { POSTER_BUSY_MESSAGE } from '../src/services/ai/ai-poster-apply-service';
import { POSTER_LOCKED_MESSAGE, lockPosterReview, storePosterReceipt } from '../src/services/ai/ai-poster-review-service';
import { startAiTestKit, type AiTestKit } from './helpers/ai-job-test-kit';
import { waitFor } from './helpers/fake-ai-worker';
import { makePoster, posterHelpers, resetPosterData } from './helpers/poster-import-kit';

let kit: AiTestKit;
let helpers: ReturnType<typeof posterHelpers>;

beforeAll(async () => {
  kit = await startAiTestKit();
  helpers = posterHelpers(kit, await makePoster());
});
afterAll(async () => {
  await kit.stop();
});
afterEach(async () => {
  vi.restoreAllMocks();
  await waitFor(async () => (await AiJobModel.countDocuments({ status: { $in: ['pending', 'running'] } })) === 0, 20_000);
});
beforeEach(() => resetPosterData(kit));

describe('AI poster import: concurrency and recovery', () => {
  it('converges concurrent applies of the same revision on one receipt', async () => {
    const { jobId } = await helpers.analyse();
    const results = await Promise.all([helpers.apply(jobId, 1), helpers.apply(jobId, 1), helpers.apply(jobId, 1)]);
    expect(results.map((result) => result.status)).toEqual([200, 200, 200]);
    expect(new Set(results.map((result) => result.body.outfitId)).size).toBe(1);
    expect(await OutfitModel.countDocuments()).toBe(1);
    expect(await CollectionModel.countDocuments()).toBe(1);
    expect(await ImportOperationModel.countDocuments()).toBe(1);
    expect((await helpers.detail(jobId)).review!.receipt).toMatchObject({ status: 'complete', outfitId: results[0]!.body.outfitId });
  });

  it('refuses a second apply while a fresh lock is held', async () => {
    const { jobId } = await helpers.analyse();
    const review = (await AiPosterReviewModel.findOne({ jobId }).lean())!;
    await ImportSessionModel.create({
      tokenId: null, ownerAdminId: review.createdBy, clientSessionId: `web-${jobId}`, contractVersion: 'desktop-import.v1',
      sourceLabel: review.filename, sourceFingerprint: 'a'.repeat(64),
    });
    await AiPosterReviewModel.updateOne({ jobId }, { $set: { receipt: { operationId: `${jobId}-r1`, payloadHash: 'a'.repeat(64), status: 'processing', lockId: 'other', lockedAt: new Date() } } });
    const busy = await helpers.apply(jobId, 1);
    expect(busy.status).toBe(409);
    expect(busy.body.error.message).toBe(POSTER_BUSY_MESSAGE);
    expect((await helpers.detail(jobId)).review).toMatchObject({ locked: true, receipt: { status: 'processing' } });
  });

  it('keeps a lease on an importer receipt that is still processing, so it can be taken over later', async () => {
    const { jobId } = await helpers.analyse();
    const review = (await AiPosterReviewModel.findOne({ jobId }).lean())!;
    const operationId = `${jobId}-r1`;
    const lockId = (await lockPosterReview(review._id, 1, operationId, 'a'.repeat(64), 60_000))!;
    await storePosterReceipt(review._id, 1, lockId, { operationId, payloadHash: 'a'.repeat(64), status: 'processing' });
    const stored = (await AiPosterReviewModel.findOne({ jobId }).lean())!.receipt as unknown as Record<string, unknown>;
    expect(stored).toMatchObject({ status: 'processing', lockId });
    expect(stored.lockedAt).toBeInstanceOf(Date);

    expect(await lockPosterReview(review._id, 1, operationId, 'a'.repeat(64), 60_000)).toBeNull();
    expect(await lockPosterReview(review._id, 1, operationId, 'a'.repeat(64), -1)).toEqual(expect.any(String));
  });

  it('takes over a processing receipt that carries no lease', async () => {
    const { jobId } = await helpers.analyse();
    const review = (await AiPosterReviewModel.findOne({ jobId }).lean())!;
    await AiPosterReviewModel.updateOne({ jobId }, { $set: { receipt: { operationId: `${jobId}-r1`, payloadHash: 'a'.repeat(64), status: 'processing' } } });
    expect(await lockPosterReview(review._id, 1, `${jobId}-r1`, 'a'.repeat(64), 60_000)).toEqual(expect.any(String));
  });

  it('reconciles a partial write without the source image and creates no duplicates', async () => {
    const { jobId } = await helpers.analyse();
    vi.spyOn(kit.app.ctx, 'revalidate').mockRejectedValueOnce(new Error('website unreachable'));
    expect((await helpers.apply(jobId, 1)).status).toBe(500);

    const partial = await helpers.detail(jobId);
    expect(partial.review).toMatchObject({ locked: true, receipt: { status: 'failed', retryOnly: true } });
    expect(await OutfitModel.countDocuments()).toBe(1);
    const locked = await helpers.save(jobId, 1, partial.review!.draft);
    expect(locked.status).toBe(409);
    expect(locked.body.error.message).toBe(POSTER_LOCKED_MESSAGE);

    await cleanupAiData(kit.app.ctx, Date.now() + 30 * 24 * 60 * 60 * 1000);
    expect((await helpers.detail(jobId)).source).toBeNull();
    const retry = await helpers.apply(jobId, 1);
    expect(retry.status).toBe(200);
    expect(retry.body.outfitId).toBe(String((await OutfitModel.findOne().lean())!._id));
    expect(await OutfitModel.countDocuments()).toBe(1);
    expect(await CollectionModel.countDocuments()).toBe(1);
    expect(await ImportOperationModel.countDocuments()).toBe(1);
    expect((await helpers.detail(jobId)).status).toBe('created');
  });
});
