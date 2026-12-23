import type { CurrencyCode } from './types';

interface CurrencyMeta {
  symbol: string;
  decimals: number;
  locale: string;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyMeta> = {
  PHP: { symbol: '₱', decimals: 2, locale: 'en-PH' },
  USD: { symbol: '$', decimals: 2, locale: 'en-US' },
  EUR: { symbol: '€', decimals: 2, locale: 'de-DE' },
  JPY: { symbol: '¥', decimals: 0, locale: 'ja-JP' }
};

/**
 * Parses a human-entered monetary string (e.g. "1,250.50", "₱ 89.95", "450")
 * into exact signed integer minor units WITHOUT using floating-point multiplication.
 */
export function parseToMinorUnits(input: string, currency: CurrencyCode = 'PHP'): number {
  const { decimals } = CURRENCIES[currency];
  const cleaned = input.replace(/[₱$€¥,\s]/g, '').trim();
  if (!cleaned) {
    throw new Error('Amount cannot be empty');
  }

  const match = cleaned.match(/^([+-]?)(\d+)(?:\.(\d*))?$/);
  if (!match) {
    throw new Error(`Invalid monetary amount: "${input}"`);
  }

  const sign = match[1] === '-' ? -1 : 1;
  const wholePart = match[2];
  const fracRaw = match[3] ?? '';

  if (decimals === 0) {
    const roundedExtra = fracRaw.length > 0 && Number(fracRaw[0]) >= 5 ? 1 : 0;
    return sign * (Number.parseInt(wholePart, 10) + roundedExtra);
  }

  // Pad or round half-up purely on integer digits
  const padded = fracRaw.padEnd(decimals + 1, '0');
  const keptFrac = Number.parseInt(padded.slice(0, decimals), 10);
  const roundUp = Number.parseInt(padded[decimals], 10) >= 5 ? 1 : 0;
  const scale = 10 ** decimals;
  const totalMinor = Number.parseInt(wholePart, 10) * scale + keptFrac + roundUp;

  if (!Number.isSafeInteger(totalMinor)) {
    throw new Error(`Amount exceeds safe integer range: "${input}"`);
  }
  return sign * totalMinor;
}

/**
 * Minor units as plain text for an edit box: 1000000 PHP is "10000", 1050 is "10.50".
 * `parseToMinorUnits` reads it back as the same number.
 */
export function formatForInput(amountMinor: number, currency: CurrencyCode = 'PHP'): string {
  const { decimals } = CURRENCIES[currency];
  const abs = Math.abs(amountMinor);
  const scale = 10 ** decimals;
  const frac = abs % scale;
  const sign = amountMinor < 0 ? '-' : '';
  return `${sign}${Math.floor(abs / scale)}${frac ? `.${String(frac).padStart(decimals, '0')}` : ''}`;
}

/**
 * Formats integer minor units into a clean localized currency string.
 */
export function formatMinorUnits(
  amountMinor: number,
  currency: CurrencyCode = 'PHP',
  options: { showSign?: boolean } = {}
): string {
  if (!Number.isInteger(amountMinor)) {
    throw new Error(`Expected integer minor units, got ${amountMinor}`);
  }

  const { symbol, decimals } = CURRENCIES[currency];
  const isNegative = amountMinor < 0;
  const abs = Math.abs(amountMinor);
  const sign = isNegative ? '-' : options.showSign && amountMinor > 0 ? '+' : '';

  if (decimals === 0) {
    return `${sign}${symbol}${abs.toLocaleString('en-US')}`;
  }

  const scale = 10 ** decimals;
  const whole = Math.floor(abs / scale);
  const frac = String(abs % scale).padStart(decimals, '0');
  return `${sign}${symbol}${whole.toLocaleString('en-US')}.${frac}`;
}

/**
 * Exact integer addition with safe-integer guard.
 */
export function sumMinorUnits(values: readonly number[]): number {
  let total = 0;
  for (const v of values) {
    if (!Number.isInteger(v)) {
      throw new Error(`Non-integer minor unit encountered: ${v}`);
    }
    total += v;
    if (!Number.isSafeInteger(total)) {
      throw new Error('Minor unit sum exceeded safe integer bounds');
    }
  }
  return total;
}
