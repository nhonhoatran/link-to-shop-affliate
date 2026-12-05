import { describe, expect, it } from 'vitest';
import { noteMarksVirtualStock } from './virtual-stock-note';

const DEFAULT_KEYWORDS = ['số ảo'];

describe('noteMarksVirtualStock', () => {
  it.each(['Số ảo (shop đặt tồn kho rất lớn)', 'Có thể là số ảo', 'Tồn kho có thể là số ảo', 'SỐ  ẢO.'])('flags %j', (note) => {
    expect(noteMarksVirtualStock(note, DEFAULT_KEYWORDS)).toBe(true);
  });

  it.each(['Áo hết size', 'Sắp hết hàng', 'Số lượng ít', '', undefined, null])('does not flag %j', (note) => {
    expect(noteMarksVirtualStock(note, DEFAULT_KEYWORDS)).toBe(false);
  });

  it('matches whole words only even for a short keyword', () => {
    expect(noteMarksVirtualStock('bao cao giao hàng', ['ảo'])).toBe(false);
    expect(noteMarksVirtualStock('tồn ảo', ['ảo'])).toBe(true);
  });

  it('ignores blank keywords and an empty list', () => {
    expect(noteMarksVirtualStock('số ảo', [' ', ''])).toBe(false);
    expect(noteMarksVirtualStock('số ảo', [])).toBe(false);
  });
});
