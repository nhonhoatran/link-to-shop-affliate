import { describe, expect, it } from 'vitest';
import { toProductInput, emptyProductValues } from '@/components/admin/products/product-form-state';
import { parsePriceText } from '@/hooks/admin/editor-item';
import { parseWholeVndText } from '@/lib/parse-whole-vnd-text';

describe('parseWholeVndText', () => {
  it.each([
    ['289.000', 289000],
    ['289,000', 289000],
    ['289 000', 289000],
    ['289000đ', 289000],
    ['289.000 ₫', 289000],
    ['1.290.000 VND', 1290000],
    ['289000vnd', 289000],
    [' 350000 ', 350000],
  ])('reads %j as %d', (raw, expected) => {
    expect(parseWholeVndText(raw)).toBe(expected);
  });

  it.each(['', '   ', 'abc', '12abc', '1e3', '-5', '12.5k', 'đ', '289.5', '28.90', '1.2345', '2,89.000'])('rejects %j', (raw) => {
    expect(parseWholeVndText(raw)).toBeNull();
  });

  it('is the one reader for the item editor and the product form', () => {
    expect(parsePriceText('289.000')).toBe(289000);
    expect(parsePriceText('abc')).toBe(-1);
    const body = toProductInput({ ...emptyProductValues, code: 'P1', name: 'A', price: '289.000', soldCount: '1.200', stock: 'abc', commissionValue: '7,5' });
    expect(body).toMatchObject({ price: 289000, soldCount: 1200, stock: 'abc', commissionValue: 7.5 });
  });
});
