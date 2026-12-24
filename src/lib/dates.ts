// Calendar-day helpers on ISO dates (YYYY-MM-DD). Pure.

/** The same day `n` years later; 29 February becomes 28 February in a common year. */
export function addYears(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y + n, m, 0)).getUTCDate();
  return new Date(Date.UTC(y + n, m - 1, Math.min(d, last))).toISOString().slice(0, 10);
}

/** The next yearly renewal after today, keeping the contract's anniversary even when the outcome is recorded late. */
export function nextRenewal(renewal: string | null, today: string): string {
  const base = renewal ?? today;
  let n = 1;
  while (addYears(base, n) <= today) n++;
  return addYears(base, n);
}
