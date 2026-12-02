import { describe, expect, it } from 'vitest';
import { MAX_PUBLIC_SEARCH_LENGTH } from '@under30ss/shared';
import { parseSearchQueryParam } from '@/components/public/parse-search-query-param';

describe('parseSearchQueryParam', () => {
  it('trims one keyword and ignores repeated or missing values', () => {
    expect(parseSearchQueryParam('  mùa hè  ')).toBe('mùa hè');
    expect(parseSearchQueryParam(['summer', 'winter'])).toBe('');
    expect(parseSearchQueryParam(undefined)).toBe('');
  });

  it('bounds manually entered URLs to the API limit', () => {
    expect(parseSearchQueryParam('x'.repeat(MAX_PUBLIC_SEARCH_LENGTH + 1))).toHaveLength(MAX_PUBLIC_SEARCH_LENGTH);
  });
});
