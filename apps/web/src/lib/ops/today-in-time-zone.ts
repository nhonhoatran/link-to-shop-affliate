/** Calendar day (YYYY-MM-DD) of `now` in an IANA time zone. */
export const todayInTimeZone = (timeZone: string, now: Date = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
