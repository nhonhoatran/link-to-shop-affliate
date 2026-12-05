import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { POSTER_IMPORT_API_PATHS } from '@under30ss/shared';
import { AiJobModel } from '../src/models/ai-job-model';
import { CollectionModel } from '../src/models/collection-model';
import { ImportMediaModel } from '../src/models/import-media-model';
import { ImportOperationModel } from '../src/models/import-operation-model';
import { ImportSessionModel } from '../src/models/import-session-model';
import { OutfitModel } from '../src/models/outfit-model';
import { cleanupAiData } from '../src/services/ai/ai-job-cleanup';
import { POSTER_INVALID_DRAFT_MESSAGE, POSTER_SOURCE_GONE_MESSAGE, posterItemMediaId } from '../src/services/ai/ai-poster-apply-service';
import { POSTER_LOCKED_MESSAGE } from '../src/services/ai/ai-poster-review-service';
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
  await waitFor(async () => (await AiJobModel.countDocuments({ status: { $in: ['pending', 'running'] } })) === 0, 20_000);
});
beforeEach(() => resetPosterData(kit));

type Helpers = ReturnType<typeof posterHelpers>;
const analyse = (...args: Parameters<Helpers['analyse']>) => helpers.analyse(...args);
const detail = (...args: Parameters<Helpers['detail']>) => helpers.detail(...args);
const save = (...args: Parameters<Helpers['save']>) => helpers.save(...args);
const apply = (...args: Parameters<Helpers['apply']>) => helpers.apply(...args);

describe('AI poster import: apply', () => {
  it('creates one draft collection and outfit, returns the same receipt on repeat, then locks the draft', async () => {
    const { jobId } = await analyse();
    const first = await apply(jobId, 1);
    expect(first.status).toBe(200);
    const { outfitId, collectionId } = first.body;
    expect(first.body).toMatchObject({ adminOutfitPath: `/admin/outfits/${outfitId}`, adminCollectionPath: `/admin/collections/${collectionId}` });

    const outfit = await OutfitModel.findById(outfitId).lean();
    expect(outfit).toMatchObject({ status: 'draft', featured: false, title: 'Look thu dong', slug: 'look-thu-dong' });
    expect(outfit!.items.map((item) => item.name)).toEqual(['Ao khoac', 'Giay']);
    expect(outfit!.items[0]!.anchor).toBeTruthy();
    expect(await CollectionModel.findById(collectionId).lean()).toMatchObject({ status: 'draft', slug: 'look-thu-dong' });

    const again = await apply(jobId, 1);
    expect(again.status).toBe(200);
    expect({ outfitId: again.body.outfitId, collectionId: again.body.collectionId }).toEqual({ outfitId, collectionId });
    expect(await OutfitModel.countDocuments()).toBe(1);
    expect(await CollectionModel.countDocuments()).toBe(1);
    expect(await ImportOperationModel.countDocuments()).toBe(1);
    expect(await ImportMediaModel.countDocuments()).toBe(3);

    const session = await ImportSessionModel.findOne({ clientSessionId: `web-${jobId}` }).lean();
    expect(session).toMatchObject({ tokenId: null, sourceLabel: 'poster-1.png', mediaCount: 3, operationCount: 1 });
    expect((await ImportOperationModel.findOne().lean())!.operationId).toBe(`${jobId}-r1`);

    const view = await detail(jobId);
    expect(view.status).toBe('created');
    expect(view.review).toMatchObject({ locked: true, receipt: { status: 'complete', adminOutfitPath: `/admin/outfits/${outfitId}` } });
    const locked = await save(jobId, 1, view.review!.draft);
    expect(locked.status).toBe(409);
    expect(locked.body.error.message).toBe(POSTER_LOCKED_MESSAGE);
    const row = (await kit.api.get(`${POSTER_IMPORT_API_PATHS.list}?status=created`)).body.items[0];
    expect(row).toMatchObject({ jobId, status: 'created', adminOutfitPath: `/admin/outfits/${outfitId}` });
    expect((await kit.api.get(`${POSTER_IMPORT_API_PATHS.list}?status=review`)).body.total).toBe(0);
  });

  it('refuses a stale revision and an invalid draft with the failing paths', async () => {
    const { jobId } = await analyse();
    const { review } = await detail(jobId);
    const draft = { ...review!.draft, modelCrop: null, items: review!.draft.items.map((item, index) => (index === 0 ? { ...item, name: '', crop: null } : item)) };
    expect((await save(jobId, 1, draft)).status).toBe(200);

    expect((await apply(jobId, 1)).status).toBe(409);
    const invalid = await apply(jobId, 2);
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.message).toBe(POSTER_INVALID_DRAFT_MESSAGE);
    expect(Object.keys(invalid.body.error.fields).sort()).toEqual(['items.0.crop', 'items.0.name', 'modelCrop']);
    expect(await OutfitModel.countDocuments()).toBe(0);
    expect((await detail(jobId)).review!.locked).toBe(false);
  });

  it('reports a taken slug on the right field and lets the draft be fixed and applied', async () => {
    const first = await analyse();
    expect((await apply(first.jobId, 1)).status).toBe(200);
    const second = await analyse('poster-2.png');
    const { review } = await detail(second.jobId);

    const collectionTaken = await apply(second.jobId, 1);
    expect(collectionTaken.status).toBe(409);
    expect(Object.keys(collectionTaken.body.error.fields)).toEqual(['collection.slug']);
    expect((await detail(second.jobId)).review).toMatchObject({ locked: false });

    const renamedCollection = await save(second.jobId, 1, { ...review!.draft, collection: { ...review!.draft.collection, slug: 'bo-suu-tap-moi' } });
    expect(renamedCollection.status).toBe(200);
    const outfitTaken = await apply(second.jobId, 2);
    expect(outfitTaken.status).toBe(409);
    expect(Object.keys(outfitTaken.body.error.fields)).toEqual(['slug']);
    expect(await CollectionModel.countDocuments()).toBe(1);

    expect((await save(second.jobId, 2, { ...renamedCollection.body.review.draft, slug: 'look-moi' })).status).toBe(200);
    expect((await apply(second.jobId, 3)).status).toBe(200);
    expect(await OutfitModel.countDocuments()).toBe(2);
    expect(await CollectionModel.countDocuments()).toBe(2);
    expect((await ImportOperationModel.findOne({ operationId: `${second.jobId}-r3` }).lean())!.status).toBe('complete');
  });

  it('answers 410 when the source image was already cleaned up, but still returns a finished receipt', async () => {
    const created = await analyse();
    expect((await apply(created.jobId, 1)).status).toBe(200);
    const pending = await analyse('poster-2.png');
    await cleanupAiData(kit.app.ctx, Date.now() + 30 * 24 * 60 * 60 * 1000);

    const gone = await apply(pending.jobId, 1);
    expect(gone.status).toBe(410);
    expect(gone.body.error.message).toBe(POSTER_SOURCE_GONE_MESSAGE);
    expect(await OutfitModel.countDocuments()).toBe(1);
    const view = await detail(pending.jobId);
    expect(view.source).toBeNull();
    expect(view.review!.locked).toBe(false);
    expect((await kit.api.get(`${POSTER_IMPORT_API_PATHS.list}?status=review`)).body.items[0].thumbnailPath).toBeNull();

    expect((await apply(created.jobId, 1)).status).toBe(200);
  });

  it('keeps media ids within the importer limit for long item ids', () => {
    expect(posterItemMediaId('a1', 3)).toBe('item-a1-r3');
    expect(posterItemMediaId('x'.repeat(96), 3)).toMatch(/^item-[a-f0-9]{32}-r3$/);
  });
});
