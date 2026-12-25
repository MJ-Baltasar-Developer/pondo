// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from '../src/App';
import { LocalHelperView } from '../src/components/LocalHelperView';
import { computeLedgerSummary } from '../src/domain/ledger';
import { createStarterTransactions, DEFAULT_ENVELOPES, DEFAULT_SCHEDULED_ITEMS } from '../src/domain/defaults';
import { breakIndexedDb, breakLocalStorageWrites, resetStorage, V1_RECORD, withMerchant, writeFallback, writeMain } from './support/storageFakes';

const phone = vi.hoisted(() => ({ native: false, refuses: false, size: 0 }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => phone.native } }));
vi.mock('@capacitor/filesystem', () => ({
  Directory: { Documents: 'DOCUMENTS' },
  Encoding: { UTF8: 'utf8' },
  Filesystem: {
    writeFile: async ({ data }: { data: string }) => {
      if (phone.refuses) throw new Error('denied');
      phone.size = new TextEncoder().encode(data).length;
    },
    stat: async () => ({ size: phone.size })
  }
}));

const OLD_WORDS =
  /income|expense|transaction|(?<!e-)wallet|envelope|essential|daily need|saved &|kept safe|brannygoose|money river|money pulse|battery|cushion|ledger|parser|\blog(ged)?\b|\bsaved this month|\d% saved|^saved$|∞/i;
// The name of a saved file has a raw date on purpose.
const RAW_DATE = /(?<!pondo-backup-)\d{4}-\d{2}/;
// Labels that stay out of sight: these controls have no room for one, or are never shown.
const HIDDEN_LABELS = /^(Monthly limit for .+|Backup file)$/;
// Words that keep their capital anywhere in a sentence.
const NAMES = new Set(
  ('Pondo GCash Maya MariBank BPI BDO Metrobank Cash Accounts CSV AI Home Calendar Charts Buckets History Helper Needs Meralco Grab Jollibee Rent ' +
    'Pets Travel Salary I OK AM PM Documents Date Description Debit Credit Amount Any N ' +
    'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec January February March April June July August September October November December ' +
    'Sun Mon Tue Wed Thu Fri Sat Philippine').split(' ')
);
// Saved records keep the names people gave them.
const RECORDS = [
  'Palengke run',
  ...DEFAULT_ENVELOPES.map((e) => e.name),
  ...DEFAULT_SCHEDULED_ITEMS.map((s) => s.title),
  ...createStarterTransactions('2026-12-24').map((t) => t.merchant)
];

beforeEach(() => {
  resetStorage();
  Object.assign(phone, { native: false, refuses: false });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function texts(): string[] {
  const found: string[] = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    // The bank's own text: what is in the box, and the names read from it.
    if (walker.currentNode.parentElement?.closest('textarea, .import-row strong')) continue;
    found.push(walker.currentNode.textContent ?? '');
  }
  for (const el of document.body.querySelectorAll('*')) {
    for (const name of ['aria-label', 'title', 'placeholder', 'alt']) found.push(el.getAttribute(name) ?? '');
  }
  return found
    .map((text) => RECORDS.reduce((rest, record) => rest.replaceAll(record, ''), text).trim())
    .filter(Boolean);
}

/** A word in capitals, or a capital inside a sentence, on a word that is not a name. */
function strayCapital(text: string): boolean {
  if ((text.match(/\b[A-Z]{2,}\b/g) ?? []).some((word) => !NAMES.has(word))) return true;
  return text
    .split(/[.!?:"(●•·]\s*/)
    .some((sentence) => sentence.replace(/^\W+/, '').split(/[\s/,)]+/).slice(1).some((word) => /^[A-Z]/.test(word) && !NAMES.has(word.replace(/\W+$/, ''))));
}

function unnamedControls(): string[] {
  const bad: string[] = [];
  for (const el of document.body.querySelectorAll<HTMLInputElement>('input, select, textarea')) {
    // A hint inside the box is not a name: it goes away while typing.
    const seen = [...(el.labels ?? [])].some((label) => {
      const words = label.cloneNode(true) as HTMLElement;
      words.querySelectorAll('input, select, textarea, button').forEach((control) => control.remove());
      return /\p{L}/u.test(words.textContent ?? '');
    });
    if (!seen && !HIDDEN_LABELS.test(el.getAttribute('aria-label') ?? '')) bad.push(el.outerHTML);
  }
  for (const el of document.body.querySelectorAll('button')) {
    const name = el.getAttribute('aria-label') ?? el.textContent ?? '';
    if (!/[\p{L}\p{N}]/u.test(name) || name.includes('#')) bad.push(el.outerHTML);
  }
  return bad;
}

function check(where: string) {
  const all = texts();
  expect({
    where,
    oldWords: all.filter((t) => OLD_WORDS.test(t)),
    rawDates: all.filter((t) => RAW_DATE.test(t)),
    capitals: all.filter(strayCapital),
    unnamed: unnamedControls()
  }).toEqual({ where, oldWords: [], rawDates: [], capitals: [], unnamed: [] });
}

async function open(path: string) {
  window.history.replaceState({}, '', path);
  render(
    <StrictMode>
      <App />
    </StrictMode>
  );
  await screen.findAllByRole('button', { name: /Add entry/ });
  return userEvent.setup();
}
const button = (name: string | RegExp) => screen.getAllByRole('button', { name })[0];

const TABS = ['overview', 'accounts', 'calendar', 'insights', 'envelopes', 'ledger', 'helper'];

it.each(['/', '/app'].flatMap((route) => TABS.map((tab) => `${route}?tour=0&tab=${tab}`)))('%s reads plainly', async (path) => {
  await open(path);
  check(path);
});

it('the entry form reads plainly', async () => {
  const user = await open('/?tour=0&tab=ledger');
  await user.click(button(/Add entry/));
  check('entry form, money out');
  await user.click(button(/Money in/));
  check('entry form, money in');
});

it('the bucket forms read plainly', async () => {
  const user = await open('/?tour=0&tab=envelopes');
  await user.click(button(/New bucket/));
  await user.click(screen.getAllByTitle('Edit monthly limit')[0]);
  check('bucket forms');
  await user.click(button('Create bucket'));
  check('after creating a bucket');
});

it('the bill form reads plainly', async () => {
  const user = await open('/?tour=0&tab=calendar');
  await user.click(button(/Schedule a bill/));
  check('bill form');
  await user.click(button('Payday'));
  check('payday form');
  await user.click(button('15'));
  check('a day with a payday');
});

it('the statement import reads plainly', async () => {
  const user = await open('/?tour=0&tab=ledger');
  await user.click(button(/Import a bank/));
  check('empty import');
  await user.click(button(/sample GCash/));
  check('import with rows');
});

it('the questions read plainly', async () => {
  const user = await open('/?tour=0&tab=ledger');
  for (const name of ['Try sample data', 'Start fresh']) {
    await user.click(button(name));
    check(name);
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name }));
    check(`after ${name}`);
  }
});

it('the guided tour reads plainly', async () => {
  const user = await open('/?tour=0&tab=overview');
  await user.click(button(/Guided tour/));
  const tour = () => within(screen.getByRole('dialog', { name: 'Guided tour' }));
  // Time runs fast, so that the tour does not wait long for them.
  let now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => (now += 1000));
  // Nothing has a size here, so no button is found and every step offers "Next". The steps themselves are in tour.test.tsx.
  while (!tour().queryByRole('button', { name: 'Start using Pondo' })) {
    check(`tour: ${tour().getByRole('heading').textContent}`);
    await user.click(await tour().findByRole('button', { name: 'Next' }));
  }
  check('tour: the end');
});

/** Helper is closed in the app for now, so it is opened directly. */
function openHelper() {
  const transactions = createStarterTransactions('2026-12-24');
  render(<LocalHelperView todayIso="2026-12-24" summary={computeLedgerSummary(transactions, DEFAULT_ENVELOPES, '2026-12')} scheduledItems={DEFAULT_SCHEDULED_ITEMS} transactions={transactions} onAddParsedTransaction={() => {}} />);
  return userEvent.setup();
}

it('the helper reads plainly', async () => {
  const user = openHelper();
  for (const name of [/Sample bill/, /Sample food/, /Sample money in/]) {
    await user.click(button(name));
    check(String(name));
  }
  for (const name of [/How am I doing/, /left for food/, /bills are coming/, /spend the most/]) {
    await user.click(button(name));
    check(String(name));
  }
});

/** Opens the app on records that may not load, so without waiting for a button. */
function openOn(path = '/?tour=0&tab=ledger') {
  window.history.replaceState({}, '', path);
  render(<App />);
  return userEvent.setup();
}
const pickFile = async (user: ReturnType<typeof userEvent.setup>, content: unknown) => {
  const text = typeof content === 'string' ? content : JSON.stringify(content);
  // jsdom files have no text().
  const file = Object.assign(new File([text], 'copy.json', { type: 'application/json' }), { text: async () => text });
  await user.upload(screen.getByLabelText('Backup file'), file);
};

it('the screens for records that do not open read plainly', async () => {
  await writeMain('garbled');
  writeFallback(V1_RECORD);
  const user = openOn();
  await screen.findByRole('button', { name: /Look at the other copy/ });
  check('one copy is damaged');
  await pickFile(user, 'not a copy');
  await screen.findByRole('alert');
  check('a wrong file on the problem screen');
  await user.click(button(/Look at the other copy/));
  await screen.findByText(/You are looking at the other copy/);
  check('looking at the other copy');
});

it('the choice between two copies reads plainly', async () => {
  await writeMain(withMerchant('main'));
  writeFallback({ ...withMerchant('other'), savedAt: '2026-12-24T12:00:00.000Z' });
  openOn();
  await screen.findByRole('heading', { name: /Which copy/ });
  check('two copies');
});

it('the restore and undo questions read plainly', async () => {
  await writeMain(V1_RECORD);
  const user = openOn();
  await screen.findByText('Palengke run');
  for (const [name, content] of Object.entries({
    'not a copy': 'nonsense',
    'no entries': { ...V1_RECORD, transactions: undefined },
    'a broken bill': { ...V1_RECORD, scheduledItems: [{}] },
    'a broken bucket': { ...V1_RECORD, envelopes: [{}] },
    'a broken entry': { ...V1_RECORD, transactions: [{}] }
  })) {
    await pickFile(user, content);
    await screen.findByRole('alert');
    check(name);
  }
  await pickFile(user, { ...V1_RECORD, exportedAt: '2026-12-24T12:00:00.000Z' });
  const dialog = await screen.findByRole('alertdialog');
  check('restore question');
  await user.click(within(dialog).getByRole('button', { name: 'Restore' }));
  await user.click(await screen.findByRole('button', { name: 'Undo restore' }));
  check('undo question');
});

it.each([[false, /Saved in your phone/], [true, /copy was not saved/]])('the message after saving a copy reads plainly, refused: %s', async (refuses, message) => {
  Object.assign(phone, { native: true, refuses });
  const user = await open('/?tour=0&tab=ledger');
  await user.click(button('Save a copy'));
  await screen.findByText(message);
  check(String(message));
});

it('the messages about changes that were not saved read plainly', async () => {
  await writeMain(V1_RECORD);
  const user = openOn();
  await screen.findByText('Palengke run');
  await writeMain({ ...withMerchant('another tab'), rev: 1 });
  await user.click(button('Delete Palengke run'));
  await screen.findByText(/Reload to see them/);
  check('changed in another tab');
  cleanup();
  resetStorage();
  await writeMain(V1_RECORD);
  const again = openOn();
  await screen.findByText('Palengke run');
  breakIndexedDb();
  breakLocalStorageWrites();
  await again.click(button('Delete Palengke run'));
  await screen.findByText(/last change was not saved/);
  check('not saved, with an empty History');
});

it('the pesos message reads plainly', async () => {
  await writeMain({ ...V1_RECORD, currency: 'JPY' });
  openOn();
  await screen.findByText(/now shows these records in pesos/);
  check('pesos message');
});

it('the form errors read plainly', async () => {
  const user = await open('/?tour=0&tab=calendar');
  await user.click(button(/Schedule a bill/));
  await user.type(screen.getByLabelText('Name'), 'Rent');
  for (const amount of ['0', '12,50', '$5', '99999999999999999999']) {
    await user.clear(screen.getByLabelText('Amount'));
    await user.type(screen.getByLabelText('Amount'), amount);
    await user.click(button(/Save for day/));
    check(`bill of ${amount}`);
  }
  await user.clear(screen.getByLabelText('Amount'));
  await user.click(button(/Save for day/));
  check('bill without an amount');
  await user.click(button(/^\s*Add entry/));
  await user.click(button('Save entry'));
  check('entry without an amount');
  await user.type(within(screen.getByRole('dialog')).getByLabelText('Amount'), '5');
  await user.click(button('Save entry'));
  check('entry without a name');
});

it.each([
  ['Description,Amount\nLunch,-5', 'no date'],
  ['Date,Description\n2026-12-01,Lunch', 'no amount'],
  ['Date,Description,Amount,Currency\n2026-12-01,Lunch,-5,USD', 'other money'],
  ['Date,Description,Amount\n2026-12-01,Lunch,-5\n2026-12-02,Pay,9\nsoon,Bad,1', 'asks in or out']
])('the statement import reads plainly for %j', async (csv, where) => {
  const user = await open('/?tour=0&tab=ledger');
  await user.click(button(/Import a bank/));
  await user.click(screen.getByLabelText('CSV text'));
  await user.paste(csv);
  check(where);
});

it('the helper with a local AI reads plainly', async () => {
  vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => ({ models: [{ name: 'model-1' }] }) }));
  openHelper();
  await screen.findByText('Local AI ready');
  check('local AI');
});

it.each(['overview', 'insights', 'helper'])('%s reads plainly with no records', async (tab) => {
  await writeMain({ ...V1_RECORD, transactions: [] });
  openOn(`/?tour=0&tab=${tab}`);
  await screen.findAllByRole('button', { name: /Add entry/ });
  check(`${tab}, no records`);
});

it('the download page uses no old words or raw dates', () => {
  const page = readFileSync('landing/index.html', 'utf8').replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, '\n');
  const lines = page.split('\n').filter((line) => OLD_WORDS.test(line) || RAW_DATE.test(line) || /Save a Copy|Restore a Copy/.test(line));
  expect(lines).toEqual([]);
});
