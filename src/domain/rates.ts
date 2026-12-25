import { ratePair, readRate, type Rate } from './convert';
import type { CurrencyCode } from './types';

const SERVICE = 'https://api.frankfurter.dev/v2/rates';
const LIMIT_MS = 8000;

export interface TodaysRate extends Rate {
  /** The day of the rate, YYYY-MM-DD. */
  date: string;
}

/**
 * Asks for the newest rate. Only the two currency codes are sent. Throws when there is no usable answer
 * within a few seconds, and the person types the rate instead.
 */
export async function fetchRate(a: CurrencyCode, b: CurrencyCode, stop?: AbortSignal): Promise<TodaysRate> {
  const { base, quote } = ratePair(a, b);
  const giveUp = new AbortController();
  const abort = () => giveUp.abort();
  const timer = setTimeout(abort, LIMIT_MS);
  if (stop?.aborted) abort();
  stop?.addEventListener('abort', abort);
  try {
    const res = await fetch(`${SERVICE}?base=${base}&quotes=${quote}`, {
      signal: giveUp.signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer'
    });
    if (!res.ok) throw new Error('The rate service did not answer.');
    const rows: unknown = await res.json();
    const row = Array.isArray(rows) ? rows.find((r) => r?.base === base && r?.quote === quote) : undefined;
    const value = typeof row?.rate === 'number' ? readRate(String(row.rate)) : null;
    if (!value || typeof row.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)) {
      throw new Error('The rate service gave no usable rate.');
    }
    return { base, quote, value, date: row.date };
  } finally {
    clearTimeout(timer);
    stop?.removeEventListener('abort', abort);
  }
}
