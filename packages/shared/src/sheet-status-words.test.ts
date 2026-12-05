import { describe, expect, it } from 'vitest';
import { isPublishStatus, normalizeStatusWord } from './sheet-status-words';

describe('sheet status words', () => {
  it('folds case, diacritics and whitespace', () => {
    expect(normalizeStatusWord('  ĐÃ   ĐĂNG ')).toBe('da dang');
    expect(isPublishStatus('  ĐÃ ĐĂNG ', ['Đã đăng'])).toBe(true);
  });

  it('matches the whole value only', () => {
    expect(isPublishStatus('Chưa làm HTML, chưa đăng', ['Đã đăng'])).toBe(false);
    expect(isPublishStatus('Đã làm HTML, chưa đăng', ['Đã đăng'])).toBe(false);
    expect(isPublishStatus('Chưa đăng', ['Đã đăng'])).toBe(false);
  });

  it('accepts any configured word and never matches a blank value', () => {
    expect(isPublishStatus('Live', ['Đã đăng', 'live'])).toBe(true);
    expect(isPublishStatus('   ', ['Đã đăng', ' '])).toBe(false);
    expect(isPublishStatus('Đã đăng', [])).toBe(false);
  });
});
