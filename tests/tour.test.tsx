// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { readMain, resetStorage, V1_RECORD, writeMain } from './support/storageFakes';

// jsdom draws nothing, so every element gets a size. `hidden` names what is not on the screen.
let hidden: string[] = [];
beforeEach(() => {
  resetStorage();
  hidden = [];
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const size = hidden.includes(this.dataset.tour ?? '') ? 0 : 40;
    return { top: 10, left: 10, width: size, height: size, bottom: 50, right: 50, x: 10, y: 10, toJSON: () => ({}) };
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const note = () => screen.getByRole('dialog', { name: 'Guided tour' });
const title = () => within(note()).getByRole('heading').textContent;
const inNote = (name: string) => within(note()).queryByRole('button', { name });
const target = (name: string) => [...document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)].find((el) => !el.closest('[inert]'))!;
const page = () => document.querySelector('.ios-dock-btn.active')?.textContent;

async function start(path = '/app') {
  window.history.replaceState({}, '', path);
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole('dialog', { name: 'Guided tour' });
  return user;
}

const TAPS: Record<string, string> = {
  'Tell Pondo where your money is': 'add-account',
  'Write down money in or out': 'add-entry',
  'Bills and paydays': 'open-calendar',
  'Where did the money go?': 'open-insights',
  'Set limits': 'open-envelopes',
  'Everything you added': 'open-ledger'
};

/** One step on, the way a person does it. Returns the title it left. */
async function forward(user: ReturnType<typeof userEvent.setup>) {
  const was = title()!;
  if (TAPS[was]) {
    expect(inNote('Next')).toBeNull();
    await user.click(target(TAPS[was]));
  } else await user.click(inNote('Next')!);
  await waitFor(() => expect(title()).not.toBe(was));
  return was;
}

const ALL = [
  'This is what you have', 'Tell Pondo where your money is', 'Add an account', 'Write down money in or out', 'Add an entry',
  'Bills and paydays', 'Calendar', 'Where did the money go?', 'Charts', 'Set limits', 'Buckets', 'Everything you added', 'History'
];

describe.each(['/app', '/'])('the first tour on %s', (path) => {
  it('goes through every page by the real buttons, saves nothing and ends on Home', async () => {
    await writeMain(V1_RECORD);
    const user = await start(path);
    const seen: string[] = [];
    while (title() !== 'You are ready') seen.push(await forward(user));
    expect(seen).toEqual(ALL);
    expect(document.querySelector('.sheet-card')).toBeNull();
    await user.click(inNote('Start using Pondo')!);
    expect(screen.queryByRole('dialog', { name: 'Guided tour' })).toBeNull();
    expect(page()).toBe('Home');
    expect(localStorage.getItem('pondo-tutorial-done-v1')).toBe('true');
    expect(await readMain()).toEqual(V1_RECORD);
  });
});

it('every step but the last points at something that is really there', async () => {
  const user = await start();
  while (title() !== 'You are ready') {
    await waitFor(() => expect(document.querySelector('.tour-ring'), title()!).not.toBeNull());
    await forward(user);
  }
  expect(document.querySelector('.tour-ring')).toBeNull();
});

it('cannot save or type in a form it opened, and closes it', async () => {
  const user = await start();
  while (title() !== 'Add an entry') await forward(user);
  await waitFor(() => expect(document.activeElement).toBe(note()));
  const save = screen.getByRole('button', { name: 'Save entry' });
  fireEvent.click(save);
  expect(screen.queryByText('Enter a short merchant or note.')).toBeNull();
  const amount = screen.getByLabelText('Amount') as HTMLInputElement;
  amount.focus();
  await user.keyboard('5');
  expect(amount.value).toBe('');
  await user.click(inNote('Back')!);
  expect(screen.queryByRole('dialog', { name: 'Add entry' })).toBeNull();
});

it('other buttons do nothing while it is open', async () => {
  await start();
  fireEvent.click(target('open-envelopes'));
  expect(page()).toBe('Home');
});

it.each([0, 3, 4, 8, 12])('Skip and Escape work at step %i', async (steps) => {
  for (const how of ['Skip', 'Escape']) {
    localStorage.removeItem('pondo-tutorial-done-v1');
    const user = await start();
    for (let i = 0; i < steps; i++) await forward(user);
    if (how === 'Skip') await user.click(inNote('Skip')!);
    else await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Guided tour' })).toBeNull();
    expect(document.querySelector('.sheet-card')).toBeNull();
    expect(page()).toBe('Home');
    cleanup();
  }
});

it('Back shows every earlier step again', async () => {
  const user = await start();
  while (title() !== 'You are ready') await forward(user);
  for (const expected of [...ALL].reverse()) {
    await user.click(inNote('Back')!);
    expect(title()).toBe(expected);
    await waitFor(() => expect(document.querySelector('.tour-ring'), expected).not.toBeNull());
  }
});

it('a missing button never traps anyone', async () => {
  hidden = ['add-account'];
  const user = await start();
  await user.click(inNote('Next')!);
  expect(title()).toBe('Tell Pondo where your money is');
  await waitFor(() => expect(inNote('Next')).not.toBeNull(), { timeout: 2000 });
  await user.click(inNote('Next')!);
  expect(title()).toBe('Add an account');
});

it('can be done with the keyboard alone', async () => {
  const user = await start();
  while (title() !== 'You are ready') {
    const was = title()!;
    const wanted = TAPS[was] ? target(TAPS[was]) : inNote('Next')!;
    for (let i = 0; i < 4 && document.activeElement !== wanted; i++) await user.tab();
    expect(document.activeElement, was).toBe(wanted);
    await user.keyboard('{Enter}');
    await waitFor(() => expect(title()).not.toBe(was));
  }
});

it('opens by itself only once', async () => {
  localStorage.setItem('pondo-tutorial-done-v1', 'true');
  window.history.replaceState({}, '', '/app');
  render(<App />);
  await screen.findByRole('button', { name: 'Guided tour' });
  expect(screen.queryByRole('dialog')).toBeNull();
});
