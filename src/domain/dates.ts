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

/** "2026-12-24" as "Dec 24", for lists where the year is clear. Anything unreadable is shown as it is. */
export function formatShortDay(isoDate: string): string {
  return formatDay(isoDate).replace(/, \d{4}$/, '');
}

/** The device's date today, as YYYY-MM-DD. */
export function todayIso(): string {
  return toIso(new Date());
}

export function addDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  return toIso(new Date(year, month - 1, day + days));
}

/** The month before or after: ("2026-12", 1) is "2027-01". */
export function addMonths(monthKey: string, months: number): string {
  const [year, month] = monthKey.split('-').map(Number);
  return toIso(new Date(year, month - 1 + months, 1)).slice(0, 7);
}

function toIso(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${String(date.getDate()).padStart(2, '0')}`;
}

/** "2026-12" as "December 2026". Anything unreadable is shown as it is. */
export function formatMonth(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  const month = match && MONTHS[Number(match[2]) - 1];
  return match && month ? `${month} ${match[1]}` : monthKey;
}

/**
 * Whether a lower-case search means this day: "2026-12-24", "dec 24", "december 24, 2026" or "dec 2026".
 * Month, day and year are compared one by one, because "dec 2026" also contains the letters "dec 20".
 */
export function matchesDay(isoDate: string, query: string): boolean {
  if (isoDate.includes(query)) return true;
  const typed = /^([a-z]{3,})\.?(?:\s+(\d{1,4}))?(?:(?:\s*,\s*|\s+)(\d{0,4}))?$/.exec(query);
  if (!typed || formatDay(isoDate) === isoDate) return false;
  const [, month, number, yearAfterDay] = typed;
  const [year, monthNumber, day] = isoDate.split('-');
  if (!MONTHS[Number(monthNumber) - 1].toLowerCase().startsWith(month)) return false;
  if (!number) return true;
  if (number.length > 2) return year.startsWith(number) && yearAfterDay === undefined;
  // "dec 2" may still become "dec 24". A comma or a year after it means the day is complete.
  if (yearAfterDay === undefined) return String(Number(day)).startsWith(number) || day === number;
  return Number(day) === Number(number) && year.startsWith(yearAfterDay);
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
