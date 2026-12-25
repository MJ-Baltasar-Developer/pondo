// @vitest-environment jsdom
// Findings of the third independent review (docs/roxas/05-evaluation.md, Task 13).
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CsvImportModal } from '../src/components/CsvImportModal';
import { parseCsvForImport, SAMPLE_GCASH_CSV } from '../src/domain/csvImport';
import { DEFAULT_ACCOUNTS } from '../src/domain/defaults';
import type { Transaction } from '../src/domain/types';

afterEach(cleanup);

const read = (csv: string, existing: Transaction[] = [], swap = false) => parseCsvForImport(csv, 'auto', 'PHP', existing, swap);
const kinds = (csv: string, swap = false) => read(csv, [], swap).rows.map((r) => r.transaction.type);
const names = (csv: string) => read(csv).rows.map((r) => r.transaction.merchant);
const saved = (csv: string, swap = false) => read(csv, [], swap).rows.map((r) => r.transaction);

const SIGNED = 'Date,Description,Type,Amount\n2026-12-01,ATM,Withdrawal,-500\n2026-12-02,Pay,Deposit,900';
const UNSIGNED = 'Date,Description,Amount\n2026-12-01,Lunch,250\n2026-12-02,Jeep,15';

describe('one amount column: the person confirms the direction', () => {
  it('reads a signed file that also has a column of direction words', () => {
    const preview = read(SIGNED);
    expect(preview.problem).toBeUndefined();
    expect(preview.confirmDirection).toBe(true);
    expect(kinds(SIGNED)).toEqual(['expense', 'income']);
  });

  it('swaps every row, with a fingerprint that matches the new direction', () => {
    expect(kinds(SIGNED, true)).toEqual(['income', 'expense']);
    expect(read(SIGNED, saved(SIGNED, true), true)).toMatchObject({ newCount: 0, duplicateCount: 2 });
  });

  it('reads a file without minus signs instead of refusing it', () => {
    expect(kinds(UNSIGNED)).toEqual(['income', 'income']);
    expect(kinds(UNSIGNED, true)).toEqual(['expense', 'expense']);
  });

  it('never asks about, or swaps, separate money-in and money-out columns', () => {
    expect(read(SAMPLE_GCASH_CSV).confirmDirection).toBe(false);
    expect(kinds(SAMPLE_GCASH_CSV, true)).toEqual(kinds(SAMPLE_GCASH_CSV));
  });
});

describe('an empty description column does not win over a filled one', () => {
  it.each([
    'Date,Shop,Amount,Remarks\n2026-12-01,Jollibee,-500,\n2026-12-02,Puregold,-90,',
    'Date,Remarks,Memo,Amount\n2026-12-01,,Jollibee,-500\n2026-12-02,,Puregold,-90',
    'Date,Description,Remarks,Amount\n2026-12-01,,Jollibee,-500\n2026-12-02,,Puregold,-90',
    'Date,Remarks,Memo,Amount\n2026-12-01,Jollibee,,-500\n2026-12-02,,Puregold,-90'
  ])('%j', (csv) => {
    expect(names(csv)).toEqual(['Jollibee', 'Puregold']);
  });
});

describe('a balance is not a currency', () => {
  it.each(['Curr Balance', 'Curr. Balance (PHP)', 'Cur Bal'])('keeps every row beside "%s"', (header) => {
    const preview = read(`Date,Description,Amount,${header}\n2026-12-01,Lunch,-500,"9,000.00"\n2026-12-02,Pay,900,"9,900.00"`);
    expect(preview).toMatchObject({ newCount: 2, skippedErrors: 0 });
  });

  it('still skips foreign rows when a balance comes before the currency column', () => {
    const csv = 'Date,Description,Curr Balance,Currency,Amount\n2026-12-01,Fee,9000,USD,-5\n2026-12-02,Lunch,9000,PHP,-7';
    expect(read(csv)).toMatchObject({ newCount: 1, skippedErrors: 1 });
  });
});

describe('findings of the task 14 review', () => {
  it('skips no peso row because of its original currency', () => {
    const csv = 'Date,Description,Amount,Currency,Original Amount,Original Currency\n2026-12-01,Netflix,-549,PHP,-9.99,USD\n2026-12-02,Lunch,-250,PHP,-250,PHP';
    expect(read(csv)).toMatchObject({ newCount: 2, skippedErrors: 0 });
  });

  it.each(['USD 1', 'USD @56.10'])('skips a foreign row marked "%s"', (cell) => {
    expect(read(`Date,Description,Currency,Amount\n2026-12-01,Netflix,${cell},-9.99`)).toMatchObject({ newCount: 0, skippedErrors: 1 });
  });

  it('does not name an entry after its status', () => {
    expect(names('Date,Shop,Amount,Status\n2026-12-01,,-5,Completed')).toEqual(['Imported Entry']);
  });
});

describe('the import window', () => {
  async function open(csv: string, existing: Transaction[] = []) {
    const onImport = vi.fn<(rows: Transaction[]) => void>();
    const onClose = vi.fn();
    render(<CsvImportModal accounts={[]} accountNames={DEFAULT_ACCOUNTS} currency="PHP" existingTransactions={existing} onImport={onImport} onClose={onClose} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('textbox'));
    await user.paste(csv);
    return { user, onImport, onClose };
  }
  const button = (name: string | RegExp) => screen.getByRole('button', { name });
  const imported = (fn: ReturnType<typeof vi.fn>) => (fn.mock.calls[0][0] as Transaction[]).map((t) => t.type);

  it('says the direction in words and imports on Yes', async () => {
    const { user, onImport, onClose } = await open(SIGNED);
    const question = screen.getByRole('group', { name: /^Rows/ });
    expect(within(question).getByText('Money out')).toBeTruthy();
    expect(within(question).getByText('Money in')).toBeTruthy();
    await user.click(button('Yes, import 2'));
    expect(imported(onImport)).toEqual(['expense', 'income']);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('imports the swapped rows after Swap', async () => {
    const { user, onImport } = await open(UNSIGNED);
    expect(screen.getByRole('alert').textContent).toMatch(/every row.*money in/i);
    await user.click(button('Swap in and out'));
    expect(screen.getAllByText('Money out')).toHaveLength(2);
    await user.click(button('Yes, import 2'));
    expect(imported(onImport)).toEqual(['expense', 'expense']);
  });

  it('imports nothing on Cancel', async () => {
    const { user, onImport, onClose } = await open(SIGNED);
    await user.click(button('Cancel'));
    expect(onImport).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('forgets the swap when the file changes', async () => {
    const { user } = await open(UNSIGNED);
    await user.click(button('Swap in and out'));
    await user.clear(screen.getByRole('textbox'));
    await user.click(screen.getByRole('textbox'));
    await user.paste(UNSIGNED);
    expect(screen.getAllByText('Money in')).toHaveLength(2);
  });

  it('shows every row, not only the first eight', async () => {
    await open(`Date,Description,Amount\n${Array.from({ length: 30 }, (_, i) => `2026-12-01,Row ${i},-5`).join('\n')}`);
    expect(screen.getByText('Row 29')).toBeTruthy();
  });

  it('starts swapped when the file was imported that way before, so it is not doubled', async () => {
    await open(UNSIGNED, saved(UNSIGNED, true));
    expect(screen.getAllByText('Duplicate')).toHaveLength(2);
    expect(screen.getByRole('status').textContent).toMatch(/swapped here/i);
    expect((button('Nothing new to import') as HTMLButtonElement).disabled).toBe(true);
  });

  it('warns when a swap would add saved rows the other way around', async () => {
    const { user } = await open(UNSIGNED, saved(UNSIGNED));
    await user.click(button('Swap in and out'));
    expect(screen.getByRole('alert').textContent).toMatch(/2 rows match entries you already have, but the other way around/i);
  });

  it('gives no false warning for a saved purchase and its refund', async () => {
    const pair = 'Date,Description,Amount\n2026-12-01,Shoes,-500\n2026-12-01,Shoes,500';
    await open(`${pair}\n2026-12-02,Lunch,-90`, saved(pair));
    expect(button('Yes, import 1')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it.each([
    ['Fund transfer', 'Fund transfer,5000\n2026-12-02,Lunch,-250\n2026-12-03,Salary,20000', ['income', 'expense', 'income']],
    ['Shoes', 'Shoes,500\n2026-12-02,Lunch,-90', ['income', 'expense']],
    ['Shoes', 'Shoes,500', ['income']]
  ])('one match the other way (%s) never turns the file around: %j', async (merchant, rows, expected) => {
    const existing = saved(`Date,Description,Amount\n2026-12-01,${merchant},${merchant === 'Shoes' ? -500 : -5000}`);
    const { user, onImport } = await open(`Date,Description,Amount\n2026-12-01,${rows}`, existing);
    expect(screen.getByRole('alert').textContent).toMatch(/1 row matches an entry you already have/i);
    await user.click(button(`Yes, import ${expected.length}`));
    expect(imported(onImport)).toEqual(expected);
  });

  it('says what to do when only some rows are wrong', async () => {
    await open('Date,Description,Type,Amount\n2026-12-01,ATM,Withdrawal,500\n2026-12-03,Fix,Reversal,-10');
    expect(screen.getByText(/if only some rows are wrong/i)).toBeTruthy();
  });

  it('asks nothing for separate columns', async () => {
    const { user, onImport } = await open(SAMPLE_GCASH_CSV);
    expect(screen.queryByRole('button', { name: 'Swap in and out' })).toBeNull();
    await user.click(button('Import 4 new entries'));
    expect(imported(onImport)).toHaveLength(4);
  });
});
