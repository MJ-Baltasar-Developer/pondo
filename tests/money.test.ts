import { describe, expect, it } from 'vitest';
import { formatForInput, parseToMinorUnits } from '../src/domain/money';
import type { CurrencyCode } from '../src/domain/types';

describe('formatForInput', () => {
  it.each<[CurrencyCode, number, string]>([
    ['PHP', 1000000, '10000'],
    ['PHP', 1050, '10.50'],
    ['USD', 5, '0.05'],
    ['EUR', 0, '0'],
    ['JPY', 5000, '5000'],
    ['PHP', -1050, '-10.50']
  ])('writes %s %i as "%s", which reads back the same', (currency, minor, text) => {
    expect(formatForInput(minor, currency)).toBe(text);
    expect(parseToMinorUnits(text, currency)).toBe(minor);
  });
});
