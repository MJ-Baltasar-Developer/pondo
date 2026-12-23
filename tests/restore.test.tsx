// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { DEFAULT_SCHEDULED_ITEMS } from '../src/domain/defaults';
import { breakIndexedDb, readMain, resetStorage, V1_RECORD, withMerchant, writeFallback, writeMain } from './support/storageFakes';

const RECORD = { ...V1_RECORD, scheduledItems: DEFAULT_SCHEDULED_ITEMS.slice(0, 2) };
const FILE = { ...withMerchant('From the file'), currency: 'USD', exportedAt: '2026-11-30T08:00:00.000Z' };
const file = (value: unknown) => new File([typeof value === 'string' ? value : JSON.stringify(value)], 'backup.json', { type: 'application/json' });

// jsdom's files cannot be read with text().
if (!Blob.prototype.text) {
  Blob.prototype.text = function (this: Blob) {
    return new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.readAsText(this);
    });
  };
}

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

async function startWithRecords() {
  await writeMain(RECORD);
  const user = start();
  await screen.findByText('Palengke run');
  return user;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));
const picker = () => screen.getByLabelText<HTMLInputElement>('Backup file');
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const dialog = () => screen.findByRole('alertdialog');
const inDialog = async (name: string) => within(await dialog()).getByRole('button', { name });

async function stored() {
  const { rev: _rev, savedAt: _savedAt, ...state } = (await readMain())!;
  return state;
}

describe('restoring a saved copy', () => {
  it('says what the file holds and changes nothing until confirmed, even picking it twice', async () => {
    const user = await startWithRecords();
    for (let i = 0; i < 2; i++) {
      await user.upload(picker(), file(FILE));
      const text = (await dialog()).textContent;
      expect(text).toContain('holds 1 entry and no scheduled bills');
      expect(text).toContain(new Date(FILE.exportedAt).toLocaleString());
      expect(text).toContain('replaces the 1 entry here now');
      expect(text).toContain('none will be kept');
      await user.click(await inDialog('Cancel'));
    }
    await settle();
    expect(await readMain()).toEqual(RECORD);
  });

  it('replaces everything, uses the file currency, and can be undone', async () => {
    const user = await startWithRecords();
    await user.upload(picker(), file(FILE));
    await user.click(await inDialog('Restore'));
    expect(await screen.findByText('From the file')).toBeTruthy();
    await waitFor(async () => expect(await stored()).toMatchObject({ currency: 'USD', scheduledItems: [] }));
    expect(screen.getByLabelText<HTMLSelectElement>('Currency').value).toBe('USD');

    await user.click(button('Undo Restore'));
    await user.click(await inDialog('Bring them back'));
    await waitFor(async () => expect(await stored()).toEqual(RECORD));
    expect(screen.getByLabelText<HTMLSelectElement>('Currency').value).toBe('PHP');
  });

  it.each([
    ['not a backup', 'hello', /not a Pondo backup/],
    ['a wrong amount', { ...FILE, transactions: [{ ...FILE.transactions[0], amountMinor: 'lots' }] }, /Entry 1 has an amount/]
  ])('refuses %s and changes nothing', async (_name, value, expected) => {
    const user = await startWithRecords();
    await user.upload(picker(), file(value));
    expect((await screen.findByRole('alert')).textContent).toMatch(expected);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await settle();
    expect(await readMain()).toEqual(RECORD);
  });

  it('gives identical records after Save a Copy then Restore', async () => {
    const blobs: Blob[] = [];
    Object.assign(URL, { createObjectURL: (b: Blob) => (blobs.push(b), 'blob:x'), revokeObjectURL: () => {} });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const user = await startWithRecords();
    await user.click(button('Save a Copy'));
    await user.click(button('Start Fresh'));
    await user.click(await inDialog('Start Fresh'));
    await user.upload(picker(), new File([await blobs[0].text()], 'copy.json', { type: 'application/json' }));
    await user.click(await inDialog('Restore'));
    await waitFor(async () => expect(await stored()).toEqual(RECORD));
  });
});

describe('restoring from the problem screen', () => {
  const offer = () => screen.queryByRole('button', { name: 'Restore a saved copy' });

  it('works when both copies are damaged', async () => {
    await writeMain('junk');
    writeFallback('{junk');
    const user = start();
    await screen.findByRole('button', { name: 'Restore a saved copy' });
    await user.upload(picker(), file(FILE));
    expect((await dialog()).textContent).toContain('set aside, not deleted');
    await user.click(await inDialog('Restore'));
    expect(await screen.findByText('From the file')).toBeTruthy();
    expect(await readMain('damaged')).toBe('junk');
  });

  it('keeps the readable copy behind Undo', async () => {
    await writeMain('junk');
    writeFallback(withMerchant('other copy entry'));
    const user = start();
    await screen.findByRole('button', { name: 'Restore a saved copy' });
    await user.upload(picker(), file(FILE));
    await user.click(await inDialog('Restore'));
    await user.click(await screen.findByRole('button', { name: 'Undo Restore' }));
    await user.click(await inDialog('Bring them back'));
    expect(await screen.findByText('other copy entry')).toBeTruthy();
  });

  it('shows why a bad file is refused', async () => {
    await writeMain('junk');
    const user = start();
    await screen.findByRole('button', { name: 'Restore a saved copy' });
    await user.upload(picker(), file('nope'));
    expect((await screen.findByRole('alert')).textContent).toMatch(/not a Pondo backup/);
    expect(await readMain()).toBe('junk');
  });

  it('is not offered when a place could not be read', async () => {
    writeFallback('{junk');
    breakIndexedDb();
    start();
    await screen.findByRole('button', { name: 'Retry' });
    expect(offer()).toBeNull();
  });
});
