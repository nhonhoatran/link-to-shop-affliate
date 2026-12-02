import { describe, expect, it } from 'vitest';
import { publicCollectionListQuerySchema } from './collection-contract';
import { publicOutfitCardsQuerySchema, publicOutfitListQuerySchema } from './public-outfit-list-contract';
import {
  buildCollectionSearchText,
  buildOutfitSearchText,
  MAX_PUBLIC_SEARCH_LENGTH,
  MAX_SEARCH_TOKENS,
  normalizeSearchText,
  parseOutfitNumberQuery,
  publicSearchQuerySchema,
  toSearchTokens,
  type SearchableItem,
} from './search-text';

const anchor = { x: 10, y: 20 };

describe('normalizeSearchText', () => {
  it.each([
    ['Áo Sơ Mi', 'ao so mi'],
    ['Đầm ĐEN', 'dam den'],
    ['  Quần \t short\n jean  ', 'quan short jean'],
    ['Summer [edit]', 'summer [edit]'],
    ['.*', '.*'],
    ['', ''],
  ])('%j -> %j', (input, expected) => {
    expect(normalizeSearchText(input)).toBe(expected);
  });

  it('gives the same result for NFD and NFC input', () => {
    const nfc = 'Áo sơ mi trắng'.normalize('NFC');
    const nfd = nfc.normalize('NFD');
    expect(nfd).not.toBe(nfc);
    expect(normalizeSearchText(nfd)).toBe(normalizeSearchText(nfc));
  });
});

describe('toSearchTokens', () => {
  it('splits, folds and removes duplicates', () => {
    expect(toSearchTokens('Áo  ao SƠ mi')).toEqual(['ao', 'so', 'mi']);
  });

  it(`keeps at most ${MAX_SEARCH_TOKENS} tokens`, () => {
    const tokens = toSearchTokens('a b c d e f g h i j');
    expect(tokens).toHaveLength(MAX_SEARCH_TOKENS);
    expect(tokens[0]).toBe('a');
  });

  it('returns no token for blank input', () => {
    expect(toSearchTokens('   \t ')).toEqual([]);
  });

  it.each([
    ['Áo, quần', ['ao', 'quan']],
    ['sơ mi.', ['so', 'mi']],
    ['áo-sơ-mi', ['ao', 'so', 'mi']],
    ['“đầm” (đen)/trắng', ['dam', 'den', 'trang']],
  ])('splits %j on sentence punctuation and joiners', (input, expected) => {
    expect(toSearchTokens(input)).toEqual(expected);
  });

  it('keeps other symbols literally', () => {
    expect(toSearchTokens('Summer [edit] c++ h&m')).toEqual(['summer', '[edit]', 'c++', 'h&m']);
  });

  it.each(['.*', '!!!', '[]', ' - , . '])('drops tokens without a letter or digit: %j', (input) => {
    expect(toSearchTokens(input)).toEqual([]);
  });
});

describe('buildOutfitSearchText', () => {
  const items: (SearchableItem & { productCode?: string; variant?: string })[] = [
    { name: 'Áo sơ mi', subtitle: 'Trắng', anchor, productCode: 'P23', variant: 'Size M' },
    { name: 'Quần ẩn', anchor, hidden: true },
    { name: 'Giày chưa ghim' },
  ];

  it('indexes the title, SEO description and visible items only', () => {
    const text = buildOutfitSearchText({ title: 'Đi Làm', seoDescription: 'Thanh lịch', items });
    expect(text).toBe('di lam thanh lich ao so mi trang');
  });

  it('never includes operations data', () => {
    const text = buildOutfitSearchText({ title: 'Look', items });
    expect(text).not.toMatch(/p23/i);
    expect(text).not.toContain('size');
  });

  it('skips missing optional fields', () => {
    expect(buildOutfitSearchText({ title: 'Look', items: [{ name: 'Áo', anchor }] })).toBe('look ao');
  });
});

describe('buildCollectionSearchText', () => {
  it('indexes the name and the slug', () => {
    expect(buildCollectionSearchText({ name: 'Đồ Hè', slug: 'summer-2026' })).toBe('do he summer-2026');
  });
});

describe('parseOutfitNumberQuery', () => {
  it.each([
    ['#15', 15],
    [' 15 ', 15],
    ['15', 15],
    ['015', null],
    ['15a', null],
    ['#', null],
    ['', null],
  ])('%j -> %j', (input, expected) => {
    expect(parseOutfitNumberQuery(input)).toBe(expected);
  });
});

describe('search query schemas', () => {
  it('trims and caps the query length', () => {
    expect(publicSearchQuerySchema.parse('  ao  ')).toBe('ao');
    expect(publicSearchQuerySchema.safeParse('x'.repeat(MAX_PUBLIC_SEARCH_LENGTH + 1)).success).toBe(false);
  });

  it('accepts q on outfit cards and collections only', () => {
    expect(publicOutfitCardsQuerySchema.parse({ q: ' ao ' })).toEqual({ q: 'ao', page: 1 });
    expect(publicCollectionListQuerySchema.parse({ q: ' he ' })).toEqual({ q: 'he', page: 1 });
    expect(publicOutfitListQuerySchema.parse({ q: 'ao' })).toEqual({ page: 1 });
  });
});
