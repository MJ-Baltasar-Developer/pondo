import { describe, expect, it } from 'vitest';
import { formatForInput, parseToMinorUnits } from '../src/domain/money';

describe('formatForInput', () => {
  it.each<[number, string]>([
    [1000000, '10000'],
    [1050, '10.50'],
    [5, '0.05'],
    [0, '0'],
    [-1050, '-10.50']
  ])('writes %i as "%s", which reads back the same', (minor, text) => {
    expect(formatForInput(minor, 'PHP')).toBe(text);
    expect(parseToMinorUnits(text, 'PHP')).toBe(minor);
  });
});
