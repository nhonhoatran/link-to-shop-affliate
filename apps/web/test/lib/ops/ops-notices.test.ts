import { describe, expect, it } from 'vitest';
import type { OpsSteps } from '@under30ss/shared';
import {
  buildHandoffNoteTemplate,
  buildOpsNotices,
  buildPinnedCommentSuggestion,
  nextOpsStep,
  toContentValues,
} from '@/lib/ops/ops-notices';
import { todayInTimeZone } from '@/lib/ops/today-in-time-zone';

const stamp = { doneAt: '2026-11-20T03:00:00.000Z', by: 'a@b.c' };
const steps = (...keys: (keyof OpsSteps)[]): OpsSteps => Object.fromEntries(keys.map((key) => [key, stamp]));

describe('buildOpsNotices', () => {
  const base = { status: 'published' as const, steps: {}, today: '2026-11-30' };

  it('says the /<số> link is not usable without a number', () => {
    expect(buildOpsNotices({ ...base, number: undefined })[0]).toContain('/<số> chưa dùng được');
    expect(buildOpsNotices({ ...base, number: 15 })).toEqual([]);
  });

  it('warns about a 404 when posted but still a draft', () => {
    const notices = buildOpsNotices({ ...base, number: 15, status: 'draft', steps: steps('posted') });
    expect(notices).toHaveLength(1);
    expect(notices[0]).toContain('404');
  });

  it('warns once the metrics review is due and not yet done', () => {
    const due = { ...base, number: 15, steps: steps('posted'), metricsDueOn: '2026-11-29' };
    expect(buildOpsNotices(due)[0]).toContain('hạn xem số liệu');
    expect(buildOpsNotices({ ...due, metricsDueOn: '2026-12-02' })).toEqual([]);
    expect(buildOpsNotices({ ...due, steps: steps('posted', 'metricsReviewed') })).toEqual([]);
  });
});

describe('nextOpsStep', () => {
  it('returns the first unchecked milestone', () => {
    expect(nextOpsStep({})).toBe('productsChecked');
    expect(nextOpsStep(steps('productsChecked', 'outfitApproved'))).toBe('imagesApproved');
  });
});

describe('buildHandoffNoteTemplate', () => {
  it('lists header, finished steps, unchecked data and the next step', () => {
    const text = buildHandoffNoteTemplate({
      number: 15,
      title: 'Streetwear',
      steps: steps('productsChecked'),
      items: [
        { name: 'Áo', productCode: 'P1', price: 1, affiliateUrl: 'https://x.test' },
        { name: 'Quần', productCode: 'P2', affiliateUrl: '' },
        { name: 'Ẩn', affiliateUrl: '', hidden: true },
      ],
    });
    expect(text).toContain('Outfit #15 · Streetwear');
    expect(text).toContain('Bước đã xong: Bước 1 · Nhập và kiểm tra sản phẩm');
    expect(text).toContain('Mục chưa kiểm: P2: thiếu giá, link');
    expect(text).not.toContain('Ẩn');
    expect(text).toContain('Bước kế tiếp: Duyệt 1 · Chốt outfit');
  });

  it('copes with a new outfit that has no number', () => {
    const text = buildHandoffNoteTemplate({ title: 'T', steps: {}, items: [] });
    expect(text).toContain('Outfit (chưa có số) · T');
    expect(text).toContain('Bước đã xong: chưa có');
  });
});

describe('buildPinnedCommentSuggestion', () => {
  it('builds "Link từng món: <origin>/<số>" and nothing without a number', () => {
    expect(buildPinnedCommentSuggestion('https://under30ss.vn/', 15)).toBe('Link từng món: https://under30ss.vn/15');
    expect(buildPinnedCommentSuggestion('https://under30ss.vn', undefined)).toBe('');
  });
});

describe('toContentValues', () => {
  it('turns missing fields into empty strings', () => {
    expect(toContentValues({ caption: 'Hi' })).toEqual({
      caption: 'Hi',
      hashtags: '',
      pinnedComment: '',
      tiktokUrl: '',
      postedAt: '',
      handoffNote: '',
    });
  });
});

describe('todayInTimeZone', () => {
  it('uses the calendar day of the given zone', () => {
    const instant = new Date('2026-11-29T20:00:00Z');
    expect(todayInTimeZone('Asia/Ho_Chi_Minh', instant)).toBe('2026-11-30');
    expect(todayInTimeZone('UTC', instant)).toBe('2026-11-29');
  });
});
