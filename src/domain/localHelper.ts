import { hasDueDay } from './upcoming';
import { formatDay } from './dates';
import { formatMinorUnits, OTHER_CURRENCIES, OTHER_CURRENCY_SIGN, parseToMinorUnits } from './money';
import type { LedgerSummary, ScheduledItem, Transaction, TransactionType } from './types';

// Another currency right beside the amount, as a sign, code or name.
const FOREIGN_BEFORE = new RegExp(`(?:${OTHER_CURRENCY_SIGN.source}|\\b(?:${OTHER_CURRENCIES.join('|')}))\\s*$`, 'i');
const FOREIGN_AFTER = new RegExp(`^\\s*(?:${OTHER_CURRENCY_SIGN.source}|(?:${OTHER_CURRENCIES.join('|')})\\b)`, 'i');

export interface ParsedQuickText {
  merchant: string;
  amountMinor: number;
  type: TransactionType;
  account: string;
  envelopeId: string;
  date: string;
}

const ACCOUNT_PATTERNS: [RegExp, string][] = [
  [/\bgcash\b/i, 'GCash'],
  [/\bmaya\b|\bpaymaya\b/i, 'Maya'],
  [/\bmaribank\b/i, 'MariBank'],
  [/\bmetrobank\b/i, 'Metrobank'],
  [/\bbpi\b/i, 'BPI'],
  [/\bbdo\b/i, 'BDO'],
  [/\bcash\b/i, 'Cash']
];

function inferEnvelope(text: string): string {
  const m = text.toLowerCase();
  if (/meralco|maynilad|pldt|converge|globe|smart|electric|water|internet|rent|wifi|bill/.test(m)) return 'bills';
  if (/grab|angkas|joyride|beep|lrt|mrt|petron|shell|caltex|fuel|gas|commute|fare/.test(m)) return 'transport';
  if (/jollibee|mcdo|starbucks|grocery|groceries|supermarket|food|lunch|dinner|breakfast|coffee|milk tea|cafe/.test(m)) return 'food';
  if (/udemy|book|course|github|cursor|figma|dev|tuition|learning/.test(m)) return 'learning';
  if (/save|savings|mp2|emergency/.test(m)) return 'savings';
  return 'wants';
}

/**
 * 100% offline natural-text & receipt snippet parser (works with zero AI setup).
 * Example: "Paid Meralco 3,250.50 via GCash" or "Received 15,000 freelance BPI"
 * Throws, with words for the user, when the amount cannot be read safely.
 */
export function parseReceiptOrText(
  rawText: string,
  todayIso: string
): ParsedQuickText | null {
  const text = rawText.trim();
  if (!text) return null;

  // The whole first number, so that "12,50" is refused rather than read as 12. Foreign signs are kept for the same reason.
  const amtMatch = text.match(/(?:(?:[₱$€¥]|PHP)\s*)?\d+(?:[.,]\d+)*[$€¥]?/i);
  if (!amtMatch) return null;
  const before = text.slice(0, amtMatch.index);
  const after = text.slice(amtMatch.index! + amtMatch[0].length);
  if (FOREIGN_BEFORE.test(before) || FOREIGN_AFTER.test(after)) {
    throw new Error('Pondo uses pesos only. Write the amount in pesos.');
  }

  const amountMinor = parseToMinorUnits(amtMatch[0].replace(/PHP/i, ''));
  if (amountMinor <= 0) return null;

  const isIncome = /\b(received|salary|payday|income|payout|paid me|refund|earned|bonus)\b/i.test(text);
  const type: TransactionType = isIncome ? 'income' : 'expense';

  let account = 'Cash';
  for (const [regex, name] of ACCOUNT_PATTERNS) {
    if (regex.test(text)) {
      account = name;
      break;
    }
  }

  // Date: check ISO date or "yesterday", otherwise today
  let date = todayIso;
  const isoMatch = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) {
    date = isoMatch[1];
  } else if (/\byesterday\b/i.test(text)) {
    const [y, m, day] = todayIso.split('-').map(Number);
    const utcPrev = new Date(Date.UTC(y, m - 1, day - 1));
    date = utcPrev.toISOString().slice(0, 10);
  }

  // Clean merchant description by stripping the amount, account keywords, and filler words
  const cleaned = text
    .replace(amtMatch[0], '')
    .replace(/\b(paid|spent|bought|received|via|using|from|on|yesterday|today|gcash|maya|paymaya|maribank|metrobank|bpi|bdo|cash|php)\b/gi, '')
    .replace(/[^\w\s&'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const merchant = cleaned.length >= 2 ? cleaned.slice(0, 48) : (type === 'income' ? 'Money in' : 'Money out');

  return {
    merchant,
    amountMinor,
    type,
    account,
    envelopeId: type === 'income' ? 'income' : inferEnvelope(text),
    date
  };
}

/**
 * 100% offline plain-English money Q&A engine.
 */
export function answerMoneyQuestionOffline(
  question: string,
  summary: LedgerSummary,
  scheduledItems: readonly ScheduledItem[],
  transactions: readonly Transaction[]
): string {
  const q = question.toLowerCase();

  // First, because such a question can also mention bills or savings. Here "last" is what the money does,
  // not "my last bill" or "my money last month".
  const asksHowLong =
    /\b(how long|how many months|will|would|can|could)\b.*\b(money|savings|cash|balance)\s+(still\s+)?last\b(?!\s+(time|night|month|week|year|\w+day)\b)/.test(q) ||
    /\bhow long (will|would|can|could)\b.*\b(i|we|it|this|that)\s+last\b/.test(q) ||
    // Anything can last ("my salary", "my money in GCash"), when "last" ends the question or its first part.
    /\bhow long (will|would|can|could)\b.*\blast\s*($|[?.!,]|(if|until|till|for|with|without)\b)/.test(q);

  if (!asksHowLong && /bill|due|upcoming|payday|schedule/.test(q)) {
    const bills = scheduledItems.filter((s) => s.type === 'expense');
    if (bills.length === 0) return 'You have no bills scheduled. You can add them in Calendar.';
    const list = bills
      .map((b) => `${b.title} (${formatMinorUnits(b.amountMinor)}${hasDueDay(b) ? ` on day ${b.dueDay}` : ', no day set'})`)
      .join(', ');
    return `Your monthly bills: ${list}.`;
  }

  if (!asksHowLong && /food|grocer|eat|bill|transport|commute|saving|learning|want|bucket|left/.test(q)) {
    const matched = summary.envelopeRollups.find((r) =>
      q.includes(r.envelope.id) || r.envelope.name.toLowerCase().split(/\s+/).some((w) => w.length > 3 && q.includes(w))
    );
    if (matched) {
      if (matched.isOverBudget) {
        return `Your ${matched.envelope.name} bucket is over by ${formatMinorUnits(Math.abs(matched.remainingMinor))} (${matched.percentUsed}% used).`;
      }
      return `You still have ${formatMinorUnits(matched.remainingMinor)} left in ${matched.envelope.name} (${matched.percentUsed}% used so far).`;
    }
  }

  if (asksHowLong || /cushion|runway|safe|emergency|months/.test(q)) {
    if (summary.allTimeIncomeMinor === 0 && summary.allTimeExpenseMinor === 0) {
      return 'There are no entries yet. Add one to see how long your money would last.';
    }
    if (summary.netBalanceMinor <= 0) {
      return `You have ${formatMinorUnits(summary.netBalanceMinor)}, so there is nothing left to cover your needs.`;
    }
    if (summary.runwayMonths === null) {
      return `You have ${formatMinorUnits(summary.netBalanceMinor)}. Create a bucket with "Needs" ticked, or give one a limit, to see how long it would last.`;
    }
    const covers = summary.runwayMonths < 1 ? 'less than 1 month' : `about ${summary.runwayMonths.toFixed(1)} months`;
    return `You have ${formatMinorUnits(summary.netBalanceMinor)}. That would cover ${covers} of needs.`;
  }

  if (/biggest|most|top|highest/.test(q)) {
    const expenses = transactions.filter((t) => t.type === 'expense');
    if (expenses.length === 0) return 'You have no money out yet.';
    const top = [...expenses].sort((a, b) => b.amountMinor - a.amountMinor)[0];
    return `The most you spent at once was ${top.merchant}, for ${formatMinorUnits(top.amountMinor)} (${top.account} on ${formatDay(top.date)}).`;
  }

  // Friendly overall month check-in
  const { monthIncomeMinor: moneyIn, monthExpenseMinor: moneyOut } = summary;
  let left = '';
  if (moneyOut > moneyIn) left = `, ${formatMinorUnits(moneyOut - moneyIn)} more than came in`;
  else if (moneyIn > 0) left = ` (${Math.round(((moneyIn - moneyOut) / moneyIn) * 100)}% left)`;
  return `This month, money in was ${formatMinorUnits(moneyIn)} and money out was ${formatMinorUnits(moneyOut)}${left}. In total you have ${formatMinorUnits(summary.netBalanceMinor)}.`;
}

/** Optional local Ollama health check (gracefully returns null when unavailable). */
export async function checkLocalOllama(): Promise<string[] | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1400);
    const res = await fetch('http://localhost:11434/api/tags', { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as { models?: { name: string }[] };
    return (data.models ?? []).map((m) => m.name);
  } catch {
    return null;
  }
}

/** Sends a privacy-local prompt to Ollama on localhost:11434 using only a concise numeric summary. */
export async function askLocalOllama(
  model: string,
  question: string,
  summary: LedgerSummary
): Promise<string> {
  const context = `User's private monthly summary (${summary.month}):
- Balance: ${formatMinorUnits(summary.netBalanceMinor)}
- Money in: ${formatMinorUnits(summary.monthIncomeMinor)}
- Money out: ${formatMinorUnits(summary.monthExpenseMinor)}
- Months of needs covered: ${summary.runwayMonths === null ? 'unknown' : `${summary.runwayMonths} months`}
- Buckets: ${summary.envelopeRollups.map((r) => `${r.envelope.name}: spent ${formatMinorUnits(r.spentMinor)} of ${formatMinorUnits(r.envelope.monthlyLimitMinor)}`).join('; ')}`;

  const res = await fetch('http://localhost:11434/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      stream: false,
      prompt: `You are a warm, friendly, jargon-free personal money helper running 100% locally. Keep your answer under 3 short sentences.\n\n${context}\n\nUser asks: ${question}`
    })
  });
  if (!res.ok) throw new Error('Ollama request failed');
  const data = (await res.json()) as { response?: string };
  return data.response?.trim() || 'I could not generate a reply right now.';
}
