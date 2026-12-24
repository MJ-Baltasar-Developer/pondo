import { afterEach, describe, expect, it, vi } from 'vitest';
import { dateSearchText, formatDay, formatMonth, formatSavedAt } from '../src/domain/dates';

afterEach(() => vi.unstubAllEnvs());

describe('readable dates', () => {
  it('shows days, including the ends of months and years', () => {
    expect(formatDay('2026-12-24')).toBe('Dec 24, 2026');
    expect(formatDay('2026-01-01')).toBe('Jan 1, 2026');
    expect(formatDay('2028-02-29')).toBe('Feb 29, 2028');
    expect(formatDay('2026-12-31')).toBe('Dec 31, 2026');
  });

  it.each(['America/Los_Angeles', 'Asia/Manila'])('keeps the day in %s', (zone) => {
    vi.stubEnv('TZ', zone);
    expect(formatDay('2026-03-01')).toBe('Mar 1, 2026');
    expect(formatMonth('2026-03')).toBe('March 2026');
  });

  it('shows unreadable text as it is', () => {
    for (const text of ['', '2026-13-01', '2026-12-00', '2026-12-32', '12/24/2026', 'soon']) {
      expect(formatDay(text)).toBe(text);
    }
    for (const text of ['', '2026-00', '2026-13', 'soon']) expect(formatMonth(text)).toBe(text);
    expect(formatSavedAt('soon')).toBe('soon');
  });

  it('lists every way to search for a day', () => {
    for (const way of ['2026-12-24', 'dec 24, 2026', 'december 24, 2026', 'dec 2026', 'december 2026']) {
      expect(dateSearchText('2026-12-24').toLowerCase()).toContain(way);
    }
    expect(dateSearchText('soon')).toBe('soon');
  });

  it('shows the time something was saved', () => {
    expect(formatSavedAt(new Date(2026, 11, 24, 20, 5).toISOString())).toBe('Dec 24, 2026, 8:05 PM');
    expect(formatSavedAt(new Date(2026, 11, 24, 0, 30).toISOString())).toBe('Dec 24, 2026, 12:30 AM');
    expect(formatSavedAt(new Date(2026, 11, 24, 12, 0).toISOString())).toBe('Dec 24, 2026, 12:00 PM');
  });
});
