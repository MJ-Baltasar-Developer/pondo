import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatDay, formatMonth, formatSavedAt, matchesDay } from '../src/domain/dates';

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

  // One entry on every day of two years, so that a search cannot find too much without being seen.
  const everyDay = Array.from({ length: 730 }, (_, i) => new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10));
  const find = (query: string) => everyDay.filter((day) => matchesDay(day, query.toLowerCase()));
  const december = (year: number) => everyDay.filter((day) => day.startsWith(`${year}-12`));

  it('finds exactly the day that is typed, for every day', () => {
    for (const day of everyDay) {
      const [year, month] = formatMonth(day.slice(0, 7)).split(' ').reverse();
      const number = Number(day.slice(8));
      for (const way of [day, formatDay(day), `${month} ${number}, ${year}`, `${month} ${number} ${year}`]) {
        expect(find(way), way).toEqual([day]);
      }
      // Without a year, and with two digits or a day no longer number starts with.
      if (number > 3) expect(find(`${month} ${number}`)).toEqual(everyDay.filter((d) => d.slice(5) === day.slice(5)));
    }
  });

  it('finds a month, and what is typed so far', () => {
    for (const query of ['Dec 2026', 'December 2026', 'december 202', '2026-12']) {
      expect(find(query), query).toEqual(query === 'december 202' ? [...december(2025), ...december(2026)] : december(2026));
    }
    for (const query of ['Dec', 'Decem', 'December', 'Dec.']) expect(find(query), query).toEqual([...december(2025), ...december(2026)]);
    expect(find('Dec 20')).toEqual(['2025-12-20', '2026-12-20']);
    expect(find('Dec 2').map((day) => Number(day.slice(8)))).toEqual([2, ...Array.from({ length: 10 }, (_, i) => 20 + i), 2, ...Array.from({ length: 10 }, (_, i) => 20 + i)]);
    expect(find('Dec 2,')).toEqual(['2025-12-02', '2026-12-02']);
    expect(find('Dec 2, 2026')).toEqual(['2026-12-02']);
    expect(find('Sept 5')).toEqual(['2025-09-05', '2026-09-05']);
  });

  it('finds nothing for other words, and unreadable dates only as they are', () => {
    for (const query of ['maya', 'groceries', 'dec abc', 'dec 32', 'december 1999', 'de']) expect(find(query), query).toEqual([]);
    expect(matchesDay('soon', 'soon')).toBe(true);
    expect(matchesDay('soon', 'dec')).toBe(false);
  });

  it('shows the time something was saved', () => {
    expect(formatSavedAt(new Date(2026, 11, 24, 20, 5).toISOString())).toBe('Dec 24, 2026, 8:05 PM');
    expect(formatSavedAt(new Date(2026, 11, 24, 0, 30).toISOString())).toBe('Dec 24, 2026, 12:30 AM');
    expect(formatSavedAt(new Date(2026, 11, 24, 12, 0).toISOString())).toBe('Dec 24, 2026, 12:00 PM');
  });
});
