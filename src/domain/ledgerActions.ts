import type { StoredLedgerState } from '../storage/db';
import { createStarterTransactions, DEFAULT_ENVELOPES, DEFAULT_SCHEDULED_ITEMS } from './defaults';
import { CURRENCIES } from './money';
import type { CurrencyCode } from './types';

// The built-in sample entries are known by their fixed ids. Everything else is the user's own.
const SAMPLE_IDS = new Set(createStarterTransactions('2000-01-01').map((t) => t.id));

/** No entries and no scheduled bills; buckets, limits and currency stay. */
export function startFresh(state: StoredLedgerState): StoredLedgerState {
  return { ...state, transactions: [], scheduledItems: [] };
}

/** The same visible numbers in another currency; going to yen rounds centavos half up. */
function relabel(state: StoredLedgerState, currency: CurrencyCode): StoredLedgerState {
  const shift = CURRENCIES[currency].decimals - CURRENCIES[state.currency].decimals;
  const convert = (minor: number) => (shift >= 0 ? minor * 10 ** shift : Math.round(minor / 10 ** -shift));
  return {
    ...state,
    currency,
    envelopes: state.envelopes.map((e) => ({ ...e, monthlyLimitMinor: convert(e.monthlyLimitMinor) })),
    transactions: state.transactions.map((t) => ({ ...t, amountMinor: convert(t.amountMinor), currency })),
    scheduledItems: state.scheduledItems?.map((s) => ({ ...s, amountMinor: convert(s.amountMinor) }))
  };
}

export function hasRealEntries(state: Pick<StoredLedgerState, 'transactions'>): boolean {
  return state.transactions.some((t) => !SAMPLE_IDS.has(t.id));
}

/** Amounts are never converted between currencies, so this is refused once there are real entries. */
export function changeCurrency(state: StoredLedgerState, next: CurrencyCode): StoredLedgerState {
  if (next === state.currency) return state;
  if (hasRealEntries(state)) throw new Error('The currency is locked because there are real entries.');
  return relabel(state, next);
}

export function loadSample(state: StoredLedgerState, todayIso: string): StoredLedgerState {
  // The samples are written in pesos.
  const samples: StoredLedgerState = {
    ...state,
    currency: 'PHP',
    envelopes: DEFAULT_ENVELOPES,
    transactions: createStarterTransactions(todayIso),
    scheduledItems: DEFAULT_SCHEDULED_ITEMS
  };
  return relabel(samples, state.currency);
}

/** Own entries that exist now but not in `previous`, so going back to it would replace them. */
export function countAddedSince(current: StoredLedgerState, previous: StoredLedgerState): number {
  const before = new Set(previous.transactions.map((t) => t.id));
  return current.transactions.filter((t) => !before.has(t.id) && !SAMPLE_IDS.has(t.id)).length;
}
