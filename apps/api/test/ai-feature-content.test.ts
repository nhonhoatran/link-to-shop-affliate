import { Types } from 'mongoose';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AiJobModel } from '../src/models/ai-job-model';
import { OutfitModel } from '../src/models/outfit-model';
import { AI_STRAY_LINK_WARNING } from '../src/services/ai/ai-input-content';
import { startAiTestKit, type AiTestKit } from './helpers/ai-job-test-kit';
import { waitFor } from './helpers/fake-ai-worker';
import { seedOutfit } from './helpers/seed-outfits';

let kit: AiTestKit;

beforeAll(async () => {
  kit = await startAiTestKit();
});
afterAll(async () => {
  await kit.stop();
});
afterEach(async () => {
  await waitFor(async () => (await AiJobModel.countDocuments({ status: { $in: ['pending', 'running'] } })) === 0, 20_000);
});
beforeEach(async () => {
  Object.assign(kit.worker, { reply: null, earlyReject: null, delayMs: 0, requests: [] });
  await AiJobModel.deleteMany({});
  await OutfitModel.deleteMany({});
});

const dataOf = (prompt: string): Record<string, unknown> => {
  const match = /<<<DATA-([a-f0-9]+)\n([\s\S]*?)\nDATA-\1>>>/.exec(prompt);
  if (!match) throw new Error('No data fence in the prompt');
  return JSON.parse(match[2]!) as Record<string, unknown>;
};

const seedWithContent = async () => {
  const outfit = await seedOutfit({ slug: 'ai-content' });
  await OutfitModel.collection.updateOne(
    { _id: outfit._id },
    {
      $set: {
        number: 42,
        'items.0.variant': 'Đen',
        'items.0.productCode': 'SP001',
        'items.0.price': 299000,
        'items.1.hidden': true,
        ops: { revision: 1, steps: {}, content: { caption: 'Caption cũ', hashtags: '', handoffNote: 'ghi chú nội bộ' } },
      },
    },
  );
  return String(outfit._id);
};

describe('AI content draft', () => {
  it('builds the prompt from the database: visible items, number and saved content, nothing internal', async () => {
    const outfitId = await seedWithContent();
    const done = await kit.waitStatus((await kit.createJob({ feature: 'content', outfitId })).id, 'done');

    const data = dataOf(kit.worker.requests[0]!.prompt);
    expect(data).toEqual({
      title: 'Title ai-content',
      number: 42,
      items: [
        { name: 'Left jacket', variant: 'Đen', productCode: 'SP001', price: 299000 },
        { name: 'Left shoes' },
      ],
      savedContent: { caption: 'Caption cũ' },
    });
    expect(JSON.stringify(data)).not.toMatch(/shop\.example\.com|ghi chú nội bộ/);
    expect(done).toMatchObject({
      outfitId,
      outfitTitle: 'Title ai-content',
      result: { caption: 'c', hashtags: '#a', pinnedComment: 'Link: {{link}}', reviewReasons: [] },
      warnings: [],
    });
  });

  it('removes links the model wrote itself, keeps the {{link}} token and says so', async () => {
    const outfitId = await seedWithContent();
    kit.worker.reply = () => ({
      status: 200,
      body: {
        ok: true,
        durationMs: 1,
        output: {
          caption: 'Mặc đi chơi https://evil.example/x thật gọn\nGhé shopngon.vn/sale nhé',
          hashtags: '#ootd #under30',
          pinnedComment: 'Xem từng món: {{link}} hoặc www.fake.com',
          reviewReasons: ['Chưa rõ chất liệu'],
        },
      },
    });
    const done = await kit.waitStatus((await kit.createJob({ feature: 'content', outfitId })).id, 'done');
    expect(done.result).toEqual({
      caption: 'Mặc đi chơi thật gọn\nGhé nhé',
      hashtags: '#ootd #under30',
      pinnedComment: 'Xem từng món: {{link}} hoặc',
      reviewReasons: ['Chưa rõ chất liệu'],
    });
    expect(done.warnings).toEqual([AI_STRAY_LINK_WARNING]);
  });

  const runWith = async (output: Record<string, unknown>) => {
    const outfitId = await seedWithContent();
    kit.worker.reply = () => ({ status: 200, body: { ok: true, durationMs: 1, output: { hashtags: '#a', reviewReasons: [], ...output } } });
    return kit.waitStatus((await kit.createJob({ feature: 'content', outfitId })).id, 'done');
  };

  it.each([
    ['Link từng món: https://{{link}}', 'Link từng món: {{link}}'],
    ['Link: https://under30ss.com/{{link}} nhé', 'Link: {{link}} nhé'],
    ['Xem tại under30ss.vn/{{link}}', 'Xem tại {{link}}'],
    ['Link: https://under30ss.com/{{link}}/x nha', 'Link: {{link}} nha'],
  ])('never strips the {{link}} token together with a URL glued to it (%s)', async (pinnedComment, expected) => {
    const done = await runWith({ caption: 'c', pinnedComment });
    expect(done.result).toMatchObject({ pinnedComment: expected });
    expect(done.warnings).toEqual([AI_STRAY_LINK_WARNING]);
  });

  it('removes domain hashtags and short-link domains', async () => {
    const done = await runWith({ caption: 'Mua ở shope.ee/abc', hashtags: '#ootd #under30ss.vn', pinnedComment: '{{link}}' });
    expect(done.result).toMatchObject({ caption: 'Mua ở', hashtags: '#ootd' });
  });

  it('keeps prices and Vietnamese text that only look like domains', async () => {
    const caption = 'Giá 299.000đ, 1.299.000 VND, size M.L, v.v. Áo thun.co giãn, học.Me, đi học.me, Hà Nội.vn';
    const done = await runWith({ caption, pinnedComment: '{{link}}' });
    expect(done.result).toMatchObject({ caption });
    expect(done.warnings).toEqual([]);
  });

  it('answers 404 for an outfit that does not exist and queues nothing', async () => {
    const response = await kit.api.post('/api/admin/ai/jobs', { feature: 'content', outfitId: String(new Types.ObjectId()) });
    expect(response.status).toBe(404);
    expect(await AiJobModel.countDocuments({})).toBe(0);
  });

  it('lists jobs with the current outfit title', async () => {
    const outfitId = await seedWithContent();
    await kit.waitStatus((await kit.createJob({ feature: 'content', outfitId })).id, 'done');
    await OutfitModel.updateOne({ _id: outfitId }, { $set: { title: 'Tên mới' } });
    const list = (await kit.api.get(`/api/admin/ai/jobs?outfitId=${outfitId}`)).body as { items: { outfitTitle: string | null }[] };
    expect(list.items.map((item) => item.outfitTitle)).toEqual(['Tên mới']);
  });

  it('lets the operations page read the switches without waiting on the worker', async () => {
    const response = await kit.api.get('/api/admin/ai/status?health=0');
    expect(response.body).toMatchObject({ hasApiKey: true, workerConfigured: true, worker: null, features: { content: true } });
  });
});
