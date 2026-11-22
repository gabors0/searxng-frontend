import { describe, expect, it } from 'vitest';
import { parseAmount, parseConversion } from './currency';

describe('parseConversion', () => {
  it('reads amounts with codes', () => {
    expect(parseConversion('25 gbp to huf')).toEqual({ amount: 25, from: 'GBP', to: 'HUF' });
    expect(parseConversion('50 EUR to CHF')).toEqual({ amount: 50, from: 'EUR', to: 'CHF' });
    expect(parseConversion('25gbp=huf')).toEqual({ amount: 25, from: 'GBP', to: 'HUF' });
    expect(parseConversion('100 usd in eur?')).toEqual({ amount: 100, from: 'USD', to: 'EUR' });
    expect(parseConversion('convert 10 chf into pln')).toEqual({ amount: 10, from: 'CHF', to: 'PLN' });
    expect(parseConversion('12 usd -> jpy')).toEqual({ amount: 12, from: 'USD', to: 'JPY' });
    expect(parseConversion('25 gbp huf')).toEqual({ amount: 25, from: 'GBP', to: 'HUF' });
  });

  it('reads symbols and names', () => {
    expect(parseConversion('€50 in usd')).toEqual({ amount: 50, from: 'EUR', to: 'USD' });
    expect(parseConversion('£ 25 to huf')).toEqual({ amount: 25, from: 'GBP', to: 'HUF' });
    expect(parseConversion('50€ to chf')).toEqual({ amount: 50, from: 'EUR', to: 'CHF' });
    expect(parseConversion('100 dollars to forint')).toEqual({ amount: 100, from: 'USD', to: 'HUF' });
    expect(parseConversion('300 kč to eur')).toEqual({ amount: 300, from: 'CZK', to: 'EUR' });
  });

  it('reads Hungarian case endings on the target', () => {
    expect(parseConversion('25 font forintban')).toEqual({ amount: 25, from: 'GBP', to: 'HUF' });
    expect(parseConversion('10 eur huf-ban')).toEqual({ amount: 10, from: 'EUR', to: 'HUF' });
    expect(parseConversion('5000 ft euróra')).toEqual({ amount: 5000, from: 'HUF', to: 'EUR' });
  });

  it('reads multipliers and separators', () => {
    expect(parseConversion('1,5k huf to eur')).toEqual({ amount: 1500, from: 'HUF', to: 'EUR' });
    expect(parseConversion('1,000.50 usd to eur')).toEqual({ amount: 1000.5, from: 'USD', to: 'EUR' });
    expect(parseConversion('2 m huf to eur')).toEqual({ amount: 2e6, from: 'HUF', to: 'EUR' });
  });

  it('means one unit without an amount', () => {
    expect(parseConversion('gbp to huf')).toEqual({ amount: 1, from: 'GBP', to: 'HUF' });
    expect(parseConversion('eur huf')).toEqual({ amount: 1, from: 'EUR', to: 'HUF' });
  });

  it('leaves other searches alone', () => {
    for (const q of [
      'gbp history',
      '25 apples to oranges',
      'eur to eur',
      'euro dollar',
      'how to say 25 in french',
      '25 gbp to',
      'pound cake',
      'constructor to eur',
      '25 eur to tostring',
      '2025 to 2026',
      '',
    ]) {
      expect(parseConversion(q), q).toBeNull();
    }
  });
});

describe('parseAmount', () => {
  it('tells decimal from grouping separators', () => {
    expect(parseAmount('2,5')).toBe(2.5);
    expect(parseAmount('2.5')).toBe(2.5);
    expect(parseAmount('1,000')).toBe(1000);
    expect(parseAmount('1.000.000')).toBe(1e6);
    expect(parseAmount('1.000,25')).toBe(1000.25);
    expect(parseAmount('10 000')).toBe(10000);
    expect(parseAmount('1.2.3,4,5')).toBeUndefined();
  });
});
