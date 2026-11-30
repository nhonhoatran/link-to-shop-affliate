import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { OutfitModel } from '../src/models/outfit-model';
import { getAdminStats } from '../src/services/admin-stats-service';
import { seedOutfit } from './helpers/seed-outfits';
import { startTestApp, type TestApp } from './helpers/test-app';

let testApp: TestApp;

beforeAll(async () => {
  testApp = await startTestApp();
});

afterAll(async () => {
  await testApp.stop();
});

beforeEach(async () => {
  await OutfitModel.deleteMany({});
});

// 2026-11-30 10:00 in Asia/Ho_Chi_Minh (UTC+7). Defaults: review after 3 days, overdue after 5.
const NOW = new Date('2026-11-30T03:00:00Z');

const seedPosted = async (slug: string, postedAt: string, stage = 'posted') => {
  const created = await seedOutfit({ slug });
  await OutfitModel.updateOne(
    { _id: created._id },
    { $set: { ops: { stage, steps: {}, content: { postedAt, tiktokUrl: 'https://www.tiktok.com/@u/video/1' }, revision: 1 } } },
    { timestamps: false },
  );
};

describe('admin stats metricsDue', () => {
  it('lists posted outfits whose review window started, oldest post first, with overdue flags', async () => {
    await seedPosted('overdue', '2026-11-25');
    await seedPosted('due-today', '2026-11-27');
    await seedPosted('older', '2026-11-20');
    await seedPosted('too-early', '2026-11-28');
    await seedPosted('already-reviewed', '2026-11-10', 'metricsReviewed');
    await seedOutfit({ slug: 'no-ops' });

    const { metricsDue } = await getAdminStats(testApp.env, NOW);
    expect(metricsDue.map((item) => item.slug)).toEqual(['older', 'overdue', 'due-today']);
    expect(metricsDue.map((item) => item.overdue)).toEqual([true, true, false]);
    expect(metricsDue[2]).toMatchObject({ postedAt: '2026-11-27', dueOn: '2026-11-30', opsStage: 'posted' });
  });

  it('uses the admin time zone for today', async () => {
    await seedPosted('edge', '2026-11-27');
    // 2026-11-29 18:00 UTC is already 2026-11-30 in Ho Chi Minh, but still 2026-11-29 in UTC.
    const lateEvening = new Date('2026-11-29T18:00:00Z');
    expect((await getAdminStats(testApp.env, lateEvening)).metricsDue).toHaveLength(1);
    expect((await getAdminStats(testApp.env, new Date('2026-11-29T16:00:00Z'))).metricsDue).toHaveLength(0);
  });

  it('caps the list at 20 entries', async () => {
    for (let index = 0; index < 22; index += 1) await seedPosted(`p-${index}`, '2026-11-01');
    expect((await getAdminStats(testApp.env, NOW)).metricsDue).toHaveLength(20);
  });
});
