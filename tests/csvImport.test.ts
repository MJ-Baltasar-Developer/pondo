import { describe, expect, it } from 'vitest';
import { parseCsvForImport, SAMPLE_GCASH_CSV } from '../src/domain/csvImport';

const parse = (...lines: string[]) => parseCsvForImport(lines.join('\n'), 'auto', 'PHP', []);
const money = (...lines: string[]) =>
  parse(...lines).rows.map((r) => [r.transaction.type, r.transaction.amountMinor]);

function expectStop(preview: ReturnType<typeof parse>, ...words: RegExp[]) {
  expect(preview.rows).toEqual([]);
  expect(preview.newCount).toBe(0);
  for (const word of words) expect(preview.problem).toMatch(word);
}

describe('CSV columns match whole words', () => {
  it('never reads "Posting Date" or "Running Balance" as money in', () => {
    const preview = parse('Posting Date,Description,Amount,Running Balance', '2026-12-01,Lunch,-245.00,9000.00', '2026-12-02,Pay,500.00,9500.00');
    expect(preview.problem).toBeUndefined();
    expect(preview.rows.map((r) => [r.transaction.type, r.transaction.amountMinor])).toEqual([
      ['expense', 24500],
      ['income', 50000]
    ]);
  });

  it('never reads a balance column as an amount', () => {
    expectStop(parse('Date,Description,Balance Amount', '2026-12-01,Lunch,-5'), /amount/i);
  });

  it('counts "in" and "out" only as the whole header', () => {
    expect(money('Date,Out,In', '2026-12-01,5,', '2026-12-02,,7')).toEqual([['expense', 500], ['income', 700]]);
    expectStop(parse('Date,Checked Out,Checked In', '2026-12-01,5,'), /amount/i);
  });

  it.each([['Money Out', 'Money In'], ['Cash Out', 'Cash In'], ['Paid Out', 'Paid In'], ['Withdrawals', 'Deposits']])(
    'reads the pair %s / %s', (out, inn) => {
      expect(money(`Date,${out},${inn}`, '2026-12-01,5,', '2026-12-02,,7')).toEqual([['expense', 500], ['income', 700]]);
    });
});

describe('files that still import', () => {
  it('imports the sample GCash file', () => {
    const preview = parseCsvForImport(SAMPLE_GCASH_CSV, 'auto', 'PHP', []);
    expect(preview.problem).toBeUndefined();
    expect(preview.newCount).toBe(4);
    expect(preview.skippedErrors).toBe(0);
  });

  it('imports withdrawal and deposit columns', () => {
    const preview = parse('Posting Date,Description,Withdrawal,Deposit,Running Balance', '12/01/2026,ATM,"1,000.00",,5000', '12/02/2026,Salary,,"2,000.00",7000');
    expect(preview.problem).toBeUndefined();
    expect(preview.rows.map((r) => [r.transaction.date, r.transaction.type, r.transaction.amountMinor])).toEqual([
      ['2026-12-01', 'expense', 100000],
      ['2026-12-02', 'income', 200000]
    ]);
  });

  it('uses the in/out pair when an amount column also exists', () => {
    expect(money('Date,Amount,Debit,Credit', '2026-12-01,999,5,')).toEqual([['expense', 500]]);
  });

  it.each(['"-1,234.50"', '"(1,234.50)"', '"₱(1,234.50)"', '-PHP 1234.50', '1234.50-'])('reads %s as money out', (value) => {
    expect(money('Date,Amount', `2026-12-01,${value}`)).toEqual([['expense', 123450]]);
  });

  it('labels rows without a description "Imported Entry"', () => {
    expect(parse('Date,Amount', '2026-12-01,-5').rows[0].transaction.merchant).toBe('Imported Entry');
  });

  it('prefers "Transaction Date" over "Value Date", and "Date" over "Value Date"', () => {
    for (const header of ['Value Date,Transaction Date', 'Value Date,Date']) {
      expect(parse(`${header},Amount`, '2026-12-09,2026-12-01,-5').rows[0].transaction.date).toBe('2026-12-01');
    }
  });

  it('takes the first of two equal description or account columns, since no money depends on it', () => {
    const [row] = parse('Date,Merchant Name,Merchant Category,Account Name,Account Number,Amount', '2026-12-01,Jollibee,Food,Savings,123,-5').rows;
    expect([row.transaction.merchant, row.transaction.account]).toEqual(['Jollibee', 'Savings']);
  });

  it('reads joined names such as "TransactionDate" and "DebitAmount"', () => {
    expect(money('TransactionDate,DebitAmount,CreditAmount', '2026-12-01,5,', '2026-12-02,,7')).toEqual([['expense', 500], ['income', 700]]);
    expectStop(parse('PostingDate,RunningBalance', '2026-12-01,5'), /amount column/i);
  });

  it('prefers the exactly named amount column', () => {
    expect(money('Date,Fee Amount,Amount (PHP)', '2026-12-01,1,-5')).toEqual([['expense', 500]]);
  });
});

describe('stop rules', () => {
  it('stops without a date column, with no positional guess', () => {
    expectStop(parse('When,Description,Amount', '2026-12-01,Lunch,-5'), /no date column/i);
  });

  it('stops without any money column, with no positional guess', () => {
    expectStop(parse('Date,Description,Figure', '2026-12-01,Lunch,-5'), /amount column/i);
  });

  it('says which of the pair is missing', () => {
    expectStop(parse('Date,Debit', '2026-12-01,5'), /money-in column is missing/i);
    expectStop(parse('Date,Credit', '2026-12-01,5'), /money-out column is missing/i);
  });

  it.each([
    ['Booking Date,Value Date,Amount', 'Booking Date', 'Value Date'],
    ['Date,Debit,Withdrawal,Credit', 'Debit', 'Withdrawal'],
    ['Date,Debit,Credit,Deposit', 'Credit', 'Deposit'],
    ['Date,Net Amount,Fee Amount', 'Net Amount', 'Fee Amount']
  ])('stops and names both columns for %s', (header, a, b) => {
    expectStop(parse(header, '2026-12-01,-5,-5,-5'), new RegExp(`"${a}"`), new RegExp(`"${b}"`));
  });

  it('stops when a single amount column has no negative value', () => {
    expectStop(parse('Date,Amount', '2026-12-01,5', '2026-12-02,7'), /money in and money out/i);
  });

  it('keeps the rules when a preset is chosen', () => {
    const preview = parseCsvForImport('Date,Amount\n2026-12-01,5', 'gcash', 'PHP', []);
    expectStop(preview, /money in and money out/i);
  });

  it('checks the header even when there are no rows, but not empty text', () => {
    expectStop(parse('Name,Figure'), /no date column/i);
    expect(parse('').problem).toBeUndefined();
  });
});

describe('unreadable rows are counted', () => {
  it('does not guess when a row has both money in and money out', () => {
    const preview = parse('Date,Debit,Credit', '2026-12-01,5,7', '2026-12-02,5,0.00', '2026-12-03,-,');
    expect(preview.rows).toHaveLength(1);
    expect(preview.skippedErrors).toBe(2);
  });

  it('counts them even when no row can be read', () => {
    const preview = parse('Date,Amount', 'soon,-5', '2026-12-02,abc');
    expect(preview.rows).toEqual([]);
    expect(preview.skippedErrors).toBe(2);
    expect(preview.problem).toBeUndefined();
  });
});

describe('dates that do not exist', () => {
  it.each(['2026-13-01', '2026-02-31', '25/12/2026', '2026/04/31', '31-Feb-2026', '2025-02-29'])(
    'counts %s as unreadable',
    (date) => {
      const preview = parseCsvForImport(`Date,Amount\n${date},-5\n2028-02-29,-5`, 'auto', 'PHP', []);
      expect(preview.skippedErrors).toBe(1);
      expect(preview.rows.map((r) => r.transaction.date)).toEqual(['2028-02-29']);
    }
  );
});
