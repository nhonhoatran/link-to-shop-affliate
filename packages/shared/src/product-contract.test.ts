import { describe, expect, it } from 'vitest';
import { catalogueItemFields, normalizeAffiliateUrlKey, productInputSchema } from './product-contract';

const product = (overrides: Record<string, unknown> = {}) => ({
  code: 'P23',
  name: 'Thắt lưng VIMACE',
  affiliateUrl: 'https://s.shopee.vn/abc',
  ...overrides,
});

describe('productInputSchema', () => {
  it('accepts a minimal product and the optional sheet columns', () => {
    expect(productInputSchema.safeParse(product()).success).toBe(true);
    const full = product({
      imageUrl: 'https://down-vn.img.susercontent.com/file/x',
      price: 199_000,
      isFlashSale: true,
      soldCount: 1200,
      stock: 35,
      variants: 'Đen / khoá bạc, xám, vàng',
      commissionValue: 10,
      commissionUnit: 'percent',
      note: 'Tồn kho bất thường',
    });
    expect(productInputSchema.safeParse(full).success).toBe(true);
  });

  it('rejects a percentage commission above 100 and unknown keys', () => {
    expect(productInputSchema.safeParse(product({ commissionValue: 150, commissionUnit: 'percent' })).success).toBe(false);
    expect(productInputSchema.safeParse(product({ commissionValue: 150, commissionUnit: 'vnd' })).success).toBe(true);
    expect(productInputSchema.safeParse(product({ id: 'x' })).success).toBe(false);
  });

  it('rejects lower-case codes and insecure links', () => {
    expect(productInputSchema.safeParse(product({ code: 'p23' })).success).toBe(false);
    expect(productInputSchema.safeParse(product({ affiliateUrl: 'http://s.shopee.vn/abc' })).success).toBe(false);
    expect(productInputSchema.safeParse(product({ imageUrl: 'javascript:alert(1)' })).success).toBe(false);
  });
});

describe('catalogueItemFields', () => {
  it('mirrors price and flash sale, and only hands over a non-empty link', () => {
    expect(catalogueItemFields(product({ price: 199_000, isFlashSale: true }))).toEqual({
      price: 199_000,
      isFlashSale: true,
      affiliateUrl: 'https://s.shopee.vn/abc',
    });
    expect(catalogueItemFields(product({ affiliateUrl: '' }))).toEqual({ price: undefined, isFlashSale: false, affiliateUrl: undefined });
  });
});

describe('normalizeAffiliateUrlKey', () => {
  it('ignores host case, fragment and trailing slash but keeps path and query', () => {
    const key = normalizeAffiliateUrlKey('https://S.Shopee.vn/AbC/?aff=1#top');
    expect(key).toBe('s.shopee.vn/AbC?aff=1');
    expect(normalizeAffiliateUrlKey('https://s.shopee.vn/AbC?aff=1')).toBe(key);
    expect(normalizeAffiliateUrlKey('https://s.shopee.vn/abc?aff=1')).not.toBe(key);
    expect(normalizeAffiliateUrlKey('  ')).toBe('');
  });
});
