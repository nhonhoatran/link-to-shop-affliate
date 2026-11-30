import { describe, expect, it } from 'vitest';
import {
  normalizeProductCode,
  outfitInputSchema,
  outfitItemSchema,
  outfitUpdateSchema,
  parseOutfitNumber,
  type Outfit,
} from './outfit-schemas';
import { toPublicOutfitDto } from './public-outfit-dto';

const image = { key: 'public/item/a.webp', width: 400, height: 400 };
const item = (overrides: Record<string, unknown> = {}) => ({
  id: 'item-1',
  name: 'Blazer kem',
  image,
  side: 'left',
  order: 0,
  anchor: { x: 40, y: 30 },
  affiliateUrl: 'https://shop.example.com/blazer',
  ...overrides,
});
const outfit = (overrides: Record<string, unknown> = {}) => ({
  slug: 'outfit-15',
  title: 'Outfit 15',
  modelImage: { key: 'public/model/a.webp', width: 1086, height: 1931 },
  status: 'draft',
  featured: false,
  items: [item()],
  ...overrides,
});

describe('outfit number', () => {
  it('accepts 1..999999 and rejects zero, fractions and larger values', () => {
    expect(outfitInputSchema.safeParse(outfit({ number: 15 })).success).toBe(true);
    for (const number of [0, -1, 1.5, 1_000_000]) {
      expect(outfitInputSchema.safeParse(outfit({ number })).success).toBe(false);
    }
  });

  it('lets an update clear the number with null', () => {
    const parsed = outfitUpdateSchema.parse(outfit({ number: null }));
    expect(parsed.number).toBeNull();
    expect(outfitInputSchema.safeParse(outfit({ number: null })).success).toBe(false);
  });

  it('parses only the canonical path form', () => {
    expect(parseOutfitNumber('15')).toBe(15);
    expect(parseOutfitNumber('999999')).toBe(999_999);
    for (const raw of ['015', '0', '-1', '1e3', '15a', '1000000', '']) expect(parseOutfitNumber(raw)).toBeNull();
  });
});

describe('item operations fields', () => {
  it('accepts upper-case product codes only and normalises input', () => {
    expect(outfitItemSchema.safeParse(item({ productCode: 'P23' })).success).toBe(true);
    expect(outfitItemSchema.safeParse(item({ productCode: 'p23' })).success).toBe(false);
    expect(outfitItemSchema.safeParse(item({ productCode: 'P 23' })).success).toBe(false);
    expect(normalizeProductCode('  p23 ')).toBe('P23');
  });

  it('accepts whole VND prices only', () => {
    expect(outfitItemSchema.safeParse(item({ price: 289_000 })).success).toBe(true);
    for (const price of [0, 12.5, -5]) expect(outfitItemSchema.safeParse(item({ price })).success).toBe(false);
  });

  it('publishes with a hidden item that has no anchor, but not with a visible one', () => {
    const hiddenNoAnchor = item({ id: 'p23', anchor: undefined, hidden: true });
    expect(outfitInputSchema.safeParse(outfit({ status: 'published', items: [item(), hiddenNoAnchor] })).success).toBe(true);
    const visibleNoAnchor = item({ id: 'p24', anchor: undefined });
    expect(outfitInputSchema.safeParse(outfit({ status: 'published', items: [item(), visibleNoAnchor] })).success).toBe(false);
  });
});

describe('toPublicOutfitDto with operations data', () => {
  const stored = (): Outfit => ({
    ...outfitInputSchema.parse(
      outfit({
        status: 'published',
        items: [
          item({ productCode: 'P12', variant: 'Kem', price: 459_000, isFlashSale: true, promptHint: 'cream blazer' }),
          item({ id: 'item-2', side: 'right', hidden: true, productCode: 'P23' }),
        ],
      }),
    ),
    id: 'abc',
    createdAt: '2026-11-30T00:00:00.000Z',
    updatedAt: '2026-11-30T00:00:00.000Z',
  });

  it('keeps the price, drops hidden items and never exposes operations fields', () => {
    const dto = toPublicOutfitDto(stored(), (key) => `https://cdn.test/${key}`);
    expect(dto.items).toHaveLength(1);
    expect(dto.items[0]).toEqual({
      id: 'item-1',
      name: 'Blazer kem',
      image: { ...image, url: 'https://cdn.test/public/item/a.webp' },
      side: 'left',
      order: 0,
      anchor: { x: 40, y: 30 },
      affiliateUrl: 'https://shop.example.com/blazer',
      price: 459_000,
    });
    expect(JSON.stringify(dto)).not.toMatch(/P12|P23|Kem|cream blazer|isFlashSale|hidden/);
  });
});
