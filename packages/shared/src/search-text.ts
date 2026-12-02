import { z } from 'zod';
import { parseOutfitNumber, type OutfitItem } from './outfit-schemas';
import { isPublicOutfitItem } from './public-outfit-dto';
import { foldVietnamese } from './slugify-vietnamese';

// Technical guards against heavy queries, not business values.
export const MAX_PUBLIC_SEARCH_LENGTH = 100;
export const MAX_SEARCH_TOKENS = 8;

/** Punctuation is kept on purpose: callers escape it, so `[edit]` still matches literally. */
export const normalizeSearchText = (input: string): string =>
  foldVietnamese(input).replace(/\s+/g, ' ').trim();

// Sentence punctuation and joiners separate words ("ao, quan", "ao-so-mi"); other symbols such as
// brackets, `+` or `&` stay in the token and are matched literally (`[edit]`, `c++`).
const WORD_SEPARATORS = /[\s,.;:!?…'"“”‘’()\-–—_/\\|·]+/;
const HAS_ALPHANUMERIC = /[a-z0-9]/;

/** Tokens without a letter or digit are dropped, so a query like `.*` or `!!!` yields no token. */
export const toSearchTokens = (query: string): string[] =>
  [
    ...new Set(
      normalizeSearchText(query)
        .split(WORD_SEPARATORS)
        .filter((token) => HAS_ALPHANUMERIC.test(token)),
    ),
  ].slice(0, MAX_SEARCH_TOKENS);

export type SearchableItem = Pick<OutfitItem, 'name' | 'subtitle' | 'anchor' | 'hidden'>;

export interface SearchableOutfit {
  title: string;
  seoDescription?: string;
  items: readonly SearchableItem[];
}

/**
 * Only fields visitors can see are indexed: operations data (product code, variant, notes) never enters
 * the index, and the outfit number is left out because numbers are handled by the jump-to-outfit path.
 */
export const buildOutfitSearchText = (outfit: SearchableOutfit): string =>
  normalizeSearchText(
    [
      outfit.title,
      outfit.seoDescription,
      ...outfit.items.filter(isPublicOutfitItem).flatMap((item) => [item.name, item.subtitle]),
    ]
      .filter(Boolean)
      .join(' '),
  );

export const buildCollectionSearchText = (collection: { name: string; slug: string }): string =>
  normalizeSearchText(`${collection.name} ${collection.slug}`);

export const publicSearchQuerySchema = z.string().trim().max(MAX_PUBLIC_SEARCH_LENGTH);

/** Accepts `15` and `#15`; anything else (including `015`) is a text query. */
export const parseOutfitNumberQuery = (query: string): number | null =>
  parseOutfitNumber(query.trim().replace(/^#/, ''));
