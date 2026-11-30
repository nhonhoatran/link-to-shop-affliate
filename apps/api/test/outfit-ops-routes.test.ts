import supertest from 'supertest';
import { OPS_GATE_MESSAGES, OPS_STEP_KEYS, type OpsStepKey } from '@under30ss/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { OutfitModel } from '../src/models/outfit-model';
import { buildOutfitPayload } from './helpers/outfit-payloads';
import { TEST_EMAIL, TEST_ORIGIN, loggedInAgent, startTestApp, type TestApp } from './helpers/test-app';

let testApp: TestApp;
let agent: Awaited<ReturnType<typeof loggedInAgent>>;

beforeAll(async () => {
  testApp = await startTestApp();
  agent = await loggedInAgent(testApp);
});

afterAll(async () => {
  await testApp.stop();
});

beforeEach(async () => {
  await OutfitModel.deleteMany({});
  testApp.revalidateHits.length = 0;
});

const createOutfit = async (status: 'draft' | 'published' = 'published'): Promise<string> => {
  const response = await agent
    .post('/api/admin/outfits')
    .set('Origin', TEST_ORIGIN)
    .send(buildOutfitPayload({ slug: `look-${Math.random().toString(36).slice(2, 8)}`, status }));
  return response.body.id as string;
};
const getOps = (id: string) => agent.get(`/api/admin/outfits/${id}/ops`);
const setStep = (id: string, step: string, done: boolean) =>
  agent.put(`/api/admin/outfits/${id}/ops/steps/${step}`).set('Origin', TEST_ORIGIN).send({ done });
const putContent = (id: string, body: object) =>
  agent.put(`/api/admin/outfits/${id}/ops/content`).set('Origin', TEST_ORIGIN).send(body);
const checkUpTo = async (id: string, last: OpsStepKey) => {
  for (const key of OPS_STEP_KEYS.slice(0, OPS_STEP_KEYS.indexOf(last) + 1)) {
    if (key === 'posted') await putContent(id, { tiktokUrl: 'https://www.tiktok.com/@u/video/1', postedAt: '2026-11-20' });
    const response = await setStep(id, key, true);
    expect(response.status).toBe(200);
  }
};

describe('outfit ops progress', () => {
  it('returns defaults for an outfit without ops and 404 for unknown ids', async () => {
    const id = await createOutfit();
    const response = await getOps(id);
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ stage: 'new', steps: {}, content: {} });
    expect((await getOps('64b000000000000000000000')).status).toBe(404);
    expect((await getOps('not-an-id')).status).toBe(404);
  });

  it('stamps steps with the admin email and advances the stage in order', async () => {
    const id = await createOutfit();
    const skipped = await setStep(id, 'imagesApproved', true);
    expect(skipped.status).toBe(409);
    expect(skipped.body.error.message).toBe(OPS_GATE_MESSAGES.PREVIOUS_STEP);
    expect(skipped.body.error.fields.step).toBe(OPS_GATE_MESSAGES.PREVIOUS_STEP);

    const first = await setStep(id, 'productsChecked', true);
    expect(first.status).toBe(200);
    expect(first.body.stage).toBe('productsChecked');
    expect(first.body.steps.productsChecked.by).toBe(TEST_EMAIL);
    expect(new Date(first.body.steps.productsChecked.doneAt).toISOString()).toBe(first.body.steps.productsChecked.doneAt);
    const second = await setStep(id, 'outfitApproved', true);
    expect(second.body.stage).toBe('outfitApproved');
  });

  it('keeps the original stamp when a step is checked again', async () => {
    const id = await createOutfit();
    const first = await setStep(id, 'productsChecked', true);
    const again = await setStep(id, 'productsChecked', true);
    expect(again.body.steps.productsChecked).toEqual(first.body.steps.productsChecked);
  });

  it('unchecking clears that step and every later one', async () => {
    const id = await createOutfit();
    await checkUpTo(id, 'imagesApproved');
    const response = await setStep(id, 'outfitApproved', false);
    expect(response.status).toBe(200);
    expect(response.body.stage).toBe('productsChecked');
    expect(Object.keys(response.body.steps)).toEqual(['productsChecked']);
  });

  it('404s for an unknown step and rejects a bad body', async () => {
    const id = await createOutfit();
    expect((await setStep(id, 'nope', true)).status).toBe(404);
    const bad = await agent.put(`/api/admin/outfits/${id}/ops/steps/productsChecked`).set('Origin', TEST_ORIGIN).send({ done: 'yes' });
    expect(bad.status).toBe(400);
  });

  it('blocks urlVerified for a draft outfit', async () => {
    const id = await createOutfit('draft');
    await checkUpTo(id, 'contentApproved');
    const response = await setStep(id, 'urlVerified', true);
    expect(response.status).toBe(409);
    expect(response.body.error.message).toBe(OPS_GATE_MESSAGES.NOT_PUBLISHED);
  });

  it('requires TikTok link and date before posted, then protects them', async () => {
    const id = await createOutfit();
    await checkUpTo(id, 'urlVerified');
    const blocked = await setStep(id, 'posted', true);
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.message).toBe(OPS_GATE_MESSAGES.POST_DETAILS_MISSING);

    const content = { tiktokUrl: 'https://www.tiktok.com/@u/video/1', postedAt: '2026-11-20', caption: 'hi' };
    expect((await putContent(id, content)).status).toBe(200);
    const posted = await setStep(id, 'posted', true);
    expect(posted.status).toBe(200);
    expect(posted.body.stage).toBe('posted');
    expect(posted.body.metricsDueOn).toBe('2026-11-23');

    const cleared = await putContent(id, { caption: 'hi' });
    expect(cleared.status).toBe(409);
    expect(cleared.body.error.message).toBe(OPS_GATE_MESSAGES.POSTED_NEEDS_DETAILS);
    const edited = await putContent(id, { ...content, caption: 'changed' });
    expect(edited.status).toBe(200);
    expect(edited.body.content.caption).toBe('changed');

    const reviewed = await setStep(id, 'metricsReviewed', true);
    expect(reviewed.body.stage).toBe('metricsReviewed');
    expect(reviewed.body.metricsDueOn).toBeUndefined();
  });

  it('replaces the whole content bundle and rejects invalid fields', async () => {
    const id = await createOutfit();
    await putContent(id, { caption: 'one', hashtags: '#a' });
    const replaced = await putContent(id, { pinnedComment: 'link' });
    expect(replaced.body.content).toEqual({ pinnedComment: 'link' });
    expect((await putContent(id, { tiktokUrl: 'https://example.com/x' })).status).toBe(400);
    expect((await putContent(id, { postedAt: '2026-13-40' })).status).toBe(400);
    expect((await putContent(id, { unknown: 'x' })).status).toBe(400);
  });

  it('does not change outfit updatedAt or revalidate the web app', async () => {
    const id = await createOutfit();
    const before = (await OutfitModel.findById(id).lean())?.updatedAt.getTime();
    await new Promise((resolve) => setTimeout(resolve, 15));
    testApp.revalidateHits.length = 0;
    await setStep(id, 'productsChecked', true);
    await putContent(id, { caption: 'x' });
    expect((await OutfitModel.findById(id).lean())?.updatedAt.getTime()).toBe(before);
    expect(testApp.revalidateHits).toHaveLength(0);
  });

  it('stays consistent under concurrent writes', async () => {
    const id = await createOutfit();
    const results = await Promise.all(Array.from({ length: 6 }, (_, index) => putContent(id, { caption: `c${index}` })));
    const statuses = results.map((response) => response.status);
    expect(statuses.every((status) => status === 200 || status === 409)).toBe(true);
    expect(statuses).toContain(200);
    const record = await OutfitModel.findById(id).lean();
    expect(record?.ops?.revision).toBe(statuses.filter((status) => status === 200).length);
  });

  it('requires a session and a valid Origin', async () => {
    const id = await createOutfit();
    const anon = supertest(testApp.app);
    expect((await anon.get(`/api/admin/outfits/${id}/ops`)).status).toBe(401);
    expect((await anon.put(`/api/admin/outfits/${id}/ops/steps/productsChecked`).set('Origin', TEST_ORIGIN).send({ done: true })).status).toBe(401);
    const foreign = await agent
      .put(`/api/admin/outfits/${id}/ops/steps/productsChecked`)
      .set('Origin', 'https://untrusted.example')
      .send({ done: true });
    expect(foreign.status).toBe(403);
  });
});
