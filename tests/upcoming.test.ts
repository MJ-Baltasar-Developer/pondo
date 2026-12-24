import { describe, expect, it } from 'vitest';
import type { ScheduledItem, Transaction } from '../src/domain/types';
import { comingUp } from '../src/domain/upcoming';

const bill = (title: string, dueDay: number, type: ScheduledItem['type'] = 'expense'): ScheduledItem => ({
  id: `${title}-${dueDay}-${type}`, title, dueDay, type, amountMinor: 100000, envelopeId: 'bills', account: 'GCash', recurring: true
});
const added = (item: ScheduledItem, date: string): Transaction => ({
  id: `tx-${item.id}-${date}`, date, type: item.type, amountMinor: item.amountMinor, currency: 'PHP',
  envelopeId: item.envelopeId, account: item.account, merchant: item.title, createdAt: '2026-01-01T00:00:00.000Z'
});
const dates = (items: ScheduledItem[], entries: Transaction[], today: string) =>
  comingUp(items, entries, today).map((n) => `${n.date} ${n.item.title}`);

describe('comingUp', () => {
  it('does not offer a bill whose day has passed', () => {
    expect(dates([bill('Meralco', 20), bill('Internet', 25), bill('Payday', 15, 'income')], [], '2026-12-25')).toEqual([
      '2026-12-25 Internet', '2027-01-15 Payday', '2027-01-20 Meralco'
    ]);
  });

  it('is right on every day of two years, one of them a leap year', () => {
    for (const day of [1, 15, 28, 29, 30, 31]) {
      for (let d = new Date(2027, 0, 1); d.getFullYear() < 2029; d.setDate(d.getDate() + 1)) {
        const iso = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
        // Walk forward one day at a time until a day that is the due day, or the last of a shorter month.
        const walk = new Date(d);
        for (;;) {
          const isLast = new Date(walk.getFullYear(), walk.getMonth(), walk.getDate() + 1).getDate() === 1;
          if (walk.getDate() === day || (isLast && walk.getDate() < day)) break;
          walk.setDate(walk.getDate() + 1);
        }
        expect(comingUp([bill('Rent', day)], [], iso(d))[0].date, `day ${day} seen on ${iso(d)}`).toBe(iso(walk));
      }
    }
  });

  it('skips a bill already added to history, also ahead of time', () => {
    const rent = bill('Rent', 28);
    expect(dates([rent], [added(rent, '2026-12-28')], '2026-12-25')).toEqual(['2027-01-28 Rent']);
    expect(dates([rent], [added(rent, '2026-12-28'), added(rent, '2027-01-28')], '2026-12-28')).toEqual(['2027-02-28 Rent']);
  });

  it('knows an added bill in a month without its day', () => {
    const rent = bill('Rent', 31);
    expect(dates([rent], [added(rent, '2027-02-28')], '2027-02-10')).toEqual(['2027-03-31 Rent']);
  });

  it('is not fooled by another name, day or direction', () => {
    const rent = bill('Rent', 28);
    const others = [added({ ...rent, title: 'Rent share' }, '2026-12-28'), added(rent, '2026-12-27'), added({ ...rent, type: 'income' }, '2026-12-28')];
    expect(dates([rent], others, '2026-12-25')).toEqual(['2026-12-28 Rent']);
  });

  it('counts one added entry for one of two equal bills', () => {
    const a = bill('Load', 28);
    const b = { ...a, id: 'second' };
    expect(dates([a, b], [added(a, '2026-12-28')], '2026-12-25')).toEqual(['2026-12-28 Load', '2027-01-28 Load']);
  });

  it.each([NaN, null, undefined, 0, -1, 32, 1.5])('leaves out an old bill whose day is %s', (day) => {
    expect(dates([bill('No day', day as number), bill('Rent', 28)], [], '2026-12-25')).toEqual(['2026-12-28 Rent']);
  });

  it('shows three at most, and nothing without bills', () => {
    expect(comingUp([1, 2, 3, 4, 5].map((d) => bill('Bill', d)), [], '2026-12-25')).toHaveLength(3);
    expect(comingUp([], [], '2026-12-25')).toEqual([]);
  });
});
