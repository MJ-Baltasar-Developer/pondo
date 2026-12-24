// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from '../src/App';
import { createStarterTransactions, DEFAULT_ENVELOPES, DEFAULT_SCHEDULED_ITEMS } from '../src/domain/defaults';
import { resetStorage } from './support/storageFakes';

const OLD_WORDS =
  /income|expense|transaction|(?<!e-)wallet|envelope|essential|daily need|saved &|kept safe|brannygoose|money river|money pulse|battery|cushion|ledger|parser|∞/i;
const RAW_DATE = /\d{4}-\d{2}/;
// Words that keep their capital anywhere in a sentence.
const NAMES = new Set(
  ('Pondo GCash Maya BPI BDO Cash CSV AI Home Calendar Charts Buckets History Helper Needs Meralco Grab Jollibee Rent ' +
    'Pets Travel Salary I Date Description Debit Credit Amount Any N ' +
    'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec January February March April June July August September October November December ' +
    'Sun Mon Tue Wed Thu Fri Sat').split(' ')
);
// Saved records keep the names people gave them.
const RECORDS = [
  ...DEFAULT_ENVELOPES.map((e) => e.name),
  ...DEFAULT_SCHEDULED_ITEMS.map((s) => s.title),
  ...createStarterTransactions('2026-12-24').map((t) => t.merchant)
];

beforeEach(() => {
  resetStorage();
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
});

afterEach(() => {
  cleanup();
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

/** A capital inside a sentence, on a word that is not a name. */
function strayCapital(text: string): boolean {
  return text
    .split(/[.!?:"(●•·]\s*/)
    .some((sentence) => sentence.replace(/^\W+/, '').split(/[\s/,)]+/).slice(1).some((word) => /^[A-Z]/.test(word) && !NAMES.has(word.replace(/\W+$/, ''))));
}

function unnamedControls(): string[] {
  const bad: string[] = [];
  for (const el of document.body.querySelectorAll<HTMLInputElement>('input, select, textarea')) {
    // A hint inside the box is not a name: it goes away while typing.
    if (!el.getAttribute('aria-label') && !el.labels?.length) bad.push(el.outerHTML);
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

const TABS = ['overview', 'calendar', 'insights', 'envelopes', 'ledger', 'helper'];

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
  for (let step = 1; step <= 4; step++) {
    check(`tour step ${step}`);
    await user.click(button(step < 4 ? 'Next' : 'Start using Pondo'));
  }
});

it('the helper reads plainly', async () => {
  const user = await open('/?tour=0&tab=helper');
  for (const name of [/Sample bill/, /Sample food/, /Sample money in/]) {
    await user.click(button(name));
    check(String(name));
  }
  for (const name of [/How am I doing/, /left for food/, /bills are coming/, /spend the most/]) {
    await user.click(button(name));
    check(String(name));
  }
});
