import sharp from 'sharp';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { IMAGE_CHECK_KEYS } from '@under30ss/shared';
import { AiJobModel } from '../src/models/ai-job-model';
import { OutfitModel } from '../src/models/outfit-model';
import { Types } from 'mongoose';
import type { AiJobRecord } from '../src/models/ai-job-model';
import {
  AI_CHECK_LIMIT_TOO_LOW_MESSAGE,
  AI_CHECK_NO_SHOP_PHOTOS_MESSAGE,
  AI_UNKNOWN_CHECK_ITEMS_WARNING,
  aiCheckedPhotosLimitMessage,
  imageCheckHandler,
} from '../src/services/ai/ai-input-image-check';
import { AI_ITEMS_CHANGED_MESSAGE, aiPhotoLimitWarning } from '../src/services/ai/ai-input-image-prompts';
import { PROVIDER_KEY, startAiTestKit, type AiTestKit } from './helpers/ai-job-test-kit';
import { waitFor } from './helpers/fake-ai-worker';
import { seedOutfit } from './helpers/seed-outfits';

let kit: AiTestKit;
let shopPhoto: Buffer;
let modelPhoto: Buffer;

beforeAll(async () => {
  kit = await startAiTestKit();
  shopPhoto = await sharp({ create: { width: 40, height: 40, channels: 3, background: '#d8c8a8' } }).png().toBuffer();
  modelPhoto = await sharp({ create: { width: 30, height: 60, channels: 3, background: '#203040' } }).png().toBuffer();
});
afterAll(async () => {
  await kit.stop();
});
afterEach(async () => {
  await waitFor(async () => (await AiJobModel.countDocuments({ status: { $in: ['pending', 'running'] } })) === 0, 20_000);
});
beforeEach(async () => {
  Object.assign(kit.worker, { earlyReject: null, delayMs: 0, requests: [] });
  kit.worker.reply = () => ({ status: 200, body: { ok: true, durationMs: 1, output: answer() } });
  await kit.saveAi({ provider: { apiKey: PROVIDER_KEY } });
  await AiJobModel.deleteMany({});
  await OutfitModel.deleteMany({});
});

// Reversed key order, an unknown item and a repeated item, as a model might answer.
const answer = () => ({
  checks: [...IMAGE_CHECK_KEYS].reverse().map((key) => ({
    key,
    verdict: key === 'item-color' ? 'doubt' : 'pass',
    note: key === 'item-color' ? 'Giày trong ảnh trắng hơn ảnh shop' : '',
    itemIds: key === 'item-color' ? ['item-3', 'ghost', 'item-3'] : [],
  })),
  summary: 'Xem lại màu giày.',
});

interface CheckData {
  images: { photo: number; role: string; itemId?: string }[];
  items: { id: string }[];
  checklist: { key: string; label: string }[];
  shopPhotosSkipped?: number;
}

const dataOf = (prompt: string): CheckData => {
  const match = /<<<DATA-([a-f0-9]+)\n([\s\S]*?)\nDATA-\1>>>/.exec(prompt);
  if (!match) throw new Error('No data fence in the prompt');
  return JSON.parse(match[2]!) as CheckData;
};

/** item-1, item-3 visible with stored photos; item-2 hidden. */
const seed = async () => {
  const outfit = await seedOutfit({ slug: 'ai-check' });
  await OutfitModel.collection.updateOne({ _id: outfit._id }, { $set: { 'items.1.hidden': true } });
  for (const item of outfit.items) kit.app.s3Objects.set(item.image.key, shopPhoto);
  kit.app.s3Objects.set(outfit.modelImage.key, modelPhoto);
  return String(outfit._id);
};

const sizeOf = async (dataBase64: string) => {
  const { width, height } = await sharp(Buffer.from(dataBase64, 'base64')).metadata();
  return `${width}x${height}`;
};

describe('AI image check', () => {
  it('checks the current model photo against visible shop photos when nothing was uploaded', async () => {
    const outfitId = await seed();
    const done = await kit.waitStatus((await kit.createJob({ feature: 'imageCheck', outfitId })).id, 'done');

    const request = kit.worker.requests[0]!;
    const data = dataOf(request.prompt);
    expect(data.images).toEqual([
      { photo: 1, role: 'generated' },
      { photo: 2, role: 'shop', itemId: 'item-1' },
      { photo: 3, role: 'shop', itemId: 'item-3' },
    ]);
    expect(data.items.map((item) => item.id)).toEqual(['item-1', 'item-3']);
    expect(data.checklist.map((item) => item.key)).toEqual(IMAGE_CHECK_KEYS);
    expect(await Promise.all(request.images.map((image) => sizeOf(image.dataBase64)))).toEqual(['30x60', '40x40', '40x40']);

    const result = done.result as { checks: { key: string; itemIds: string[] }[] };
    expect(result.checks.map((check) => check.key)).toEqual(IMAGE_CHECK_KEYS);
    expect(result.checks[0]).toMatchObject({ key: 'item-color', verdict: 'doubt', itemIds: ['item-3'] });
    expect(done.warnings).toEqual([AI_UNKNOWN_CHECK_ITEMS_WARNING]);
  });

  it('sends uploaded photos first and cuts shop photos at the per-job limit', async () => {
    const outfitId = await seed();
    await kit.saveAi({ provider: { apiKey: PROVIDER_KEY }, limits: { maxImagesPerJob: 3 } });
    const first = (await kit.upload(modelPhoto)).body.id;
    const second = (await kit.upload(modelPhoto)).body.id;
    const done = await kit.waitStatus((await kit.createJob({ feature: 'imageCheck', outfitId, attachmentIds: [first, second] })).id, 'done');

    const request = kit.worker.requests[0]!;
    expect(dataOf(request.prompt)).toMatchObject({
      images: [{ photo: 1, role: 'generated' }, { photo: 2, role: 'generated' }, { photo: 3, role: 'shop', itemId: 'item-1' }],
      shopPhotosSkipped: 1,
    });
    expect(await Promise.all(request.images.map((image) => sizeOf(image.dataBase64)))).toEqual(['30x60', '30x60', '40x40']);
    expect(done.attachmentCount).toBe(2);
    expect(done.warnings).toContain(aiPhotoLimitWarning(1));
  });

  it('refuses uploads that leave no room for a shop photo', async () => {
    const outfitId = await seed();
    await kit.saveAi({ provider: { apiKey: PROVIDER_KEY }, limits: { maxImagesPerJob: 2 } });
    const ids = [(await kit.upload(modelPhoto)).body.id, (await kit.upload(modelPhoto)).body.id];
    const response = await kit.api.post('/api/admin/ai/jobs', { feature: 'imageCheck', outfitId, attachmentIds: ids });
    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe(aiCheckedPhotosLimitMessage(1));
  });

  it('refuses to run when no shop photo could be sent', async () => {
    const outfitId = await seed();
    await kit.saveAi({ provider: { apiKey: PROVIDER_KEY }, limits: { maxImagesPerJob: 1 } });
    const lowLimit = await kit.api.post('/api/admin/ai/jobs', { feature: 'imageCheck', outfitId });
    expect(lowLimit.status).toBe(400);
    expect(lowLimit.body.error.message).toBe(AI_CHECK_LIMIT_TOO_LOW_MESSAGE);

    await kit.saveAi({ provider: { apiKey: PROVIDER_KEY } });
    await OutfitModel.collection.updateOne({ _id: new Types.ObjectId(outfitId) }, { $set: { 'items.0.hidden': true, 'items.2.hidden': true } });
    const noPhotos = await kit.api.post('/api/admin/ai/jobs', { feature: 'imageCheck', outfitId });
    expect(noPhotos.status).toBe(400);
    expect(noPhotos.body.error.message).toBe(AI_CHECK_NO_SHOP_PHOTOS_MESSAGE);
    expect(kit.worker.requests).toHaveLength(0);
  });

  it('fails clearly when an item was hidden after the job was queued', async () => {
    const outfitId = await seed();
    const job = await AiJobModel.create({
      feature: 'imageCheck', status: 'pending', outfitId, attachmentIds: [],
      input: { title: 't', images: [{ photo: 1, role: 'generated' }, { photo: 2, role: 'shop', itemId: 'item-2' }], items: [], checklist: [] },
      createdBy: { id: outfitId, email: 'a@b.c' }, model: 'm', providerHost: 'h', promptVersion: 'v',
    });
    await expect(imageCheckHandler.imageKeys!(job.toObject() as AiJobRecord, kit.app.ctx)).rejects.toThrow(AI_ITEMS_CHANGED_MESSAGE);
    await AiJobModel.deleteOne({ _id: job._id });
  });

  it('runs again with fresh data on "Chạy lại"', async () => {
    const outfitId = await seed();
    kit.worker.reply = () => ({ status: 500, body: { ok: false, code: 'codex_failed', message: 'boom', retryable: false } });
    const failed = await kit.waitStatus((await kit.createJob({ feature: 'imageCheck', outfitId })).id, 'failed');
    kit.worker.reply = () => ({ status: 200, body: { ok: true, durationMs: 1, output: answer() } });
    const retry = await kit.api.post(`/api/admin/ai/jobs/${failed.id}/retry`);
    expect(retry.status).toBe(201);
    expect((await kit.waitStatus(retry.body.id, 'done')).retryOf).toBe(failed.id);
  });

  it('fails the job with a clear message when the answer leaves out a checklist item', async () => {
    const outfitId = await seed();
    kit.worker.reply = () => ({ status: 200, body: { ok: true, durationMs: 1, output: { ...answer(), checks: answer().checks.slice(1) } } });
    const failed = await kit.waitStatus((await kit.createJob({ feature: 'imageCheck', outfitId })).id, 'failed');
    expect(failed.error).toBe('Kết quả AI không đúng cấu trúc, bấm Chạy lại');
  });
});
