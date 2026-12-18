import { describe, expect, it } from 'vitest';
import { currencyAnswer } from './currency-answer';
import { CURRENCIES, HOME_COUNTRIES, homeCurrencyOf, parseAmount, parseConversion } from './currency';
import { matchInstant } from './index';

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

describe('parseConversion with a home currency', () => {
  it('converts a lone amount to it', () => {
    for (const [q, amount, from] of [
      ['20 eur', 20, 'EUR'],
      ['€20', 20, 'EUR'],
      ['20€', 20, 'EUR'],
      ['20 euros', 20, 'EUR'],
      ['20eur', 20, 'EUR'],
      ['$5', 5, 'USD'],
      ['£ 25', 25, 'GBP'],
      ['10 000 jpy', 10000, 'JPY'],
      ['how much is 20 eur?', 20, 'EUR'],
    ] as const) {
      expect(parseConversion(q, 'HUF'), q).toEqual({ amount, from, to: 'HUF' });
    }
    expect(parseConversion('1.5k huf', 'EUR')).toEqual({ amount: 1500, from: 'HUF', to: 'EUR' });
  });

  it('needs an amount and a different currency', () => {
    for (const q of ['euro', 'eur', '€', '20', '0 eur', '20 apples', '5000 ft', '20 huf', 'euro 2024 final']) {
      expect(parseConversion(q, 'HUF'), q).toBeNull();
    }
  });

  it('leaves two-currency queries as they were', () => {
    expect(parseConversion('25 gbp to eur', 'HUF')).toEqual({ amount: 25, from: 'GBP', to: 'EUR' });
    expect(parseConversion('gbp to huf', 'HUF')).toEqual({ amount: 1, from: 'GBP', to: 'HUF' });
    expect(parseConversion('20 eur to eur', 'HUF')).toBeNull();
  });

  it('changes nothing when off', () => {
    for (const q of ['20 eur', '€20', '1.5k huf', '$5']) {
      expect(parseConversion(q), q).toBeNull();
      expect(parseConversion(q, ''), q).toBeNull();
    }
  });
});

describe('home countries', () => {
  it('maps countries to their currency', () => {
    expect(homeCurrencyOf('HU')).toBe('HUF');
    expect(homeCurrencyOf('BG')).toBe('EUR');
    expect(homeCurrencyOf('LI')).toBe('CHF');
    expect(homeCurrencyOf('')).toBe('');
    expect(homeCurrencyOf('toString')).toBe('');
  });

  it('lists them by name, covering every ECB currency', () => {
    const labels = HOME_COUNTRIES.map((country) => country.label);
    expect(labels).toContain('Hungary (HUF)');
    expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b)));
    expect(new Set(HOME_COUNTRIES.map((country) => homeCurrencyOf(country.id)))).toEqual(new Set(CURRENCIES));
  });
});

describe('currency instant answer', () => {
  it('matches only when the server allows conversions', () => {
    expect(matchInstant('20 eur', { currency: true, homeCurrency: 'HUF' })).toEqual({
      answer: currencyAnswer,
      match: { amount: 20, from: 'EUR', to: 'HUF' },
    });
    expect(matchInstant('25 gbp to eur', { currency: false, homeCurrency: 'HUF' })).toBeNull();
    expect(matchInstant('cats', { currency: true, homeCurrency: 'HUF' })).toBeNull();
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
