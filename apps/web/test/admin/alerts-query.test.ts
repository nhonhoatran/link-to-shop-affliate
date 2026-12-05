import { describe, expect, it } from 'vitest';
import { buildAlertsHref, parseAlertsPageQuery, parseRunDetailQuery } from '@/components/admin/alerts/alerts-query';

describe('alerts page query', () => {
  it('defaults to open alerts and drops unknown values', () => {
    expect(parseAlertsPageQuery({ view: 'x', group: 'nope', state: 'closed', page: '-2', date: '05/12', sort: 'name', kind: 'x' })).toEqual({
      view: 'alerts',
      group: undefined,
      severity: undefined,
      state: 'open',
      q: '',
      page: 1,
      date: undefined,
      sort: 'soldDelta',
      kind: undefined,
    });
  });

  it('keeps only the params of the target view and resets the page on change', () => {
    const query = parseAlertsPageQuery({ group: 'stock', severity: 'critical', state: 'resolved', q: 'ao', page: '3', kind: 'sync' });
    expect(buildAlertsHref(query, { page: 3 })).toBe('/admin/alerts?group=stock&severity=critical&state=resolved&q=ao&page=3');
    expect(buildAlertsHref(query, { group: undefined })).toBe('/admin/alerts?severity=critical&state=resolved&q=ao');
    expect(buildAlertsHref(query, { view: 'runs' })).toBe('/admin/alerts?view=runs&kind=sync');
    expect(buildAlertsHref(query, { view: 'daily', date: '2026-12-04' })).toBe('/admin/alerts?view=daily&date=2026-12-04');
  });

  it('parses the run detail filters one by one', () => {
    expect(parseRunDetailQuery({ tab: 'outfit', severity: 'bad' })).toEqual({ tab: 'outfit', severity: undefined });
  });
});
