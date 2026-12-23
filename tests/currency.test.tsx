// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { readMain, resetStorage, V1_RECORD, writeMain } from './support/storageFakes';

beforeEach(() => {
  resetStorage();
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function start(path: string) {
  window.history.replaceState({}, '', path);
  render(
    <StrictMode>
      <App />
    </StrictMode>
  );
  return userEvent.setup();
}

describe('editing a limit', () => {
  it.each<[number, string]>([
    [1050, '10.50'],
    [1000000, '10000'],
    [5, '0.05']
  ])('keeps a limit of %i when saved unchanged', async (limit, shown) => {
    const record = { ...V1_RECORD, envelopes: [{ ...V1_RECORD.envelopes[0], monthlyLimitMinor: limit }] };
    await writeMain(record);
    const user = start('/?tour=0&tab=envelopes');
    await user.click(await screen.findByTitle('Edit monthly limit'));
    const box = screen.getByDisplayValue(shown);
    await user.type(box, '{Enter}');
    await screen.findByTitle('Edit monthly limit');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect((await readMain())?.envelopes).toEqual(record.envelopes);
  });
});
