import { describe, expect, it } from 'vitest';
import { fitPosterLine, wrapPosterText } from '@/lib/poster/wrap-poster-text';

const measure = (text: string) => text.length * 10;

describe('wrapPosterText', () => {
  it('wraps words onto lines that fit', () => {
    expect(wrapPosterText('AO THUN IN CHU', 90, 3, measure)).toEqual(['AO THUN', 'IN CHU']);
  });

  it('cuts the last line with an ellipsis when there is more text than lines', () => {
    const lines = wrapPosterText('AAAA BBBB CCCC DDDD EEEE', 90, 2, measure);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe('AAAA BBBB');
    expect(lines[1]!.endsWith('…')).toBe(true);
    expect(measure(lines[1]!)).toBeLessThanOrEqual(90);
  });

  it('breaks a word that is wider than the line', () => {
    expect(wrapPosterText('ABCDEFGHIJKL', 50, 3, measure)).toEqual(['ABCDE', 'FGHIJ', 'KL']);
  });

  it('returns no lines for blank text', () => {
    expect(wrapPosterText('   ', 90, 3, measure)).toEqual([]);
  });
});

describe('fitPosterLine', () => {
  it('keeps a short line and shortens a long one', () => {
    expect(fitPosterLine('abc', 100, measure)).toBe('abc');
    const fitted = fitPosterLine('abcdefghijklmnop', 80, measure);
    expect(fitted.endsWith('…')).toBe(true);
    expect(measure(fitted)).toBeLessThanOrEqual(80);
  });
});
