import { describe, expect, it } from 'vitest';
import { parseBackup } from '../src/domain/backup';
import { parseReceiptOrText } from '../src/domain/localHelper';
import { parseToMinorUnits } from '../src/domain/money';
import { toPesos } from '../src/domain/pesos';
import type { StoredLedgerState } from '../src/storage/db';
import { V1_RECORD } from './support/storageFakes';

const entry = V1_RECORD.transactions[0];
/** Records as v1.0 could store them, with any currency codes. */
const old = (currency: string, ...entries: [string | undefined, number][]) =>
  ({
    ...V1_RECORD,
    currency,
    transactions: entries.map(([code, amountMinor], i) => ({ ...entry, id: `e${i}`, currency: code, amountMinor }))
  }) as unknown as StoredLedgerState;

describe('toPesos', () => {
  it('returns a peso ledger as it is', () => {
    const result = toPesos(V1_RECORD);
    expect(result.state).toBe(V1_RECORD);
    expect(result).toMatchObject({ relabelled: 0, ledgerWasForeign: false });
  });

  it.each(['JPY', 'USD', 'EUR'])('leaves peso entries alone on a ledger left on %s', (currency) => {
    const result = toPesos(old(currency, ['PHP', 45050], [undefined, 700]));
    expect(result.state.currency).toBe('PHP');
    expect(result.state.transactions.map((t) => t.amountMinor)).toEqual([45050, 700]);
    expect(result).toMatchObject({ relabelled: 0, ledgerWasForeign: true });
  });

  it('keeps the number the person saw for entries typed in another currency', () => {
    const before = old('JPY', ['PHP', 45050], ['USD', 1000], ['EUR', 1000], ['JPY', 5000]);
    const once = toPesos(before);
    expect(once.state.transactions.map((t) => [t.amountMinor, t.currency])).toEqual([
      [45050, 'PHP'], [1000, 'PHP'], [1000, 'PHP'], [500000, 'PHP']
    ]);
    expect(once.relabelled).toBe(3);
    expect(once.state.envelopes).toBe(before.envelopes);
    expect(once.state.scheduledItems).toBe(before.scheduledItems);
    const twice = toPesos(once.state);
    expect(twice.state).toBe(once.state);
    expect(twice.relabelled).toBe(0);
  });

  it('refuses a yen amount too large to multiply', () => {
    expect(() => toPesos(old('JPY', ['JPY', Number.MAX_SAFE_INTEGER]))).toThrow(/too large/);
  });
});

describe('an old backup', () => {
  const read = (value: unknown) => parseBackup(JSON.stringify(value));

  it('is turned into pesos and counts the relabelled entries', () => {
    const result = read(old('USD', ['USD', 1000], ['PHP', 200]));
    expect(result).toMatchObject({ ok: true, relabelled: 1, state: { currency: 'PHP' } });
    expect(result.ok && result.state.transactions.map((t) => t.amountMinor)).toEqual([1000, 200]);
  });

  it('is refused when a yen amount is too large', () => {
    expect(read(old('JPY', ['JPY', Number.MAX_SAFE_INTEGER]))).toMatchObject({
      ok: false,
      message: expect.stringMatching(/too large/)
    });
  });
});

describe('commas', () => {
  it.each([['1,234.50', 123450], ['12,345,678', 1234567800], ['1234.5', 123450], ['₱ 1,234', 123400]])(
    'reads %s',
    (text, minor) => expect(parseToMinorUnits(text, 'PHP')).toBe(minor)
  );

  it.each(['12,50', '1,23', '1.234,50', '1,2345', ',500'])('refuses %s', (text) => {
    expect(() => parseToMinorUnits(text, 'PHP')).toThrow(/can't read ".*" as an amount/);
  });

  it.each(['$10', '10€', '¥5,000'])('refuses %s and says Pondo uses pesos', (text) => {
    expect(() => parseToMinorUnits(text, 'PHP')).toThrow(/pesos/);
  });
});

describe('the text parser', () => {
  const parse = (text: string) => parseReceiptOrText(text, '2026-12-24');

  it.each(['Lunch 12,50 cash', 'Lunch 1.234,50', 'Coffee $ 5', 'Coffee 5€'])('refuses "%s" with a reason', (text) => {
    expect(() => parse(text)).toThrow(/as an amount|pesos/);
  });

  it('still reads pesos followed by punctuation', () => {
    expect(parse('Paid PHP 1,234.50, via gcash')?.amountMinor).toBe(123450);
    expect(parse('Lunch ₱ 250.')?.amountMinor).toBe(25000);
  });
});
