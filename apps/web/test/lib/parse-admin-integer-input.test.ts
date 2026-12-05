import { describe, expect, it } from 'vitest';
import { parseAdminIntegerInput } from '@/lib/parse-admin-integer-input';

describe('parseAdminIntegerInput', () => {
  it.each([
    ['2.000.000', 2_000_000],
    ['1.500', 1500],
    [' 30 ', 30],
    ['30', 30],
    ['0', 0],
    ['2 000 000', 2_000_000],
    ['-5', -5],
    ['-1.500', -1500],
  ])('reads %j as %d', (text, expected) => {
    expect(parseAdminIntegerInput(text)).toBe(expected);
  });

  it.each(['', '   '])('treats %j as blank', (text) => {
    expect(parseAdminIntegerInput(text)).toBeNull();
  });

  it.each(['abc', '1,5', '1,500', '1.5', '28.90', '1.2345', '12abc', '1e3', '-', '.500', '99999999999999999999'])(
    'rejects %j',
    (text) => {
      expect(parseAdminIntegerInput(text)).toBe('invalid');
    },
  );
});
