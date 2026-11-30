import { describe, expect, it } from 'vitest';
import type { LinkCheckResult } from '@under30ss/shared';
import { applyTikTokUrlChange } from '@/lib/ops/apply-tiktok-url-change';
import { buildStepFacts, countLinkCheckItems, type FactItem } from '@/lib/ops/ops-facts';
import { toContentValues } from '@/lib/ops/ops-notices';

const item = (overrides: Partial<FactItem> = {}): FactItem => ({
  id: 'i1',
  name: 'Áo',
  side: 'left',
  order: 0,
  affiliateUrl: 'https://shop.test/a',
  anchor: { x: 20, y: 30 },
  ...overrides,
});
const base = { status: 'published' as const, modelImage: { width: 1080, height: 1920 }, content: {} };

describe('buildStepFacts', () => {
  it('counts product codes and missing prices among visible items only', () => {
    const facts = buildStepFacts({
      ...base,
      items: [
        item({ productCode: 'P1', price: 100000 }),
        item({ id: 'i2', productCode: 'P2' }),
        item({ id: 'i3', hidden: true }),
        item({ id: 'i4', side: 'right' }),
      ],
    });
    expect(facts.productsChecked).toEqual(['2/3 món hiển thị có mã SP; 2 chưa có giá.']);
  });

  it('says so when no item is visible', () => {
    expect(buildStepFacts({ ...base, items: [] }).productsChecked).toEqual(['Chưa có món hiển thị nào.']);
  });

  it('lists cards per side and the hidden items by code (name as fallback)', () => {
    const facts = buildStepFacts({
      ...base,
      items: [
        item(),
        item({ id: 'i2', side: 'right' }),
        item({ id: 'i3', hidden: true, productCode: 'P23' }),
        item({ id: 'i4', hidden: true, name: 'Nón' }),
      ],
    });
    expect(facts.outfitApproved).toEqual(['Thẻ hiển thị: cột trái 1, cột phải 1.', 'Món ẩn (2): P23, Nón.']);
  });

  it('gives no automatic facts for the image approval and the URL step (the link check has its own block)', () => {
    const facts = buildStepFacts({ ...base, items: [item()] });
    expect(facts.imagesApproved).toEqual([]);
    expect(facts.urlVerified).toEqual([]);
  });

  it('summarises the pure poster checks as blocks and warnings', () => {
    const facts = buildStepFacts({ ...base, items: [item({ anchor: undefined, affiliateUrl: '' })] });
    expect(facts.lookbookChecked[0]).toContain('1 lỗi chặn xuất, 2 cảnh báo');
  });

  it('reports which content parts are present', () => {
    const facts = buildStepFacts({
      ...base,
      items: [],
      content: { caption: 'Hook', hashtags: ' ', tiktokUrl: 'https://tiktok.com/x' },
    });
    expect(facts.contentApproved).toEqual(['Caption có; hashtag thiếu; comment ghim thiếu.']);
    expect(facts.posted).toEqual(['Link TikTok có; ngày đăng thiếu.']);
  });

  it('shows the metrics due date or why there is none', () => {
    expect(buildStepFacts({ ...base, items: [], metricsDueOn: '2026-12-03' }).metricsReviewed).toEqual([
      'Hạn xem số liệu: 3/12/26.',
    ]);
    expect(buildStepFacts({ ...base, items: [] }).metricsReviewed[0]).toContain('Chưa có hạn');
  });
});

describe('countLinkCheckItems', () => {
  it('counts the three item statuses', () => {
    const linkCheck: LinkCheckResult = {
      checkedAt: '2026-11-30T03:00:00.000Z',
      page: { status: 'ok' },
      items: [
        { itemId: 'a', name: 'A', status: 'ok' },
        { itemId: 'b', name: 'B', status: 'ok' },
        { itemId: 'c', name: 'C', status: 'error' },
        { itemId: 'd', name: 'D', status: 'unverified' },
      ],
    };
    expect(countLinkCheckItems(linkCheck)).toEqual({ ok: 2, error: 1, unverified: 1 });
  });
});

describe('applyTikTokUrlChange', () => {
  const empty = toContentValues({});
  it('fills today when the first link appears and the date is empty', () => {
    expect(applyTikTokUrlChange(empty, 'h', '2026-11-30')).toMatchObject({ tiktokUrl: 'h', postedAt: '2026-11-30' });
  });
  it('keeps an existing date', () => {
    expect(applyTikTokUrlChange({ ...empty, postedAt: '2026-11-01' }, 'h', '2026-11-30').postedAt).toBe('2026-11-01');
  });
  it('does not touch the date while editing an existing link or when the link is cleared', () => {
    expect(applyTikTokUrlChange({ ...empty, tiktokUrl: 'h' }, 'hh', '2026-11-30').postedAt).toBe('');
    expect(applyTikTokUrlChange({ ...empty, tiktokUrl: 'h', postedAt: '2026-11-30' }, '', 'x').postedAt).toBe('2026-11-30');
  });
  it('ignores a blank link', () => {
    expect(applyTikTokUrlChange(empty, '  ', '2026-11-30').postedAt).toBe('');
  });
});
