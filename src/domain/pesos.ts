import type { StoredLedgerState } from '../storage/db';
import { computeTransactionFingerprint } from './csvImport';

// v1.0 offered these, so old records and backups may still name them.
const OLD_CURRENCIES = ['PHP', 'USD', 'EUR', 'JPY'];

/** Whether version 1 records may name it. */
export const isKnownCurrency = (value: unknown): boolean => typeof value === 'string' && OLD_CURRENCIES.includes(value);

export interface PesoResult {
  /** The very same object when nothing named another currency. */
  state: StoredLedgerState;
  /** Entries typed in another currency. */
  relabelled: number;
  ledgerWasForeign: boolean;
}

/**
 * Old records in pesos, keeping the number the person saw. Nothing is converted by exchange rate.
 * v1.0 stored yen without centavos, so yen amounts are multiplied by 100. Converted entries are
 * marked PHP, so doing this again changes nothing. Limits and bills have no currency of their own.
 * v1.0 logged a bill by copying its stored amount, whatever the label said, so an entry that still
 * matches its bill is already in centavos.
 */
export function toPesos(state: StoredLedgerState): PesoResult {
  // Version 2 records were really converted, so their currency is right.
  if (state.schemaVersion === 2) return { state, relabelled: 0, ledgerWasForeign: false };
  let relabelled = 0;
  const isLoggedBill = (t: StoredLedgerState['transactions'][number]) =>
    !!state.scheduledItems?.some((s) => s.title === t.merchant && s.amountMinor === t.amountMinor && s.type === t.type);
  const transactions = state.transactions.map((t) => {
    const was = t.currency as string | undefined;
    if (!was || was === 'PHP') return t;
    const amountMinor = was === 'JPY' && !isLoggedBill(t) ? t.amountMinor * 100 : t.amountMinor;
    if (was === 'JPY' && !Number.isSafeInteger(amountMinor)) {
      throw new Error('A yen amount is too large to show in pesos.');
    }
    relabelled++;
    const pesos = { ...t, amountMinor, currency: 'PHP' as const };
    // The fingerprint holds the amount, and has to follow it for repeated imports to be noticed.
    return t.fingerprint ? { ...pesos, fingerprint: computeTransactionFingerprint(pesos) } : pesos;
  });
  const ledgerWasForeign = (state.currency as string) !== 'PHP';
  const unchanged = !relabelled && !ledgerWasForeign;
  return {
    state: unchanged ? state : { ...state, currency: 'PHP', transactions },
    relabelled,
    ledgerWasForeign
  };
}
