// @vitest-environment jsdom
// Pondo inside the Android app: saving, picking files and the offline cache (docs/roxas/tasks/07-android-backup.md).
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { setUpOfflineCache } from '../src/offlineCache';
import { breakIndexedDb, breakLocalStorageWrites, resetStorage, V1_RECORD, writeMain } from './support/storageFakes';

const phone = vi.hoisted(() => ({
  native: true,
  files: new Map<string, string>(),
  writeFile: vi.fn(),
  stat: vi.fn()
}));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => phone.native } }));
vi.mock('@capacitor/filesystem', () => ({
  Directory: { Documents: 'DOCUMENTS' },
  Encoding: { UTF8: 'utf8' },
  Filesystem: { writeFile: phone.writeFile, stat: phone.stat }
}));

const downloads: string[] = [];

beforeEach(async () => {
  resetStorage();
  phone.native = true;
  phone.files.clear();
  phone.writeFile.mockReset().mockImplementation(async ({ path, data }) => {
    phone.files.set(path, data);
    return { uri: `file:///storage/emulated/0/Documents/${path}` };
  });
  phone.stat.mockReset().mockImplementation(async ({ path }) => ({ size: new TextEncoder().encode(phone.files.get(path)).length }));
  downloads.length = 0;
  Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push(this.download);
  });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  window.history.replaceState({}, '', '/?tour=0&tab=ledger');
  await writeMain({ ...V1_RECORD, transactions: [{ ...V1_RECORD.transactions[0], merchant: 'Piña ₱' }] });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function saveACopy() {
  render(<App />);
  const user = userEvent.setup();
  await screen.findByText('Piña ₱');
  await user.click(screen.getByRole('button', { name: 'Save a copy' }));
  return user;
}

describe('Save a Copy in the Android app', () => {
  it('writes a whole backup to Documents and says where it is', async () => {
    const user = await saveACopy();
    const notice = await screen.findByText(/Saved in your phone's Documents folder/);
    const [[path, text]] = [...phone.files];
    expect(path).toMatch(/^pondo-backup-\d{4}-\d{2}-\d{2}-\d{6}\.json$/);
    expect(notice.textContent).toContain(path);
    expect(JSON.parse(text).transactions[0].merchant).toBe('Piña ₱');
    expect(phone.writeFile.mock.calls[0][0]).toMatchObject({ directory: 'DOCUMENTS', encoding: 'utf8' });
    expect(downloads).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.queryByText(/Documents folder/)).toBeNull();
  });

  it.each([
    ['the phone refuses', () => phone.writeFile.mockRejectedValue(new Error('denied'))],
    ['the file is not there afterwards', () => phone.stat.mockRejectedValue(new Error('missing'))],
    ['only part of it was written', () => phone.stat.mockResolvedValue({ size: 10 })]
  ])('says it was not saved when %s', async (_name, breakIt) => {
    breakIt();
    await saveACopy();
    expect((await screen.findByText(/was not saved/)).closest('[role=alert]')?.textContent).toMatch(/Do not uninstall/);
    expect(screen.queryByText(/^Saved in/)).toBeNull();
  });

  it('never hides that a later change was not saved', async () => {
    const user = await saveACopy();
    await screen.findByText(/Saved in your phone's Documents folder/);
    breakIndexedDb();
    breakLocalStorageWrites();
    await user.click(screen.getByRole('button', { name: 'Delete Piña ₱' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/last change was not saved/);
    expect(screen.getByText(/Saved in your phone's Documents folder/)).toBeTruthy();
  });

  it('downloads the file as before in a browser', async () => {
    phone.native = false;
    await saveACopy();
    await waitFor(() => expect(downloads).toHaveLength(1));
    expect(downloads[0]).toMatch(/^pondo-backup-\d{4}-\d{2}-\d{2}\.json$/);
    expect(phone.writeFile).not.toHaveBeenCalled();
    expect(screen.queryByText(/Documents folder/)).toBeNull();
  });
});

describe('picking files', () => {
  // Android greys out files whose type it does not know, and often does not know .json or .csv.
  it.each([[true, false], [false, true]])('in the app: %s, limited to known types: %s', async (native, limited) => {
    phone.native = native;
    render(<App />);
    await screen.findByText('Piña ₱');
    expect(screen.getByLabelText('Backup file').hasAttribute('accept')).toBe(limited);
    await userEvent.setup().click(screen.getByRole('button', { name: /Import a bank/ }));
    expect(screen.getByLabelText(/Choose CSV file/).hasAttribute('accept')).toBe(limited);
  });
});

describe('the offline cache', () => {
  const register = vi.fn(async () => {});
  const unregister = vi.fn(async () => true);
  const remove = vi.fn(async () => true);

  beforeEach(() => {
    [register, unregister, remove].forEach((f) => f.mockClear());
    vi.stubGlobal('navigator', { serviceWorker: { register, getRegistrations: async () => [{ unregister }] } });
    vi.stubGlobal('caches', { keys: async () => ['pondo-v3', 'pondo-v4', 'other'], delete: remove });
  });

  it('is removed in the app, because the files are already in it', async () => {
    await setUpOfflineCache();
    expect(register).not.toHaveBeenCalled();
    expect(unregister).toHaveBeenCalledOnce();
    expect(remove.mock.calls).toEqual([['pondo-v3'], ['pondo-v4']]);
  });

  it('is used in a browser', async () => {
    phone.native = false;
    await setUpOfflineCache();
    expect(register).toHaveBeenCalledWith('/sw.js');
    expect(unregister).not.toHaveBeenCalled();
  });
});
