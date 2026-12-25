import type { CurrencyCode } from './types';

interface CurrencyMeta {
  name: string;
  symbol: string;
  decimals: number;
}

/** In the order of the list people choose from. */
export const CURRENCIES: Record<CurrencyCode, CurrencyMeta> = {
  PHP: { name: 'Philippine peso', symbol: '₱', decimals: 2 },
  USD: { name: 'US dollar', symbol: '$', decimals: 2 },
  EUR: { name: 'Euro', symbol: '€', decimals: 2 },
  JPY: { name: 'Japanese yen', symbol: '¥', decimals: 0 },
  GBP: { name: 'British pound', symbol: '£', decimals: 2 },
  SGD: { name: 'Singapore dollar', symbol: 'S$', decimals: 2 },
  HKD: { name: 'Hong Kong dollar', symbol: 'HK$', decimals: 2 },
  AUD: { name: 'Australian dollar', symbol: 'A$', decimals: 2 },
  CAD: { name: 'Canadian dollar', symbol: 'C$', decimals: 2 },
  AED: { name: 'UAE dirham', symbol: 'AED\u00a0', decimals: 2 },
  SAR: { name: 'Saudi riyal', symbol: 'SAR\u00a0', decimals: 2 },
  KRW: { name: 'South Korean won', symbol: '₩', decimals: 0 }
};

export const CURRENCY_CODES = Object.keys(CURRENCIES) as CurrencyCode[];

export const isCurrency = (value: unknown): value is CurrencyCode =>
  typeof value === 'string' && Object.hasOwn(CURRENCIES, value);

// What marks an amount as something other than pesos.
export const OTHER_CURRENCY_SIGN = /[$€¥£₩₫฿₹]/;
export const OTHER_CURRENCIES = [
  'usd', 'eur', 'jpy', 'sgd', 'gbp', 'aud', 'hkd', 'cad', 'chf', 'nzd', 'cny', 'rmb', 'twd', 'krw',
  'thb', 'myr', 'idr', 'vnd', 'inr', 'aed', 'sar', 'qar', 'kwd', 'dollar', 'dollars', 'euro', 'euros', 'yen'
];

/** The amount without the currency's own sign, before or after it: "S$ 5" and "5$" are both 5 when Pondo is set to Singapore dollars. */
function withoutSign(input: string, currency: CurrencyCode): string {
  const symbol = CURRENCIES[currency].symbol.trim();
  let text = input.replace(/\s/g, '');
  const sign = /^[+-]/.exec(text)?.[0] ?? '';
  text = text.slice(sign.length);
  const signs = [symbol, currency, ...(currency === 'USD' ? ['US$'] : []), ...(symbol.endsWith('$') ? ['$'] : [])];
  const upper = text.toUpperCase();
  const before = signs.find((own) => upper.startsWith(own));
  const after = before ? undefined : signs.find((own) => upper.endsWith(own));
  if (before) text = text.slice(before.length);
  if (after) text = text.slice(0, -after.length);
  return sign + text;
}

/**
 * Parses a human-entered monetary string (e.g. "1,250.50", "₱ 89.95", "450")
 * into exact signed integer minor units WITHOUT using floating-point multiplication.
 */
export function parseToMinorUnits(input: string, currency: CurrencyCode): number {
  const { decimals, name } = CURRENCIES[currency];
  const cleaned = withoutSign(input, currency);
  if (OTHER_CURRENCY_SIGN.test(cleaned) || cleaned.includes('₱')) {
    throw new Error(`Pondo is set to ${currency === 'PHP' ? 'pesos' : name}. Type the amount without another currency's sign: "${input}"`);
  }
  if (!cleaned) {
    throw new Error('Amount cannot be empty');
  }

  // Commas only between groups of three, so that "12,50" is not read as 1,250.
  const match = cleaned.match(/^([+-]?)(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d*))?$/);
  if (!match) {
    throw new Error(
      `We can't read "${input}" as an amount. ${decimals ? 'Use a period for centavos or cents, like 12.50.' : 'Use a whole number, like 1250.'}`
    );
  }

  const sign = match[1] === '-' ? -1 : 1;
  const wholePart = match[2].replace(/,/g, '');
  const fracRaw = match[3] ?? '';
  // Also refuses 10.000, which many people write for ten thousand.
  if (!decimals && !/^0{0,2}$/.test(fracRaw)) {
    throw new Error(`${name} has no cents. Use a whole number, like 1250.`);
  }

  // Pad or round half-up purely on integer digits
  const padded = fracRaw.padEnd(decimals + 1, '0');
  const keptFrac = Number(padded.slice(0, decimals));
  const roundUp = Number(padded[decimals]) >= 5 ? 1 : 0;
  const scale = 10 ** decimals;
  const totalMinor = Number.parseInt(wholePart, 10) * scale + keptFrac + roundUp;

  if (!Number.isSafeInteger(totalMinor)) {
    throw new Error(`Amount exceeds safe integer range: "${input}"`);
  }
  return sign * totalMinor;
}

/**
 * Minor units as plain text for an edit box: 1000000 is "10000", 1050 is "10.50".
 * `parseToMinorUnits` reads it back as the same number.
 */
export function formatForInput(amountMinor: number, currency: CurrencyCode): string {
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
  currency: CurrencyCode,
  options: { showSign?: boolean } = {}
): string {
  if (!Number.isInteger(amountMinor)) {
    throw new Error(`Expected integer minor units, got ${amountMinor}`);
  }

  const { symbol, decimals } = CURRENCIES[currency];
  const isNegative = amountMinor < 0;
  const abs = Math.abs(amountMinor);
  const sign = isNegative ? '-' : options.showSign && amountMinor > 0 ? '+' : '';

  const scale = 10 ** decimals;
  const whole = Math.floor(abs / scale).toLocaleString('en-US');
  return `${sign}${symbol}${whole}${decimals ? `.${String(abs % scale).padStart(decimals, '0')}` : ''}`;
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
