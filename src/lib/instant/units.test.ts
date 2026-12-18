import { describe, expect, it } from 'vitest';
import { matchInstant } from './index';
import { convert, formula, formatValue, parseSigned, parseUnitConversion, UNITS } from './units';
import { unitsAnswer } from './units-answer';

function pair(query: string) {
  const match = parseUnitConversion(query);
  return match && [match.amount, match.from, match.to];
}

// The converted number for a whole query.
function value(query: string): number {
  const match = parseUnitConversion(query);
  if (!match) throw new Error(`no match: ${query}`);
  return convert(match.amount, match.from, match.to)!;
}

describe('parseUnitConversion', () => {
  it('reads an amount, a unit and a target', () => {
    expect(pair('5 km to miles')).toEqual([5, 'km', 'mi']);
    expect(pair('10 kg in lbs')).toEqual([10, 'kg', 'lb']);
    expect(pair('2 cups to ml')).toEqual([2, 'cup', 'ml']);
    expect(pair('60 mph to km/h')).toEqual([60, 'mph', 'kmh']);
    expect(pair('1 gb to mb')).toEqual([1, 'GB', 'MB']);
    expect(pair('500 sq ft to m2')).toEqual([500, 'ft2', 'm2']);
    expect(pair('1 acre in hectares')).toEqual([1, 'acre', 'ha']);
    expect(pair('3 hours to minutes')).toEqual([3, 'h', 'min']);
    expect(pair('1 atm to psi')).toEqual([1, 'atm', 'psi']);
    expect(pair('100 kcal to kj')).toEqual([100, 'kcal', 'kJ']);
    expect(pair('1 kwh to j')).toEqual([1, 'kWh', 'J']);
    expect(pair('200 hp to kw')).toEqual([200, 'hp', 'kW']);
    expect(pair('180 degrees to radians')).toEqual([180, 'deg', 'rad']);
  });

  it('reads temperatures', () => {
    expect(pair('100 f in c')).toEqual([100, 'F', 'C']);
    expect(pair('100°F to °C')).toEqual([100, 'F', 'C']);
    expect(pair('100 ° F to ° C')).toEqual([100, 'F', 'C']);
    expect(pair('-40 celsius to fahrenheit')).toEqual([-40, 'C', 'F']);
    expect(pair('20 degrees celsius in kelvin')).toEqual([20, 'C', 'K']);
  });

  it('reads signs, prefixes, spellings and separators', () => {
    expect(pair('convert 5 kilometres into miles')).toEqual([5, 'km', 'mi']);
    expect(pair('what is 5km=mi?')).toEqual([5, 'km', 'mi']);
    expect(pair('2,5 Metres -> feet')).toEqual([2.5, 'm', 'ft']);
    expect(pair('1,000 m as km')).toEqual([1000, 'm', 'km']);
    expect(pair('12 square meters to square feet')).toEqual([12, 'm2', 'ft2']);
    expect(pair('3 m² to cm^2')).toEqual([3, 'm2', 'cm2']);
    expect(pair('2 cubic meters to litres')).toEqual([2, 'm3', 'l']);
    expect(pair('5 kilométer in mérföld')).toEqual([5, 'km', 'mi']);
  });

  it('tells "in" the inch from "in" the separator', () => {
    expect(pair('5 in to cm')).toEqual([5, 'in', 'cm']);
    expect(pair('5 in in cm')).toEqual([5, 'in', 'cm']);
    expect(pair('10 cm in in')).toEqual([10, 'cm', 'in']);
  });

  it('adds up two parts in the smaller unit', () => {
    expect(pair('3 ft 2 in to cm')).toEqual([38, 'in', 'cm']);
    expect(pair('6 lb 3 oz to kg')).toEqual([99, 'oz', 'kg']);
    expect(pair('1h 30min to seconds')).toEqual([90, 'min', 's']);
  });

  it('picks the ounce and the gallon that fit', () => {
    expect(pair('8 oz to g')).toEqual([8, 'oz', 'g']);
    expect(pair('8 oz to ml')).toEqual([8, 'floz', 'ml']);
    expect(pair('8 fl oz to ml')).toEqual([8, 'floz', 'ml']);
    expect(pair('1 gallon to l')).toEqual([1, 'gal', 'l']);
    expect(pair('1 uk gallon to l')).toEqual([1, 'impgal', 'l']);
    expect(pair('1 imperial gallon to l')).toEqual([1, 'impgal', 'l']);
  });

  it('tells bits from bytes by case', () => {
    expect(pair('100 Mb to MB')).toEqual([100, 'Mbit', 'MB']);
    expect(pair('8 b to B')).toEqual([8, 'bit', 'B']);
    expect(pair('1 GiB to MiB')).toEqual([1, 'GiB', 'MiB']);
    expect(pair('1 gib to gb')).toEqual([1, 'GiB', 'GB']);
    expect(pair('1 Gib to Mbit')).toEqual([1, 'Gibit', 'Mbit']);
    expect(pair('5 mW to W')).toEqual([5, 'mW', 'W']);
    expect(pair('5 MW to kW')).toEqual([5, 'MW', 'kW']);
  });

  it('leaves other searches alone', () => {
    for (const q of [
      '5 miles',
      'km to miles',
      '5 to 10',
      '9 to 5',
      'top 10 in 2024',
      '1 in 4 people',
      '3 m to go',
      '2 in 1 laptop',
      '100 m in 10 s',
      '5 kg to miles',
      '5 km to km',
      '1 day in the life',
      '24 hours in a day',
      '10 c to 20 c',
      '1 cup to go',
      '-5 km to miles',
      '350 degrees to celsius',
      '25 gbp to huf',
      '5 pounds to euros',
      'windows 10 to 11',
      '4 to m',
      '1.2.3 m to ft',
      '5 constructor to m',
      `5 km to miles ${'x'.repeat(80)}`,
    ]) {
      expect(parseUnitConversion(q), q).toBeNull();
    }
  });
});

describe('convert', () => {
  it('uses factors', () => {
    expect(value('5 km to miles')).toBeCloseTo(3.106856, 6);
    expect(value('3 ft 2 in to cm')).toBeCloseTo(96.52, 9);
    expect(value('2 cups to ml')).toBeCloseTo(473.176473, 6);
    expect(value('1 gb to mb')).toBe(1000);
    expect(value('1 GiB to MiB')).toBe(1024);
    expect(value('100 Mb to MB')).toBe(12.5);
    expect(value('1 kwh to j')).toBe(3_600_000);
    expect(value('180 degrees to radians')).toBeCloseTo(Math.PI, 12);
  });

  it('applies temperature offsets', () => {
    expect(value('212 f to c')).toBeCloseTo(100, 9);
    expect(value('100 c to f')).toBeCloseTo(212, 9);
    expect(value('-40 c to f')).toBeCloseTo(-40, 9);
    expect(value('0 c to k')).toBeCloseTo(273.15, 9);
    expect(value('32 f to k')).toBeCloseTo(273.15, 9);
  });

  it('returns null across categories', () => {
    expect(convert(1, 'km', 'kg')).toBeNull();
    expect(convert(1, 'km', 'nonsense')).toBeNull();
  });

  it('has unique unit ids', () => {
    expect(new Set(UNITS.map((unit) => unit.id)).size).toBe(UNITS.length);
  });
});

describe('formula', () => {
  it('multiplies or divides, whichever reads better', () => {
    expect(formula('mi', 'km', 'en')).toBe('multiply by 1.609344');
    expect(formula('km', 'mi', 'en')).toBe('divide by 1.609344');
  });

  it('writes out temperature formulas', () => {
    expect(formula('F', 'C', 'en')).toBe('(°F − 32) × 5/9');
    expect(formula('C', 'F', 'en')).toBe('°C × 9/5 + 32');
    expect(formula('K', 'C', 'en')).toBe('K − 273.15');
  });
});

describe('the card helpers', () => {
  it('reads signed amounts', () => {
    expect(parseSigned(' -40 ')).toBe(-40);
    expect(parseSigned('−2,5')).toBe(-2.5);
    expect(parseSigned('abc')).toBeUndefined();
    expect(parseSigned('-')).toBeUndefined();
  });

  it('keeps sensible digits', () => {
    const plain = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 7 });
    expect(formatValue(3.10685596)).toBe(plain.format(3.106856));
    expect(formatValue(1234567890)).toBe(new Intl.NumberFormat().format(1234567890));
    expect(formatValue(0)).toBe(plain.format(0));
    expect(formatValue(1.5e-12)).toMatch(/E-12/i);
  });
});

describe('unitsAnswer', () => {
  const ctx = { currency: true, homeCurrency: 'HUF' };

  it('is registered, after currency', () => {
    expect(matchInstant('5 km to miles', ctx)?.answer.id).toBe('units');
    expect(matchInstant('10 pounds to kg', ctx)?.answer.id).toBe('units');
    expect(matchInstant('10 pounds to euros', ctx)?.answer.id).toBe('currency');
  });

  it("hides SearXNG's converter under both of its names", () => {
    expect(unitsAnswer.hidesEngines).toEqual(['unit_converter', 'plugin: unit_converter']);
  });
});
