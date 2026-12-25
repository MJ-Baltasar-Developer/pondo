import type { StoredLedgerState } from '../storage/db';
import { MAX_ACCOUNT_MINOR } from './accounts';
import { CURRENCIES, isCurrency } from './money';
import type { CurrencyCode, Original } from './types';

/** 1 `base` is worth `value` of `quote`. The value stays text, so that no digit is lost. */
export interface Rate {
  base: CurrencyCode;
  quote: CurrencyCode;
  value: string;
}

// From the largest unit to the smallest. Asked this way around, a rate has more digits: 1 USD is 64.157 PHP.
const BY_SIZE: CurrencyCode[] = ['GBP', 'EUR', 'USD', 'SGD', 'CAD', 'AUD', 'AED', 'SAR', 'HKD', 'PHP', 'JPY', 'KRW'];

/** Which way around the rate between two currencies is asked and shown. */
export function ratePair(a: CurrencyCode, b: CurrencyCode): Pick<Rate, 'base' | 'quote'> {
  return BY_SIZE.indexOf(a) < BY_SIZE.indexOf(b) ? { base: a, quote: b } : { base: b, quote: a };
}

/** A typed rate, or `null` when it cannot be used. A comma is refused, because it can mean two things. */
export function readRate(text: string): string | null {
  const value = text.trim();
  return /^\d{1,9}(\.\d{1,10})?$/.test(value) && /[1-9]/.test(value) ? value : null;
}

const pow10 = (n: number) => 10n ** BigInt(n);

/** Rounded once, half away from zero. Whole-number arithmetic only. */
export function convertMinor(amountMinor: number, from: CurrencyCode, to: CurrencyCode, rate: Rate): number {
  if (from === to) return amountMinor;
  const forward = rate.base === from && rate.quote === to;
  if (!forward && !(rate.base === to && rate.quote === from)) throw new Error('This rate is for other currencies.');
  if (readRate(rate.value) === null) throw new Error('This rate cannot be used.');

  const [whole, fraction = ''] = rate.value.split('.');
  const digits = BigInt(whole + fraction);
  const scale = pow10(fraction.length);
  const top = (forward ? digits : scale) * pow10(CURRENCIES[to].decimals);
  const bottom = (forward ? scale : digits) * pow10(CURRENCIES[from].decimals);
  const amount = BigInt(Math.abs(amountMinor)) * top;
  const result = Number((amount * 2n + bottom) / (bottom * 2n));
  if (!Number.isSafeInteger(result)) throw new Error('An amount would be too large in that currency.');
  return amountMinor < 0 ? -result : result;
}

const isOriginal = (value: unknown): value is Original => {
  const o = value as Original | undefined;
  return !!o && isCurrency(o.currency) && Number.isSafeInteger(o.amountMinor) && Number.isSafeInteger(o.shownAs);
};

/**
 * All records in another currency, by one rate. An amount goes back exactly to what was typed when its
 * own currency returns. `shownAs` tells whether it was edited since: then the edited amount counts.
 */
export function convertRecords(state: StoredLedgerState, to: CurrencyCode, rate: Rate): StoredLedgerState {
  const from = state.currency;
  if (from === to) return state;

  function convert(amountMinor: number, found: unknown): { amountMinor: number; original?: Original } {
    const original = isOriginal(found) && found.shownAs === amountMinor ? found : { amountMinor, currency: from, shownAs: 0 };
    if (original.currency === to) return { amountMinor: original.amountMinor };
    const converted = convertMinor(amountMinor, from, to, rate);
    return { amountMinor: converted, original: { ...original, shownAs: converted } };
  }

  const convertItem = <T extends { amountMinor: number; original?: Original }>(item: T): T => {
    const { original, ...rest } = item;
    return { ...rest, ...convert(item.amountMinor, original) } as T;
  };

  const accounts = state.accounts?.map(convertItem);
  if (accounts?.some((a) => a.amountMinor > MAX_ACCOUNT_MINOR)) {
    throw new Error('An amount would be too large in that currency.');
  }
  return {
    ...state,
    schemaVersion: to === 'PHP' ? 1 : 2,
    currency: to,
    transactions: state.transactions.map((t) => ({ ...convertItem(t), currency: to })),
    envelopes: state.envelopes.map(({ original, ...envelope }) => {
      const limit = convert(envelope.monthlyLimitMinor, original);
      return { ...envelope, monthlyLimitMinor: limit.amountMinor, ...(limit.original && { original: limit.original }) };
    }),
    ...(state.scheduledItems && { scheduledItems: state.scheduledItems.map(convertItem) }),
    ...(accounts && { accounts }),
    ...(state.transfers && { transfers: state.transfers.map(convertItem) })
  };
}
