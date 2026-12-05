import sharp from 'sharp';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AiJobModel } from '../src/models/ai-job-model';
import { OutfitModel } from '../src/models/outfit-model';
import type { AiJobRecord } from '../src/models/ai-job-model';
import { AI_ITEMS_CHANGED_MESSAGE, AI_DROPPED_LINES_WARNING, aiPhotoLimitWarning, imagePromptsHandler } from '../src/services/ai/ai-input-image-prompts';
import { PROVIDER_KEY, startAiTestKit, type AiTestKit } from './helpers/ai-job-test-kit';
import { waitFor } from './helpers/fake-ai-worker';
import { seedOutfit } from './helpers/seed-outfits';

let kit: AiTestKit;
let photo: Buffer;

beforeAll(async () => {
  kit = await startAiTestKit();
  photo = await sharp({ create: { width: 40, height: 40, channels: 3, background: '#d8c8a8' } }).png().toBuffer();
});
afterAll(async () => {
  await kit.stop();
});
afterEach(async () => {
  await waitFor(async () => (await AiJobModel.countDocuments({ status: { $in: ['pending', 'running'] } })) === 0, 20_000);
});
beforeEach(async () => {
  Object.assign(kit.worker, { earlyReject: null, delayMs: 0, requests: [] });
  kit.worker.reply = () => ({ status: 200, body: { ok: true, durationMs: 1, output: answer } });
  await kit.saveAi({ provider: { apiKey: PROVIDER_KEY } });
  await AiJobModel.deleteMany({});
  await OutfitModel.deleteMany({});
});

const answer = {
  items: [
    { itemId: 'item-1', line: 'black wool overshirt' },
    { itemId: 'ghost', line: 'invented item' },
    { itemId: 'item-3', line: 'white leather sneakers' },
    { itemId: 'item-3', line: 'duplicate line' },
  ],
  scene: 'quiet street, soft morning light',
  halfBodyDetails: 'overshirt collar',
  shoesFocus: 'white leather sneakers',
  reviewReasons: [],
};

const dataOf = (prompt: string) => {
  const match = /<<<DATA-([a-f0-9]+)\n([\s\S]*?)\nDATA-\1>>>/.exec(prompt);
  if (!match) throw new Error('No data fence in the prompt');
  return JSON.parse(match[2]!) as { items: { id: string; photo?: number }[]; photosSkipped?: number };
};

/** item-1, item-3 visible with stored photos; item-2 hidden. */
const seed = async () => {
  const outfit = await seedOutfit({ slug: 'ai-prompts' });
  await OutfitModel.collection.updateOne({ _id: outfit._id }, { $set: { 'items.1.hidden': true, 'items.0.promptHint': 'black overshirt' } });
  for (const item of outfit.items) kit.app.s3Objects.set(item.image.key, photo);
  return { outfitId: String(outfit._id), keys: outfit.items.map((item) => item.image.key) };
};

describe('AI image prompts', () => {
  it('sends visible items with their shop photos in order and keeps only lines for real items', async () => {
    const { outfitId } = await seed();
    const done = await kit.waitStatus((await kit.createJob({ feature: 'imagePrompts', outfitId })).id, 'done');

    const request = kit.worker.requests[0]!;
    expect(dataOf(request.prompt).items).toEqual([
      { id: 'item-1', name: 'Left jacket', promptHint: 'black overshirt', photo: 1 },
      { id: 'item-3', name: 'Left shoes', photo: 2 },
    ]);
    expect(request.images).toHaveLength(2);
    expect(done.result).toMatchObject({
      items: [
        { itemId: 'item-1', line: 'black wool overshirt' },
        { itemId: 'item-3', line: 'white leather sneakers' },
      ],
      scene: 'quiet street, soft morning light',
    });
    expect(done.warnings).toEqual([AI_DROPPED_LINES_WARNING]);
  });

  it('sends no photo when "Gửi kèm ảnh món" is off', async () => {
    const { outfitId } = await seed();
    await kit.saveAi({ provider: { apiKey: PROVIDER_KEY }, features: { imagePrompts: { includeItemImages: false } } });
    await kit.waitStatus((await kit.createJob({ feature: 'imagePrompts', outfitId })).id, 'done');
    expect(kit.worker.requests[0]!.images).toEqual([]);
    expect(dataOf(kit.worker.requests[0]!.prompt).items.every((item) => item.photo === undefined)).toBe(true);
  });

  it('caps photos at the per-job limit and says how many were sent', async () => {
    const { outfitId } = await seed();
    await kit.saveAi({ provider: { apiKey: PROVIDER_KEY }, limits: { maxImagesPerJob: 1 } });
    const done = await kit.waitStatus((await kit.createJob({ feature: 'imagePrompts', outfitId })).id, 'done');
    expect(kit.worker.requests[0]!.images).toHaveLength(1);
    expect(dataOf(kit.worker.requests[0]!.prompt)).toMatchObject({ photosSkipped: 1 });
    expect(done.warnings).toContain(aiPhotoLimitWarning(1));
  });

  it('fails clearly when an item with a photo was removed before the job ran', async () => {
    const { outfitId } = await seed();
    const job = { outfitId, input: { title: 't', items: [{ id: 'removed-item', name: 'x', photo: 1 }] } } as unknown as AiJobRecord;
    await expect(imagePromptsHandler.imageKeys!(job, kit.app.ctx)).rejects.toThrow(AI_ITEMS_CHANGED_MESSAGE);
  });

  it('rebuilds the input on "Chạy lại", so a job that failed after an item change can succeed', async () => {
    const { outfitId } = await seed();
    const stale = await AiJobModel.create({
      feature: 'imagePrompts', status: 'failed', outfitId, error: AI_ITEMS_CHANGED_MESSAGE,
      input: { title: 't', items: [{ id: 'removed-item', name: 'x', photo: 1 }] },
      createdBy: { id: outfitId, email: 'a@b.c' }, model: 'm', providerHost: 'h', promptVersion: 'v',
    });
    const retry = await kit.api.post(`/api/admin/ai/jobs/${stale._id}/retry`);
    expect(retry.status).toBe(201);
    const done = await kit.waitStatus(retry.body.id, 'done');
    expect(done.retryOf).toBe(String(stale._id));
    expect(dataOf(kit.worker.requests[0]!.prompt).items.map((item) => item.id)).toEqual(['item-1', 'item-3']);
  });
});
