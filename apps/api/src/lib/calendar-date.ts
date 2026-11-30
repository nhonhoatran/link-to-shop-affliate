const DAY_MS = 86_400_000;

/** Calendar day (YYYY-MM-DD) of `now` in an IANA time zone. */
export const todayInTimeZone = (timeZone: string, now: Date = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

/** Adds (or subtracts, when negative) whole days to a YYYY-MM-DD date. */
export const addDaysToIsoDate = (isoDate: string, days: number): string =>
  new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
