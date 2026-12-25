import type { StoredLedgerState } from '../storage/db';
import { createStarterTransactions, DEFAULT_ENVELOPES, DEFAULT_SCHEDULED_ITEMS } from './defaults';

// The built-in sample entries are known by their fixed ids. Everything else is the user's own.
const SAMPLE_IDS = new Set(createStarterTransactions('2000-01-01').map((t) => t.id));

/** The currency stays. No entries, scheduled bills, accounts or moves; buckets and limits stay. */
export function startFresh(state: StoredLedgerState): StoredLedgerState {
  const { accounts: _accounts, transfers: _transfers, ...rest } = state;
  return { ...rest, transactions: [], scheduledItems: [] };
}

/** The sample is in pesos, so this also goes back to pesos. */
export function loadSample(state: StoredLedgerState, todayIso: string): StoredLedgerState {
  return {
    ...startFresh(state),
    schemaVersion: 1,
    currency: 'PHP',
    envelopes: DEFAULT_ENVELOPES,
    transactions: createStarterTransactions(todayIso),
    scheduledItems: DEFAULT_SCHEDULED_ITEMS
  };
}

/** Own entries that exist now but not in `previous`, so going back to it would replace them. */
export function countAddedSince(current: StoredLedgerState, previous: StoredLedgerState): number {
  const before = new Set(previous.transactions.map((t) => t.id));
  return current.transactions.filter((t) => !before.has(t.id) && !SAMPLE_IDS.has(t.id)).length;
}
