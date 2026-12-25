import type { Envelope, ScheduledItem, Transaction } from './types';

export const DEFAULT_ACCOUNTS = ['GCash', 'Maya', 'MariBank', 'BPI', 'BDO', 'Metrobank', 'Cash'] as const;

export const DEFAULT_SCHEDULED_ITEMS: ScheduledItem[] = [
  {
    id: 'sched-1',
    title: 'Mid-Month Payday',
    dueDay: 15,
    type: 'income',
    amountMinor: 2600000,
    envelopeId: 'income',
    account: 'BPI',
    recurring: true
  },
  {
    id: 'sched-2',
    title: 'Meralco Electric Bill Due',
    dueDay: 20,
    type: 'expense',
    amountMinor: 350000,
    envelopeId: 'bills',
    account: 'GCash',
    recurring: true
  },
  {
    id: 'sched-3',
    title: 'Fiber Internet Due',
    dueDay: 25,
    type: 'expense',
    amountMinor: 169900,
    envelopeId: 'bills',
    account: 'Maya',
    recurring: true
  },
  {
    id: 'sched-4',
    title: 'End-of-Month Payday',
    dueDay: 30,
    type: 'income',
    amountMinor: 2600000,
    envelopeId: 'income',
    account: 'BPI',
    recurring: true
  }
];

export const DEFAULT_ENVELOPES: Envelope[] = [
  { id: 'food', name: 'Food & Groceries', monthlyLimitMinor: 1000000, color: '#10b981', isEssential: true },
  { id: 'bills', name: 'Bills & Utilities', monthlyLimitMinor: 850000, color: '#f59e0b', isEssential: true },
  { id: 'transport', name: 'Transport & Commute', monthlyLimitMinor: 350000, color: '#38bdf8', isEssential: true },
  { id: 'savings', name: 'Emergency & Savings', monthlyLimitMinor: 1000000, color: '#818cf8', isEssential: false },
  { id: 'learning', name: 'Dev Gear & Learning', monthlyLimitMinor: 300000, color: '#a78bfa', isEssential: false },
  { id: 'wants', name: 'Personal & Family Treats', monthlyLimitMinor: 400000, color: '#f43f5e', isEssential: false }
];

export function createStarterTransactions(todayIso: string): Transaction[] {
  const monthPrefix = todayIso.slice(0, 7);
  return [
    {
      id: 'seed-1',
      date: `${monthPrefix}-01`,
      type: 'income',
      amountMinor: 5200000,
      currency: 'PHP',
      envelopeId: 'income',
      account: 'BPI',
      merchant: 'Monthly Dev Salary / Freelance',
      createdAt: new Date().toISOString()
    },
    {
      id: 'seed-2',
      date: `${monthPrefix}-03`,
      type: 'expense',
      amountMinor: 485050,
      currency: 'PHP',
      envelopeId: 'bills',
      account: 'GCash',
      merchant: 'Meralco Electric & Fiber Internet',
      createdAt: new Date().toISOString()
    },
    {
      id: 'seed-3',
      date: `${monthPrefix}-05`,
      type: 'expense',
      amountMinor: 324075,
      currency: 'PHP',
      envelopeId: 'food',
      account: 'Maya',
      merchant: 'Weekly Family Groceries',
      createdAt: new Date().toISOString()
    },
    {
      id: 'seed-4',
      date: `${monthPrefix}-08`,
      type: 'expense',
      amountMinor: 89000,
      currency: 'PHP',
      envelopeId: 'transport',
      account: 'GCash',
      merchant: 'Grab & Commute Load',
      createdAt: new Date().toISOString()
    },
    {
      id: 'seed-5',
      date: `${monthPrefix}-10`,
      type: 'expense',
      amountMinor: 149900,
      currency: 'PHP',
      envelopeId: 'learning',
      account: 'BPI',
      merchant: 'Technical Book & Pixel Art Assets',
      createdAt: new Date().toISOString()
    }
  ];
}
