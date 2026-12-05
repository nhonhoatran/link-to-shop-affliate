import { describe, expect, it } from 'vitest';
import { DEFAULT_SHEET_SYNC_SETTINGS } from '@under30ss/shared';
import { isVirtualStock, stockLevel } from './virtual-stock';

const settings = DEFAULT_SHEET_SYNC_SETTINGS;

describe('isVirtualStock', () => {
  it('flags a stock at or above the threshold', () => {
    expect(isVirtualStock(19_987_542, undefined, settings)).toBe(true);
    expect(isVirtualStock(settings.virtualStockThreshold, undefined, settings)).toBe(true);
    expect(isVirtualStock(settings.virtualStockThreshold - 1, undefined, settings)).toBe(false);
  });

  it('flags a note holding a keyword, with or without accents', () => {
    expect(isVirtualStock(50, 'Số ảo', settings)).toBe(true);
    expect(isVirtualStock(50, 'có thể là so ao', settings)).toBe(true);
    expect(isVirtualStock(50, 'hàng thật', settings)).toBe(false);
  });

  it('follows the configured keywords', () => {
    const custom = { ...settings, virtualStockKeywords: ['tồn giả'] };
    expect(isVirtualStock(5, 'Tồn giả', custom)).toBe(true);
    expect(isVirtualStock(5, 'Số ảo', custom)).toBe(false);
  });
});

describe('stockLevel', () => {
  it('classifies real stock', () => {
    expect(stockLevel(0, false, settings)).toBe('out');
    expect(stockLevel(settings.lowStockThreshold, false, settings)).toBe('low');
    expect(stockLevel(settings.lowStockThreshold + 1, false, settings)).toBe('ok');
  });

  it('is unknown for virtual or missing stock', () => {
    expect(stockLevel(0, true, settings)).toBe('unknown');
    expect(stockLevel(undefined, false, settings)).toBe('unknown');
  });
});
