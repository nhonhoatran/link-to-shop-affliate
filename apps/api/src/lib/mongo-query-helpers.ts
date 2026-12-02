import { toSearchTokens } from '@under30ss/shared';

export const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const isDuplicateKey = (error: unknown): boolean => (error as { code?: number }).code === 11000;

type SearchTextCondition = { searchText: RegExp } | { searchText: { $in: never[] } };

/**
 * Every token must start a word of the stored `searchText` (AND, any order), so `ao` matches `ao so mi`
 * but not `bao`. A blank query means "no filter" (null); a query with no searchable word (`.*`, `!!!`)
 * matches nothing rather than everything.
 */
export const searchTextFilter = (query?: string): { $and: SearchTextCondition[] } | null => {
  if (!query?.trim()) return null;
  const tokens = toSearchTokens(query);
  if (tokens.length === 0) return { $and: [{ searchText: { $in: [] } }] };
  return { $and: tokens.map((token) => ({ searchText: new RegExp(`(?:^|[^a-z0-9])${escapeRegex(token)}`) })) };
};
