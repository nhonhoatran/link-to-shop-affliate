import { describe, expect, it } from 'vitest';
import { hasContentToReplace, toAiContentDraft } from '@/lib/ops/apply-ai-content';

const output = {
  caption: 'Đi làm gọn gàng',
  hashtags: '#ootd #congso',
  pinnedComment: 'Xem từng món tại {{link}} nha',
  reviewReasons: ['Chưa rõ chất liệu áo'],
};

describe('toAiContentDraft', () => {
  it('swaps {{link}} for the public short link of the outfit', () => {
    expect(toAiContentDraft(output, { siteUrl: 'https://shop.example/', number: 12 })).toEqual({
      draft: { caption: 'Đi làm gọn gàng', hashtags: '#ootd #congso', pinnedComment: 'Xem từng món tại https://shop.example/12 nha' },
      reviewReasons: ['Chưa rõ chất liệu áo'],
      missingLink: false,
      overLimit: [],
    });
  });

  it('replaces the token in every field, skips empty answers and reports fields over the save limit', () => {
    const result = toAiContentDraft(
      { ...output, caption: 'Link ở {{link}}', hashtags: '  ', pinnedComment: `${'x'.repeat(490)}{{link}}` },
      { siteUrl: 'https://shop.example', number: 7 },
    );
    expect(result?.draft.caption).toBe('Link ở https://shop.example/7');
    expect(result?.draft).not.toHaveProperty('hashtags');
    expect(result?.overLimit).toEqual([{ field: 'pinnedComment', max: 500 }]);
  });

  it('drops the token and reports the missing link when the outfit has no number', () => {
    const result = toAiContentDraft(output, { siteUrl: 'https://shop.example', number: undefined });
    expect(result?.draft.pinnedComment).toBe('Xem từng món tại nha');
    expect(result?.missingLink).toBe(true);
  });

  it('rejects a result that is not a content draft', () => {
    expect(toAiContentDraft({ ok: true, echo: 'ping' }, { siteUrl: 'https://shop.example', number: 1 })).toBeNull();
    expect(toAiContentDraft(null, { siteUrl: 'https://shop.example', number: 1 })).toBeNull();
  });
});

describe('hasContentToReplace', () => {
  it('ignores blank fields and looks only at the three drafted fields', () => {
    expect(hasContentToReplace({ caption: '  ', hashtags: '', pinnedComment: '\n' })).toBe(false);
    expect(hasContentToReplace({ caption: '', hashtags: '#a', pinnedComment: '' })).toBe(true);
  });
});
