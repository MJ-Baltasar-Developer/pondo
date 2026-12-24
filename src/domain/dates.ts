const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

/**
 * "2026-12-24" as "Dec 24, 2026". The text is split, never turned into a Date, so a time zone
 * cannot move an entry to another day. Anything unreadable is shown as it is.
 */
export function formatDay(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  const month = match && MONTHS[Number(match[2]) - 1];
  const day = match ? Number(match[3]) : 0;
  if (!match || !month || day < 1 || day > 31) return isoDate;
  return `${month.slice(0, 3)} ${day}, ${match[1]}`;
}

/** "2026-12" as "December 2026". Anything unreadable is shown as it is. */
export function formatMonth(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  const month = match && MONTHS[Number(match[2]) - 1];
  return match && month ? `${month} ${match[1]}` : monthKey;
}

/** A moment something was saved, in the device's own time: "Dec 24, 2026, 8:05 PM". */
export function formatSavedAt(timestamp: string): string {
  const at = new Date(timestamp);
  if (Number.isNaN(at.getTime())) return timestamp;
  const hours = at.getHours();
  const minutes = String(at.getMinutes()).padStart(2, '0');
  const day = `${MONTHS[at.getMonth()].slice(0, 3)} ${at.getDate()}, ${at.getFullYear()}`;
  return `${day}, ${hours % 12 || 12}:${minutes} ${hours < 12 ? 'AM' : 'PM'}`;
}
