import type { ScheduledItem, Transaction } from './types';

export interface ComingUpItem {
  item: ScheduledItem;
  date: string; // ISO YYYY-MM-DD, never before today
}

const key = (name: string, type: string, date: string) => `${date}|${type}|${name}`;

/** Older versions could save a bill without a day, when the month box was empty. */
export function hasDueDay(item: ScheduledItem): boolean {
  return Number.isInteger(item.dueDay) && item.dueDay >= 1 && item.dueDay <= 31;
}

/**
 * The next bills and paydays from today on, soonest first. One that "Add to history" already turned
 * into an entry (same name, type and due date) is skipped for its next month. It says nothing about
 * passed days: Pondo cannot know whether an entry typed by hand belongs to a bill.
 */
export function comingUp(
  items: readonly ScheduledItem[],
  transactions: readonly Transaction[],
  today: string,
  count = 3
): ComingUpItem[] {
  const [year, month] = today.split('-').map(Number);
  const added = new Map<string, number>();
  for (const t of transactions) {
    if (t.date < today) continue;
    const k = key(t.merchant, t.type, t.date);
    added.set(k, (added.get(k) ?? 0) + 1);
  }

  return items
    .filter(hasDueDay)
    .map((item) => {
      for (let ahead = 0; ; ahead++) {
        const monthsFromYearStart = month - 1 + ahead;
        const y = year + Math.floor(monthsFromYearStart / 12);
        const m = (monthsFromYearStart % 12) + 1;
        const day = Math.min(item.dueDay, new Date(y, m, 0).getDate()); // day 31 is the last day of a shorter month
        const date = `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        if (date < today) continue;
        // Each entry stands for one bill, so two equal bills need two entries.
        const k = key(item.title, item.type, date);
        const left = added.get(k) ?? 0;
        if (left === 0) return { item, date };
        added.set(k, left - 1);
      }
    })
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .slice(0, count);
}
