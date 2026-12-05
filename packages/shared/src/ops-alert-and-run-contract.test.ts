import { describe, expect, it } from 'vitest';
import { alertListQuerySchema, alertSeverityRank, buildAlertSearchText } from './ops-alert-contract';
import { syncRunListQuerySchema } from './sheet-sync-run-contract';

describe('alert contract helpers', () => {
  it('ranks critical first', () => {
    expect(['info', 'critical', 'warning'].map((s) => alertSeverityRank(s as 'info'))).toEqual([2, 0, 1]);
  });

  it('builds accent-folded search text from key, label and message', () => {
    expect(buildAlertSearchText({ subject: { key: 'P01', label: 'Áo Blazer' }, message: 'Hết hàng' })).toBe('p01 ao blazer het hang');
  });

  it('defaults the alert list to open alerts, first page', () => {
    expect(alertListQuerySchema.parse({})).toMatchObject({ state: 'open', page: 1 });
  });
});

describe('syncRunListQuerySchema', () => {
  it('coerces page and rejects an unknown kind', () => {
    expect(syncRunListQuerySchema.parse({ kind: 'daily', page: '2' })).toMatchObject({ kind: 'daily', page: 2 });
    expect(syncRunListQuerySchema.safeParse({ kind: 'other' }).success).toBe(false);
    expect(syncRunListQuerySchema.parse({}).page).toBe(1);
  });
});
