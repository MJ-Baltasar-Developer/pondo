import { createContext, useContext } from 'react';
import { CURRENCIES, formatForInput, formatMinorUnits, parseToMinorUnits } from '../domain/money';
import type { CurrencyCode } from '../domain/types';

/** Showing and reading amounts in one currency. */
export const moneyIn = (currency: CurrencyCode) => ({
  currency,
  show: (minor: number, options?: { showSign?: boolean }) => formatMinorUnits(minor, currency, options),
  read: (text: string) => parseToMinorUnits(text, currency),
  forBox: (minor: number) => formatForInput(minor, currency),
  /** The hint in an empty amount box. */
  zero: `${CURRENCIES[currency].symbol}0${CURRENCIES[currency].decimals ? '.00' : ''}`
});

const Money = createContext(moneyIn('PHP'));

export const MoneyProvider = Money.Provider;
export const useMoney = () => useContext(Money);
