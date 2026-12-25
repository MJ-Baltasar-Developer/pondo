// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from '../src/App';
import { resetStorage } from './support/storageFakes';

beforeEach(() => {
  resetStorage();
  localStorage.removeItem('pondo-tutorial-done-v1');
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const page = () =>
  within(screen.getByRole('navigation', { name: 'Mobile navigation' }))
    .getAllByRole('button')
    .find((b) => b.classList.contains('active'))?.textContent;

it.each(['Start using Pondo', 'Skip', 'Skip the tour'])('the first tour leaves you on Home after "%s"', async (close) => {
  window.history.replaceState({}, '', '/app');
  const user = userEvent.setup();
  render(<App />);
  const tour = within(await screen.findByRole('dialog', { name: 'Guided tour' }));
  for (let i = 0; i < 3; i++) await user.click(tour.getByRole('button', { name: 'Next' }));
  expect(page()).toBe('History');
  await user.click(tour.getByRole('button', { name: close }));
  expect(screen.queryByRole('dialog', { name: 'Guided tour' })).toBeNull();
  expect(page()).toBe('Home');
});
