import { describe, expect, it } from 'vitest';
import { addDaysToIsoDate, todayInTimeZone } from '../src/lib/calendar-date';

describe('calendar-date', () => {
  it('computes the calendar day in a time zone', () => {
    const now = new Date('2026-11-29T18:30:00Z');
    expect(todayInTimeZone('Asia/Ho_Chi_Minh', now)).toBe('2026-11-30');
    expect(todayInTimeZone('UTC', now)).toBe('2026-11-29');
  });

  it('adds and subtracts days across month and year borders', () => {
    expect(addDaysToIsoDate('2026-11-28', 3)).toBe('2026-12-01');
    expect(addDaysToIsoDate('2026-01-02', -3)).toBe('2025-12-30');
    expect(addDaysToIsoDate('2028-02-28', 1)).toBe('2028-02-29');
  });
});
