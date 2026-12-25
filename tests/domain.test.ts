import { describe, expect, it } from 'vitest';
import { DEFAULT_ENVELOPES } from '../src/domain/defaults';
import { computeLedgerSummary } from '../src/domain/ledger';
import { formatMinorUnits, parseToMinorUnits, sumMinorUnits } from '../src/domain/money';
import type { Transaction } from '../src/domain/types';

describe('Sprint 1 Invariant H1 — Exact Integer Minor-Unit Money Math', () => {
  it('parses PHP decimal strings with symbols and commas accurately', () => {
    expect(parseToMinorUnits('1250.50', 'PHP')).toBe(125050);
    expect(parseToMinorUnits('₱ 1,250.50', 'PHP')).toBe(125050);
    expect(parseToMinorUnits('450', 'PHP')).toBe(45000);
    expect(parseToMinorUnits('0.10', 'PHP')).toBe(10);
    expect(parseToMinorUnits('0.20', 'PHP')).toBe(20);
    expect(parseToMinorUnits('19.995', 'PHP')).toBe(2000); // half-up rounding
  });

  it('eliminates IEEE-754 float drift across 10,000 additions of ₱0.10', () => {
    const tenThousandDimes = Array.from({ length: 10_000 }, () => parseToMinorUnits('0.10', 'PHP'));
    const exactSum = sumMinorUnits(tenThousandDimes);
    expect(exactSum).toBe(100_000);
    expect(formatMinorUnits(exactSum, 'PHP')).toBe('₱1,000.00');
  });

  it('formats peso values cleanly', () => {
    expect(formatMinorUnits(125050, 'PHP')).toBe('₱1,250.50');
    expect(formatMinorUnits(-50025, 'PHP')).toBe('-₱500.25');
    expect(formatMinorUnits(10000, 'PHP', { showSign: true })).toBe('+₱100.00');
  });

  it('rejects malformed amounts and non-integer minor units', () => {
    expect(() => parseToMinorUnits('', 'PHP')).toThrow();
    expect(() => parseToMinorUnits('abc', 'PHP')).toThrow();
    expect(() => formatMinorUnits(12.34, 'PHP')).toThrow();
  });
});

describe('Sprint 1 Invariants — Conservation of Balance, Envelopes & Runway', () => {
  const sampleTxs: Transaction[] = [
    {
      id: 't1',
      date: '2026-12-01',
      type: 'income',
      amountMinor: 5000000, // ₱50,000.00
      currency: 'PHP',
      envelopeId: 'income',
      account: 'BPI',
      merchant: 'Salary',
      createdAt: '2026-12-01T08:00:00Z'
    },
    {
      id: 't2',
      date: '2026-12-04',
      type: 'expense',
      amountMinor: 1200000, // ₱12,000.00 (over ₱10,000 food envelope)
      currency: 'PHP',
      envelopeId: 'food',
      account: 'GCash',
      merchant: 'Family Groceries',
      createdAt: '2026-12-04T08:00:00Z'
    },
    {
      id: 't3',
      date: '2026-12-06',
      type: 'expense',
      amountMinor: 800000, // ₱8,000.00 (essential bills)
      currency: 'PHP',
      envelopeId: 'bills',
      account: 'Maya',
      merchant: 'Meralco',
      createdAt: '2026-12-06T08:00:00Z'
    }
  ];

  it('preserves netBalanceMinor === totalIncomeMinor - totalExpenseMinor', () => {
    const summary = computeLedgerSummary(sampleTxs, DEFAULT_ENVELOPES, '2026-12');
    expect(summary.allTimeIncomeMinor).toBe(5000000);
    expect(summary.allTimeExpenseMinor).toBe(2000000);
    expect(summary.netBalanceMinor).toBe(3000000);
  });

  it('tracks envelope rollups and over-budget flags accurately', () => {
    const summary = computeLedgerSummary(sampleTxs, DEFAULT_ENVELOPES, '2026-12');
    const food = summary.envelopeRollups.find((r) => r.envelope.id === 'food')!;
    expect(food.spentMinor).toBe(1200000);
    expect(food.remainingMinor).toBe(-200000);
    expect(food.isOverBudget).toBe(true);
    expect(food.percentUsed).toBe(120);
  });

  it('computes liquid runway months safely from essential burn', () => {
    const summary = computeLedgerSummary(sampleTxs, DEFAULT_ENVELOPES, '2026-12');
    // Spent 2,000,000, but the limits of the Needs buckets add up to 2,200,000; net = 3,000,000 => 1.4 months
    expect(summary.monthlyEssentialBurnMinor).toBe(2200000);
    expect(summary.runwayMonths).toBe(1.4);
  });

  it('counts a month of needs as this month or the limits, whichever is larger', () => {
    const withFood = (amountMinor: number) =>
      computeLedgerSummary([sampleTxs[0], { ...sampleTxs[1], amountMinor }], DEFAULT_ENVELOPES, '2026-12');
    // Early in the month: a small amount spent does not make the money last for years.
    expect(withFood(5000)).toMatchObject({ monthlyEssentialBurnMinor: 2200000, runwayMonths: 2.3 });
    expect(withFood(2500000)).toMatchObject({ monthlyEssentialBurnMinor: 2500000, runwayMonths: 1 });
    const noLimits = DEFAULT_ENVELOPES.map((e) => ({ ...e, monthlyLimitMinor: 0 }));
    expect(computeLedgerSummary(sampleTxs, noLimits, '2026-12').monthlyEssentialBurnMinor).toBe(2000000);
  });

  it('returns null runway safely when essential burn is zero', () => {
    const summary = computeLedgerSummary([], [], '2026-12');
    expect(summary.runwayMonths).toBeNull();
  });
});

import {
  computeTransactionFingerprint,
  normalizeDate,
  parseCsvForImport,
  SAMPLE_GCASH_CSV
} from '../src/domain/csvImport';

describe('Sprint 2 Invariants — PH CSV Importer & Deterministic Deduplication', () => {
  it('normalizes PH bank and e-wallet date formats into ISO YYYY-MM-DD', () => {
    expect(normalizeDate('2026-12-11 09:15')).toBe('2026-12-11');
    expect(normalizeDate('12/05/2026')).toBe('2026-12-05');
    expect(normalizeDate('15-Dec-2026')).toBe('2026-12-15');
    expect(normalizeDate('2026/1/9')).toBe('2026-01-09');
  });

  it('auto-detects GCash CSV with quoted commas and exact minor units', () => {
    const preview = parseCsvForImport(SAMPLE_GCASH_CSV, 'auto', 'PHP', []);
    expect(preview.detectedPreset).toBe('gcash');
    expect(preview.newCount).toBe(4);
    expect(preview.duplicateCount).toBe(0);
    expect(preview.rows[0].transaction.amountMinor).toBe(345050); // "3,450.50"
    expect(preview.rows[0].transaction.envelopeId).toBe('bills'); // MERALCO
    expect(preview.rows[3].transaction.type).toBe('income');
    expect(preview.rows[3].transaction.amountMinor).toBe(1500000); // "15,000.00"
  });

  it('skips 100% of duplicates when re-importing overlapping statements', () => {
    const firstPass = parseCsvForImport(SAMPLE_GCASH_CSV, 'gcash', 'PHP', []);
    const imported = firstPass.rows.map((r) => r.transaction);

    const secondPass = parseCsvForImport(SAMPLE_GCASH_CSV, 'gcash', 'PHP', imported);
    expect(secondPass.newCount).toBe(0);
    expect(secondPass.duplicateCount).toBe(4);
  });

  it('produces identical deterministic fingerprints regardless of whitespace or casing', () => {
    const fp1 = computeTransactionFingerprint({
      date: '2026-12-11',
      type: 'expense',
      amountMinor: 345050,
      merchant: 'MERALCO  Electric Bill',
      account: 'GCash'
    });
    const fp2 = computeTransactionFingerprint({
      date: '2026-12-11',
      type: 'expense',
      amountMinor: 345050,
      merchant: 'meralco electric bill',
      account: 'gcash'
    });
    expect(fp1).toBe(fp2);
  });
});

import { answerMoneyQuestionOffline, parseReceiptOrText } from '../src/domain/localHelper';
import { createStarterTransactions, DEFAULT_SCHEDULED_ITEMS } from '../src/domain/defaults';

describe('Sprint 3 Invariants — BrannyGoose Offline Receipt Parser & Money Q&A', () => {
  it('parses casual PH expense text into structured exact minor units offline', () => {
    const parsed = parseReceiptOrText('Paid Meralco 3,250.50 via GCash', '2026-12-22');
    expect(parsed).not.toBeNull();
    expect(parsed!.amountMinor).toBe(325050);
    expect(parsed!.type).toBe('expense');
    expect(parsed!.account).toBe('GCash');
    expect(parsed!.envelopeId).toBe('bills');
    expect(parsed!.merchant.toLowerCase()).toContain('meralco');
  });

  it('detects income keywords and yesterday relative dates offline', () => {
    const parsed = parseReceiptOrText('Received 15,000 freelance payout BPI yesterday', '2026-12-22');
    expect(parsed).not.toBeNull();
    expect(parsed!.type).toBe('income');
    expect(parsed!.amountMinor).toBe(1500000);
    expect(parsed!.account).toBe('BPI');
    expect(parsed!.date).toBe('2026-12-21');
  });

  it('answers everyday money questions deterministically without internet or Ollama', () => {
    const summary = computeLedgerSummary([], DEFAULT_ENVELOPES, '2026-12');
    const billReply = answerMoneyQuestionOffline('What bills are coming up?', summary, DEFAULT_SCHEDULED_ITEMS, []);
    expect(billReply).toContain('Meralco');
    const foodReply = answerMoneyQuestionOffline('How much is left for food?', summary, DEFAULT_SCHEDULED_ITEMS, []);
    expect(foodReply).toContain('Food & Groceries');
  });
});

describe('asking the helper how long the money would last', () => {
  const money = (id: string, type: 'income' | 'expense', amountMinor: number) => ({
    ...createStarterTransactions('2026-12-24')[0], id, type, amountMinor, envelopeId: type === 'income' ? 'income' : 'food'
  });
  // 88,000 left and Needs limits of 22,000 a month: 4 months.
  const summary = computeLedgerSummary([money('in', 'income', 8900000), money('out', 'expense', 100000)], DEFAULT_ENVELOPES, '2026-12');
  const ask = (question: string) => answerMoneyQuestionOffline(question, summary, DEFAULT_SCHEDULED_ITEMS, []);

  it.each([
    'How long would my money last?',
    'how long will my savings last',
    'Would my money last?',
    'What is my cushion?',
    'runway',
    'Am I safe?',
    'emergency',
    'How many months do I have?',
    'How long would my money last if I pay my bills?',
    'How many months can my savings last?'
  ])('answers "%s" with the months of needs', (question) => {
    expect(ask(question)).toContain('about 4.0 months of needs');
  });

  it.each(['How much did I spend last month?', 'How much is left for food?', 'What bills are coming up?', 'Would I have enough since last payday?', 'Will I spend more than last time?'])(
    'does not take "%s" for that question',
    (question) => expect(ask(question)).not.toContain('months of needs')
  );

  it('says so when there is no money left', () => {
    const broke = computeLedgerSummary([money('in', 'income', 100000), money('out', 'expense', 900000)], DEFAULT_ENVELOPES, '2026-12');
    expect(answerMoneyQuestionOffline('How long would my money last?', broke, [], [])).toBe(
      'You have -₱8,000.00, so there is nothing left to cover your needs.'
    );
    expect(answerMoneyQuestionOffline('How am I doing?', broke, [], [])).toContain('₱8,000.00 more than came in');
  });
});

describe('everyday questions to the helper', () => {
  const entries = createStarterTransactions('2026-12-24');
  const summary = computeLedgerSummary(entries, DEFAULT_ENVELOPES, '2026-12');
  const NEEDS = /months of needs/;
  const BILLS = /^Your monthly bills/;
  const FOOD = /Food & Groceries/;
  const MONTH = /^This month, money in was/;

  it.each<[string, RegExp]>([
    ['How long would my money last?', NEEDS],
    ['How long will my savings last?', NEEDS],
    ['How long will my emergency savings last?', NEEDS],
    ['How many months can my savings last?', NEEDS],
    ['Will my money last until payday?', NEEDS],
    ['Can my money last a year?', NEEDS],
    ['How long can I last?', NEEDS],
    ['How long will the money I have last?', NEEDS],
    ['How long will my money in GCash last?', NEEDS],
    ['How long will my salary last', NEEDS],
    ['How long would my salary last if I pay my bills?', NEEDS],
    ['How long will it be until my last bill?', BILLS],
    ['How long will it last?', NEEDS],
    ['How long would my money still last if I pay my bills?', NEEDS],
    ['Could you tell me my last food expense?', FOOD],
    ['How much is left for food?', FOOD],
    ['What would my last Meralco bill be?', BILLS],
    ['Can I still pay my last two bills?', BILLS],
    ['What bills are coming up?', BILLS],
    ['How long since my last payday?', BILLS],
    ['Can you show my last 3 entries?', MONTH],
    ['Will I spend more than last time?', MONTH],
    ['How much money did I spend last month?', MONTH],
    ['Could you show my money last Tuesday?', MONTH],
    ['How am I doing this month?', MONTH],
    ['What did I spend the most on?', /^The most you spent at once/]
  ])('answers "%s" with the right kind of answer', (question, answer) => {
    expect(answerMoneyQuestionOffline(question, summary, DEFAULT_SCHEDULED_ITEMS, entries)).toMatch(answer);
  });

  it('does not say 0.0 months, and does not alarm someone without entries', () => {
    const ask = (list: Transaction[]) =>
      answerMoneyQuestionOffline('How long would my money last?', computeLedgerSummary(list, DEFAULT_ENVELOPES, '2026-12'), [], list);
    expect(ask([{ ...entries[0], amountMinor: 10000 }])).toBe('You have ₱100.00. That would cover less than 1 month of needs.');
    expect(ask([])).toBe('There are no entries yet. Add one to see how long your money would last.');
  });
});
