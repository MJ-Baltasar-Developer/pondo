// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from '../src/App';
import { resetStorage, V1_RECORD, writeMain } from './support/storageFakes';

beforeEach(async () => {
  resetStorage();
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  window.history.replaceState({}, '', '/?tour=0&tab=ledger');
  await writeMain(V1_RECORD);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it.each([
  ['the N key', (user: ReturnType<typeof userEvent.setup>) => user.keyboard('n')],
  ['the button', (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getAllByRole('button', { name: /Add entry/ })[0])]
])('opened with %s, the form starts at Amount and never moves the cursor later', async (_name, open) => {
  render(<App />);
  const user = userEvent.setup();
  await screen.findByRole('button', { name: 'Save a copy' });
  await open(user);
  const amount = screen.getByLabelText('Amount') as HTMLInputElement;
  expect(document.activeElement).toBe(amount);
  expect(amount.value).toBe('');
  const note = screen.getByLabelText('Merchant or note');
  await user.click(note);
  await new Promise((resolve) => setTimeout(resolve, 120));
  expect(document.activeElement).toBe(note);
});
