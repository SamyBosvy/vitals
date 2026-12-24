// The Accounts list as it was left, so coming back from an account restores filters, search and sorting.
// Kept in memory only: a reload, or arriving from another page, starts fresh.
import type { Dir, Filters, SortKey } from "./accountFilter";

export type AccountsSearch = { band?: string; owner?: string; stage?: string; risk?: "90"; renew?: "90"; reason?: string };
export type AccountsView = { mode: string; search: AccountsSearch; fl: Filters; q: string; sort: SortKey; dir: Dir; shown: number };

/** `fromAccount` is true only while an account page is open (it is read as the list replaces it). */
export const accountsMemory: { last: AccountsView | null; fromAccount: boolean } = { last: null, fromAccount: false };
