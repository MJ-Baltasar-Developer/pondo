// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { readMain, resetStorage, V1_RECORD, writeFallback, writeMain } from './support/storageFakes';

// What v1.0 really stored: the menu changed the label only, and new entries took the label.
const entry = V1_RECORD.transactions[0];
const LEFT_ON_YEN = { ...V1_RECORD, currency: 'JPY' };
const MIXED = {
  ...V1_RECORD,
  currency: 'JPY',
  transactions: [
    { ...entry, id: 'yen', merchant: 'Ramen', currency: 'JPY', amountMinor: 5000 },
    { ...entry, id: 'usd', merchant: 'Book', currency: 'USD', amountMinor: 1000 },
    entry
  ]
};
const NOTICE =
  'Pondo now shows these records in pesos. 2 entries typed in another currency kept their number. Please check them, and your bucket limits and bills.';
const SAVE_OLD = 'Save the old records to a file';

beforeEach(() => {
  resetStorage();
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  window.history.replaceState({}, '', '/?tour=0&tab=ledger');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function start() {
  render(
    <StrictMode>
      <App />
    </StrictMode>
  );
  return userEvent.setup();
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));
const button = (name: string) => screen.getByRole('button', { name });
const amounts = (record: any) => record.transactions.map((t: any) => [t.amountMinor, t.currency]);

describe('opening v1.0 records', () => {
  it('leaves a peso ledger exactly as it was and saves nothing', async () => {
    await writeMain(V1_RECORD);
    start();
    await screen.findByText('Palengke run');
    await settle();
    expect(JSON.stringify(await readMain())).toBe(JSON.stringify(V1_RECORD));
    expect(await readMain('previous')).toBeUndefined();
    expect(screen.queryByText(/now shows these records in pesos/)).toBeNull();
    expect(screen.queryByLabelText('Currency')).toBeNull();
  });

  it('opens a peso ledger left on dollars quietly, with the peso amounts', async () => {
    await writeMain({ ...V1_RECORD, currency: 'USD' });
    start();
    await screen.findByText('Palengke run');
    expect(document.body.textContent).toContain('₱450.50');
    await settle();
    expect(screen.queryByText(/now shows these records in pesos/)).toBeNull();
    expect(await readMain('previous')).toBeUndefined();
  });

  it('opens a peso ledger left on yen with the peso amounts, and asks once to check the limits', async () => {
    await writeMain(LEFT_ON_YEN);
    start();
    await screen.findByText(/set to yen, so please check your bucket limits and bills/);
    expect(document.body.textContent).toContain('₱450.50');
    await waitFor(async () => expect(await readMain()).toMatchObject({ currency: 'PHP' }));
    expect(amounts(await readMain())).toEqual([[45050, 'PHP']]);
    cleanup();
    start();
    await screen.findByText('Palengke run');
    await settle();
    expect(screen.queryByText(/now shows these records in pesos/)).toBeNull();
  });

  it('converts a mixed ledger once, says so, and keeps the old records', async () => {
    await writeMain(MIXED);
    const user = start();
    await screen.findByText('Ramen');
    expect(screen.getByText(NOTICE)).toBeTruthy();
    expect(document.body.textContent).toContain('₱5,000.00');
    await waitFor(async () =>
      expect(amounts(await readMain())).toEqual([[500000, 'PHP'], [1000, 'PHP'], [45050, 'PHP']])
    );
    expect(await readMain('previous')).toMatchObject({ reason: 'pesos', state: MIXED });
    expect(screen.queryByRole('button', { name: /^Undo/ })).toBeNull();
    await user.click(button('OK'));
    expect(screen.queryByText(NOTICE)).toBeNull();

    cleanup();
    start();
    await screen.findByText('Ramen');
    await settle();
    expect(amounts(await readMain())[0]).toEqual([500000, 'PHP']);
    expect(screen.queryByText(NOTICE)).toBeNull();
    expect(button(SAVE_OLD)).toBeTruthy();
  });

  it('saves the old records, unconverted, to a file', async () => {
    const blobs: Blob[] = [];
    Object.assign(URL, { createObjectURL: (b: Blob) => (blobs.push(b), 'blob:x'), revokeObjectURL: () => {} });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await writeMain(MIXED);
    const user = start();
    await screen.findByText('Ramen');
    await user.click(screen.getAllByRole('button', { name: SAVE_OLD })[0]);
    const text = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.readAsText(blobs[0]);
    });
    expect(amounts(JSON.parse(text))).toEqual(amounts(MIXED));
  });

  it('does not overwrite an undo copy that is already there', async () => {
    const kept = { reason: 'start-fresh', savedAt: '2026-12-01T00:00:00.000Z', state: MIXED };
    await writeMain(MIXED);
    await writeMain(kept, 'previous');
    const user = start();
    await screen.findByText('Ramen');
    await waitFor(async () => expect(amounts(await readMain())[0]).toEqual([500000, 'PHP']));
    expect(await readMain('previous')).toEqual(kept);

    // Bringing back an older copy converts it too.
    await user.click(button('Undo start fresh'));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog.textContent).toContain('2 entries');
    await user.click(within(dialog).getByRole('button', { name: 'Bring them back' }));
    await waitFor(async () => expect((await readMain('previous') as any).reason).toBe('undo'));
    expect(amounts(await readMain())).toEqual([[500000, 'PHP'], [1000, 'PHP'], [45050, 'PHP']]);
  });

  it('shows peso amounts when only looking at the other copy', async () => {
    await writeMain('junk');
    writeFallback(MIXED);
    const user = start();
    await user.click(await screen.findByRole('button', { name: /Look at the other copy/ }));
    await screen.findByText('Ramen');
    expect(document.body.textContent).toContain('₱5,000.00');
    expect(await readMain()).toBe('junk');
  });
});

describe('restoring an old backup', () => {
  if (!Blob.prototype.text) {
    Blob.prototype.text = function (this: Blob) {
      return new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.readAsText(this);
      });
    };
  }

  it('mentions the relabelled entries and restores them as pesos', async () => {
    await writeMain(V1_RECORD);
    const user = start();
    await screen.findByText('Palengke run');
    const file = new File([JSON.stringify(MIXED)], 'backup.json', { type: 'application/json' });
    await user.upload(screen.getByLabelText<HTMLInputElement>('Backup file'), file);
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog.textContent).toContain('2 entries in it were typed in another currency');
    await user.click(within(dialog).getByRole('button', { name: 'Restore' }));
    await waitFor(async () => expect(amounts(await readMain())[0]).toEqual([500000, 'PHP']));
  });
});

describe('bucket limits', () => {
  it.each(['/?tour=0&tab=envelopes', '/app?tour=0&tab=envelopes'])('says why "12,50" is refused on %s', async (path) => {
    window.history.replaceState({}, '', path);
    await writeMain(V1_RECORD);
    const user = start();
    await user.click(await screen.findByTitle('Edit monthly limit'));
    await user.type(screen.getByDisplayValue('10000'), '{Control>}a{/Control}12,50{Enter}');
    expect(await screen.findByText(/can't read ".*" as an amount/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /New bucket/ }));
    await user.type(screen.getByLabelText('Bucket name'), 'Pets');
    const limit = screen.getByDisplayValue('3000');
    await user.clear(limit);
    await user.type(limit, '$5');
    await user.click(screen.getByRole('button', { name: 'Create bucket' }));
    expect(await screen.findByText(/set to pesos/)).toBeTruthy();
    await settle();
    expect((await readMain())?.envelopes).toEqual(V1_RECORD.envelopes);
  });
});
