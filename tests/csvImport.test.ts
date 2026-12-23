import { describe, expect, it } from 'vitest';
import { parseCsvForImport, SAMPLE_GCASH_CSV } from '../src/domain/csvImport';
import v1 from './fixtures/csv-v1.0-rows.json';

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

  it('labels rows "Imported Entry" when there is no description column and the second column is empty', () => {
    expect(parse('Date,Memo,Amount', '2026-12-01,,-5').rows[0].transaction.merchant).toBe('Imported Entry');
  });

  it('prefers "Transaction Date" over "Value Date", and "Date" over "Value Date"', () => {
    for (const header of ['Value Date,Transaction Date', 'Value Date,Date']) {
      expect(parse(`${header},Amount`, '2026-12-09,2026-12-01,-5').rows[0].transaction.date).toBe('2026-12-01');
    }
  });

  it('takes the first of two similar description or account columns, since no money depends on it', () => {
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

describe('same descriptions, accounts and duplicate marks as v1.0', () => {
  it.each(v1.files)('$name', ({ csv, rows }) => {
    const existing = rows.map((r, i) => ({
      ...r,
      type: r.type as 'income' | 'expense',
      id: String(i),
      currency: 'PHP' as const,
      envelopeId: 'wants',
      createdAt: '2026-12-01T00:00:00Z'
    }));
    const preview = parseCsvForImport(csv, 'auto', 'PHP', existing);
    expect(preview.problem).toBeUndefined();
    expect(preview.skippedErrors).toBe(0);
    const pick = preview.rows.map(({ transaction: t }) => [t.merchant, t.account, t.fingerprint]);
    expect(pick).toEqual(rows.map((r) => [r.merchant, r.account, r.fingerprint]));
    expect(preview.rows.every((r) => r.isDuplicate)).toBe(true);
    expect(preview.newCount).toBe(0);
  });
});

describe('unknown description names', () => {
  it('keeps "Remarks", so two different purchases of one amount on one day both import', () => {
    const preview = parse('Date,Remarks,Amount', '2026-12-01,Jollibee,-500', '2026-12-01,Puregold,-500', '2026-12-02,Pay,900');
    expect(preview.rows.map((r) => r.transaction.merchant)).toEqual(['Jollibee', 'Puregold', 'Pay']);
    expect(preview.newCount).toBe(3);
    expect(preview.duplicateCount).toBe(0);
  });
});

describe('account and reference numbers are never amounts', () => {
  it.each([
    'Debit Account', 'Credit Acct', 'Debit Account Number', 'Credit Reference No', 'Debit Ref', 'Credit ID',
    'Debit Code', 'Credit Type', 'Debit Indicator', 'DebitAccount'
  ])('never reads "%s" as money', (header) => {
    expect(money(`Date,${header},Debit,Credit`, '2026-12-01,900123,5,', '2026-12-02,900123,,7')).toEqual([['expense', 500], ['income', 700]]);
    expect(money(`Date,${header},Amount`, '2026-12-01,900123,-5')).toEqual([['expense', 500]]);
  });

  it.each(['Account Total', 'Reference Value', 'Amount Type', 'Amount Code', 'PHP Account No'])(
    'never reads "%s" as the amount', (header) => {
      expectStop(parse(`Date,${header}`, '2026-12-01,-900123'), /amount column/i);
    });

  it('is not disturbed by "Reference No." next to Debit and Credit', () => {
    expect(money('Date,Reference No.,Debit,Credit', '2026-12-01,900123,5,', '2026-12-02,900124,,7')).toEqual([['expense', 500], ['income', 700]]);
  });
});

describe('a word column that marks money in and out', () => {
  it.each([
    ['DR', 'CR'], ['d', 'c'], ['Debit', 'Credit'], ['debited', 'CREDITED'], ['In', 'Out'], ['Money Out', 'money in']
  ])('stops for %s / %s, even with a minus sign', (a, b) => {
    for (const second of ['7', '-7']) {
      expectStop(
        parse('Date,Amount,Dr/Cr', `2026-12-01,-5,${a}`, `2026-12-02,${second},${b}`, '2026-12-03,9,'),
        /"Dr\/Cr"/, /with words/i, /cannot read yet/i, /minus sign/i, /"Debit" and "Credit"/
      );
    }
  });

  it('stops for a column headed "Type"', () => {
    expectStop(parse('Date,Type,Amount', '2026-12-01,debit,-5'), /"Type"/);
  });

  it('does not stop for other words, or for an empty column', () => {
    expect(money('Date,Type,Amount', '2026-12-01,Payment,-5', '2026-12-02,Transfer,7')).toHaveLength(2);
    expect(money('Date,Type,Amount', '2026-12-01,Debit,-5', '2026-12-02,Transfer,7')).toHaveLength(2);
    expect(money('Date,Memo,Amount', '2026-12-01,,-5')).toHaveLength(1);
  });
});

describe('pesos only', () => {
  it.each(['Amount (USD)', 'Amount EUR', 'JPY Amount', 'Amount ($)', 'Amount (€)', 'Amount ¥', 'Amount (SGD)', 'Amount (GBP)', 'Amount AUD', 'Amount (HK$)', 'Amount HKD', 'AmountUSD'])(
    'stops for the header %s', (header) => {
      expectStop(parse(`Date,${header}`, '2026-12-01,-5'), /peso/i, /currency/i);
    });

  it('stops when either side of a pair is in another currency', () => {
    expectStop(parse('Date,Debit,Credit (USD)', '2026-12-01,5,'), /"Credit \(USD\)"/);
    expectStop(parse('Date,Debit $,Credit', '2026-12-01,5,'), /"Debit \$"/);
  });

  it('ignores another currency in a column it does not read', () => {
    expect(money('Date,Amount (PHP),Original Amount (USD)', '2026-12-01,-5,-1')).toEqual([['expense', 500]]);
  });

  it.each(['-$5', '€-5', '¥5', '-5 USD', 'SGD -5', '-£5', 'HK$5'])('counts the cell %s as unreadable', (cell) => {
    const preview = parse('Date,Amount', `2026-12-01,${cell}`, '2026-12-02,-7');
    expect(preview.skippedErrors).toBe(1);
    expect(preview.rows.map((r) => r.transaction.amountMinor)).toEqual([700]);
  });

  it('counts a pair row with another currency as unreadable', () => {
    const preview = parse('Date,Debit,Credit', '2026-12-01,$5,', '2026-12-02,,₱7', '2026-12-03,php 5,');
    expect(preview.skippedErrors).toBe(1);
    expect(preview.newCount).toBe(2);
  });
});

describe('commas only separate thousands', () => {
  it.each(['12,50', '-12,50', '1.234,50', '-1.234,50', '1,23,456', '0,500', '12,3456', '(12,50)'])(
    'counts %s as unreadable', (cell) => {
      const preview = parse('Date,Amount', `2026-12-01,"${cell}"`, '2026-12-02,-7');
      expect(preview.skippedErrors).toBe(1);
      expect(preview.rows.map((r) => r.transaction.amountMinor)).toEqual([700]);
    });

  it.each([['-1,234.50', 123450], ['-12,345,678.90', 1234567890], ['-1,000', 100000]])('reads %s', (cell, minor) => {
    expect(money('Date,Amount', `2026-12-01,"${cell}"`)).toEqual([['expense', minor]]);
  });

  it('does not count an unreadable negative value as the negative that the file needs', () => {
    for (const cell of ['"-12,50"', '-$5']) {
      expectStop(parse('Date,Amount', '2026-12-01,5', `2026-12-02,${cell}`), /money in and money out/i);
    }
  });
});

describe('descriptions outside the second column', () => {
  it.each([
    'Date,Debit,Credit,Remarks\n2026-12-01,500,,ATM\n2026-12-01,500,,Jeep',
    'Date,Amount,Remarks\n2026-12-01,-500,ATM\n2026-12-01,-500,Jeep',
    'Date,Account Name,Debit,Credit,Remarks\n2026-12-01,Savings,500,,ATM\n2026-12-01,Savings,500,,Jeep',
    'Date,Balance,Debit,Credit,Reference No,Remarks\n2026-12-01,9000,500,,1,ATM\n2026-12-01,9000,500,,1,Jeep'
  ])('keeps both purchases in %j', (csv) => {
    const preview = parseCsvForImport(csv, 'auto', 'PHP', []);
    expect(preview.rows.map((r) => [r.transaction.merchant, r.isDuplicate])).toEqual([['ATM', false], ['Jeep', false]]);
  });

  it('still recognises a row that v1.0 saved under the wrong column', () => {
    const csv = 'Date,Debit,Credit,Remarks\n2026-12-01,500,,ATM';
    const [now] = parseCsvForImport(csv, 'auto', 'PHP', []).rows;
    const { fingerprint: _, ...saved } = now.transaction;
    const byV1 = { ...saved, merchant: '500' };
    expect(parseCsvForImport(csv, 'auto', 'PHP', [byV1]).duplicateCount).toBe(1);
  });
});

describe('more ways a file can be unclear', () => {
  it('stops for "Dr." and "Cr." with periods', () => {
    expectStop(parse('Date,Description,Amount,Side', '2026-12-01,Fee,-5,Dr.', '2026-12-02,Pay,7,CR.'), /Side/);
  });

  it('counts rows in another currency as unreadable', () => {
    const preview = parse('Date,Description,Currency,Amount', '2026-12-01,Fee,USD,-5', '2026-12-02,Lunch,PHP,-7');
    expect(preview.rows.map((r) => r.transaction.merchant)).toEqual(['Lunch']);
    expect(preview.skippedErrors).toBe(1);
  });
});
