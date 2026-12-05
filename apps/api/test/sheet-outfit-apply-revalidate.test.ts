import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createOutfitKit, outfitByNumber, resetOutfitData, sampleGrids, seedProducts } from './helpers/sheet-outfit-test-kit';
import { startTestApp, type TestApp } from './helpers/test-app';

// The bookkeeping write after the loop fails, as a database error would.
vi.mock('../src/services/sheet-sync/sheet-outfit-write', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/services/sheet-sync/sheet-outfit-write')>()),
  touchSeen: async () => {
    throw new Error('database unavailable');
  },
}));

let testApp: TestApp;

beforeAll(async () => {
  testApp = await startTestApp();
});
afterAll(async () => {
  await testApp.stop();
});
beforeEach(async () => {
  await resetOutfitData();
  await seedProducts();
  testApp.revalidateHits.length = 0;
});

describe('outfit apply revalidation', () => {
  it('still revalidates outfits already published when a later write throws', async () => {
    const kit = await createOutfitKit(testApp);
    await expect(kit.run(sampleGrids())).rejects.toThrow('database unavailable');
    const published = (await outfitByNumber(14))!;
    expect(published.status).toBe('published');
    expect(testApp.revalidateHits.flatMap((hit) => hit.paths)).toContain(`/look/${published.slug}`);
  });
});
