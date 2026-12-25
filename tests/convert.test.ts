import { describe, expect, it } from 'vitest';
import { convertMinor, convertRecords, ratePair, readRate, type Rate } from '../src/domain/convert';
import { parseBackup } from '../src/domain/backup';
import { CURRENCIES, CURRENCY_CODES, formatForInput, formatMinorUnits, parseToMinorUnits } from '../src/domain/money';
import { loadSample, startFresh } from '../src/domain/ledgerActions';
import type { CurrencyCode } from '../src/domain/types';
import { buildSnapshot, type StoredLedgerState } from '../src/storage/db';

const usd: Rate = { base: 'USD', quote: 'PHP', value: '64.157' };
const jpy: Rate = { base: 'PHP', quote: 'JPY', value: '2.5242' };

const PESOS: StoredLedgerState = {
  schemaVersion: 1,
  currency: 'PHP',
  envelopes: [{ id: 'food', name: 'Food', monthlyLimitMinor: 500000, color: '#111111', isEssential: true }],
  transactions: [
    { id: 't1', date: '2026-12-01', type: 'expense', amountMinor: 2600, currency: 'PHP', envelopeId: 'food', account: 'GCash', merchant: 'Jeep', fingerprint: 'abc', createdAt: '2026-12-01T01:00:00.000Z' },
    { id: 't2', date: '2026-12-02', type: 'income', amountMinor: 1, currency: 'PHP', envelopeId: 'income', account: 'Cash', merchant: 'Coin', createdAt: '2026-12-02T01:00:00.000Z' }
  ],
  scheduledItems: [{ id: 's1', title: 'Rent', dueDay: 5, type: 'expense', amountMinor: 800000, envelopeId: 'food', account: 'Cash', recurring: true }],
  accounts: [
    { id: 'a1', name: 'GCash', amountMinor: 123456, setOn: '2026-12-01', setAt: '2026-12-01T00:00:00.000Z' },
    { id: 'a2', name: 'Cash', amountMinor: 0, setOn: '2026-12-01', setAt: '2026-12-01T00:00:00.000Z' }
  ],
  transfers: [{ id: 'm1', date: '2026-12-02', fromId: 'a1', toId: 'a2', amountMinor: 10000, createdAt: '2026-12-02T02:00:00.000Z' }]
};

describe('one amount', () => {
  it.each<[number, CurrencyCode, CurrencyCode, Rate, number]>([
    [2600, 'PHP', 'USD', usd, 41], // 26 / 64.157 = 0.4053
    [100, 'USD', 'PHP', usd, 6416], // 64.157 rounds to 64.16
    [10000, 'PHP', 'JPY', jpy, 252], // no decimals in yen
    [252, 'JPY', 'PHP', jpy, 9983],
    [-2600, 'PHP', 'USD', usd, -41],
    [0, 'PHP', 'USD', usd, 0]
  ])('%i %s to %s', (amount, from, to, rate, expected) => {
    expect(convertMinor(amount, from, to, rate)).toBe(expected);
  });

  it('rounds halves up, also below zero', () => {
    const half: Rate = { base: 'USD', quote: 'PHP', value: '0.5' };
    expect(convertMinor(1, 'USD', 'PHP', half)).toBe(1);
    expect(convertMinor(-1, 'USD', 'PHP', half)).toBe(-1);
  });

  it('refuses an amount that is too large, and a rate for other currencies', () => {
    expect(() => convertMinor(Number.MAX_SAFE_INTEGER, 'USD', 'PHP', usd)).toThrow(/too large/);
    expect(() => convertMinor(1, 'EUR', 'PHP', usd)).toThrow(/other currencies/);
  });

  it('reads only clear rates', () => {
    expect(readRate(' 64.157 ')).toBe('64.157');
    for (const bad of ['', '0', '0.00', '-1', '64,157', '1e5', 'abc', '.5', '1.2.3']) expect(readRate(bad)).toBeNull();
  });
});

describe('all records', () => {
  const others = CURRENCY_CODES.filter((code) => code !== 'PHP');

  it.each(others)('to %s and back gives exactly the old records', (code) => {
    const rate: Rate = { ...ratePair('PHP', code), value: '7.31' };
    const there = convertRecords(PESOS, code, rate);
    expect(there.schemaVersion).toBe(2);
    expect(there.transactions.every((t) => t.currency === code)).toBe(true);
    expect(there.transactions[0].amountMinor).toBe(convertMinor(2600, 'PHP', code, rate));
    expect(there.envelopes[0].monthlyLimitMinor).toBe(convertMinor(500000, 'PHP', code, rate));
    expect(there.scheduledItems![0].amountMinor).toBe(convertMinor(800000, 'PHP', code, rate));
    expect(there.accounts![0].amountMinor).toBe(convertMinor(123456, 'PHP', code, rate));
    expect(there.transfers![0].amountMinor).toBe(convertMinor(10000, 'PHP', code, rate));
    // Another rate on the way back changes nothing, because the old amounts are known.
    expect(convertRecords(there, 'PHP', { ...rate, value: '9.9' })).toEqual(PESOS);
  });

  it('goes back exactly through a third currency too', () => {
    const dollars = convertRecords(PESOS, 'USD', usd);
    const yen = convertRecords(dollars, 'JPY', { base: 'USD', quote: 'JPY', value: '161.9' });
    expect(convertRecords(yen, 'PHP', jpy)).toEqual(PESOS);
  });

  it('after a wrong rate, going back and trying again uses the new rate', () => {
    const wrong = convertRecords(PESOS, 'USD', { ...usd, value: '6.4' });
    const again = convertRecords(convertRecords(wrong, 'PHP', usd), 'USD', usd);
    expect(again).toEqual(convertRecords(PESOS, 'USD', usd));
  });

  it('converts what was added or edited in between', () => {
    const dollars = convertRecords(PESOS, 'USD', usd);
    const { original: _original, ...typed } = dollars.transactions[0];
    const edited: StoredLedgerState = {
      ...dollars,
      transactions: [{ ...typed, id: 'new', amountMinor: 100 }, ...dollars.transactions],
      envelopes: dollars.envelopes.map((e) => ({ ...e, monthlyLimitMinor: 10000 }))
    };
    const back = convertRecords(edited, 'PHP', usd);
    expect(back.transactions.map((t) => t.amountMinor)).toEqual([6416, 2600, 1]);
    expect(back.envelopes[0].monthlyLimitMinor).toBe(641570);
  });

  it('refuses an account that would become too large', () => {
    const rich = { ...PESOS, currency: 'USD' as const, schemaVersion: 2 as const, accounts: [{ ...PESOS.accounts![0], amountMinor: 9_000_000_000_000 }] };
    expect(() => convertRecords(rich, 'PHP', usd)).toThrow(/too large/);
  });

  it('start fresh keeps the currency, and the sample is in pesos', () => {
    const dollars = convertRecords(PESOS, 'USD', usd);
    expect(startFresh(dollars)).toMatchObject({ schemaVersion: 2, currency: 'USD' });
    expect(loadSample(dollars, '2026-12-25')).toMatchObject({ schemaVersion: 1, currency: 'PHP' });
  });
});

describe('typing and showing', () => {
  it.each(CURRENCY_CODES)('%s: what is shown can be typed again', (code) => {
    for (const minor of [0, 5, 1050, 123456789]) {
      expect(parseToMinorUnits(formatMinorUnits(minor, code), code)).toBe(minor);
      expect(parseToMinorUnits(formatForInput(minor, code), code)).toBe(minor);
    }
  });

  it('shows which currency it is', () => {
    expect(CURRENCY_CODES.map((c) => formatMinorUnits(123400, c).replace('\u00a0', ' '))).toEqual([
      '₱1,234.00', '$1,234.00', '€1,234.00', '¥123,400', '£1,234.00', 'S$1,234.00',
      'HK$1,234.00', 'A$1,234.00', 'C$1,234.00', 'AED 1,234.00', 'SAR 1,234.00', '₩123,400'
    ]);
    expect(new Set(Object.values(CURRENCIES).map((c) => c.symbol)).size).toBe(12);
  });

  it('refuses the sign of another currency, and cents in yen', () => {
    expect(() => parseToMinorUnits('₱100', 'USD')).toThrow(/US dollar/);
    expect(() => parseToMinorUnits('€100', 'USD')).toThrow(/US dollar/);
    expect(() => parseToMinorUnits('$100', 'PHP')).toThrow(/set to pesos/);
    expect(() => parseToMinorUnits('100.50', 'JPY')).toThrow(/no cents/);
    expect(parseToMinorUnits('100.00', 'JPY')).toBe(100);
    expect(parseToMinorUnits('$5', 'SGD')).toBe(500);
    expect(() => parseToMinorUnits('10.000', 'KRW')).toThrow(/no cents/);
    for (const [text, code] of [['5€', 'EUR'], ['US$5', 'USD'], ['5 $', 'USD'], ['5₱', 'PHP'], ['AED 5', 'AED']] as const) {
      expect(parseToMinorUnits(text, code)).toBe(500);
    }
  });
});

describe('a saved copy in another currency', () => {
  const dollars = convertRecords(PESOS, 'USD', usd);
  const yen = convertRecords(PESOS, 'JPY', jpy);

  it.each([['USD', dollars], ['JPY', yen]] as const)('%s opens with exactly the same records', (_code, state) => {
    const result = parseBackup(JSON.stringify(buildSnapshot(state)));
    expect(result).toMatchObject({ ok: true, relabelled: 0 });
    expect(result.ok && result.state).toEqual(state);
  });

  it('is marked so that an older Pondo refuses it, and pesos are not', () => {
    expect(buildSnapshot(dollars).schemaVersion).toBe(2);
    expect(buildSnapshot(PESOS).schemaVersion).toBe(1);
  });

  it('is refused when its currencies disagree or an earlier amount is damaged', () => {
    const file = buildSnapshot(dollars);
    const change = (patch: object) => JSON.stringify({ ...file, ...patch });
    expect(parseBackup(change({ currency: 'EUR' })).ok).toBe(false);
    expect(parseBackup(change({ currency: 'PHP' })).ok).toBe(false);
    expect(parseBackup(change({ currency: 'XXX' })).ok).toBe(false);
    const envelopes = [{ ...file.envelopes[0], original: { amountMinor: 'x', currency: 'PHP', shownAs: 1 } }];
    expect(parseBackup(change({ envelopes })).ok).toBe(false);
  });
});
