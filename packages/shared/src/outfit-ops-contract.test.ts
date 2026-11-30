import { describe, expect, it } from 'vitest';
import {
  applyOpsStepChange,
  checkOpsContentChange,
  computeOpsStage,
  OPS_STEP_KEYS,
  opsContentSchema,
  type OpsGateContext,
  type OpsSteps,
} from './outfit-ops-contract';

const stamp = { doneAt: '2026-11-30T02:00:00.000Z', by: 'ops@example.com' };
const allUpTo = (last: (typeof OPS_STEP_KEYS)[number]): OpsSteps => {
  const steps: OpsSteps = {};
  for (const key of OPS_STEP_KEYS.slice(0, OPS_STEP_KEYS.indexOf(last) + 1)) steps[key] = stamp;
  return steps;
};
const published: OpsGateContext = { status: 'published', content: {} };

describe('computeOpsStage', () => {
  it('is new without steps and stops at the first gap', () => {
    expect(computeOpsStage({})).toBe('new');
    expect(computeOpsStage(allUpTo('imagesApproved'))).toBe('imagesApproved');
    expect(computeOpsStage({ productsChecked: stamp, imagesApproved: stamp })).toBe('productsChecked');
  });
});

describe('applyOpsStepChange', () => {
  it('requires every earlier step', () => {
    expect(applyOpsStepChange({}, 'outfitApproved', true, published, stamp)).toEqual({ ok: false, reason: 'PREVIOUS_STEP' });
    const result = applyOpsStepChange(allUpTo('productsChecked'), 'outfitApproved', true, published, stamp);
    expect(result).toEqual({ ok: true, steps: allUpTo('outfitApproved') });
  });

  it('keeps the original stamp when a step is checked again', () => {
    const steps = allUpTo('outfitApproved');
    const result = applyOpsStepChange(steps, 'outfitApproved', true, published, { doneAt: 'later', by: 'other@example.com' });
    expect(result).toEqual({ ok: true, steps });
  });

  it('clears the step and every later one when unchecked', () => {
    const result = applyOpsStepChange(allUpTo('contentApproved'), 'imagesApproved', false, published, stamp);
    expect(result).toEqual({ ok: true, steps: allUpTo('outfitApproved') });
  });

  it('needs a published outfit for the real URL check', () => {
    const draft: OpsGateContext = { status: 'draft', content: {} };
    expect(applyOpsStepChange(allUpTo('contentApproved'), 'urlVerified', true, draft, stamp)).toEqual({
      ok: false,
      reason: 'NOT_PUBLISHED',
    });
  });

  it('needs the TikTok link and date before marking posted', () => {
    const steps = allUpTo('urlVerified');
    expect(applyOpsStepChange(steps, 'posted', true, published, stamp)).toEqual({ ok: false, reason: 'POST_DETAILS_MISSING' });
    const withPost: OpsGateContext = {
      status: 'published',
      content: { tiktokUrl: 'https://www.tiktok.com/@under30ss/video/1', postedAt: '2026-11-30' },
    };
    expect(applyOpsStepChange(steps, 'posted', true, withPost, stamp)).toEqual({ ok: true, steps: allUpTo('posted') });
  });
});

describe('ops content', () => {
  it('accepts TikTok links and calendar dates only', () => {
    expect(opsContentSchema.safeParse({ tiktokUrl: 'https://vt.tiktok.com/ZS123/', postedAt: '2026-02-28' }).success).toBe(true);
    expect(opsContentSchema.safeParse({ tiktokUrl: 'https://example.com/video' }).success).toBe(false);
    expect(opsContentSchema.safeParse({ tiktokUrl: 'http://www.tiktok.com/@a' }).success).toBe(false);
    expect(opsContentSchema.safeParse({ postedAt: '2026-02-30' }).success).toBe(false);
    expect(opsContentSchema.safeParse({ postedAt: '30/11/2026' }).success).toBe(false);
    expect(opsContentSchema.safeParse({ extra: 'x' }).success).toBe(false);
  });

  it('keeps the post details of a posted outfit', () => {
    expect(checkOpsContentChange(allUpTo('posted'), { tiktokUrl: '' })).toBe('POSTED_NEEDS_DETAILS');
    expect(checkOpsContentChange(allUpTo('urlVerified'), {})).toBeNull();
  });
});
