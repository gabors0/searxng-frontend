import { describe, expect, it } from 'vitest';
import { evaluate, formatResult, normalizeExpression, parseCalculation, plainResult } from './calculator';
import { calculatorAnswer } from './calculator-answer';
import { matchInstant } from './index';

const value = (expression: string, mode: 'rad' | 'deg' = 'rad') => evaluate(expression, mode);

describe('evaluate', () => {
  it('follows precedence', () => {
    expect(value('2+2*3')).toBe(8);
    expect(value('(1.5 + 2) / 4')).toBe(0.875);
    expect(value('10 - 4 - 3')).toBe(3);
    expect(value('100 / 10 / 2')).toBe(5);
    expect(value('2 × 3 − 8 ÷ 4')).toBe(4);
  });

  it('associates ^ to the right and binds it tighter than unary minus', () => {
    expect(value('2^10')).toBe(1024);
    expect(value('2**3')).toBe(8);
    expect(value('2^3^2')).toBe(512);
    expect(value('-2^2')).toBe(-4);
    expect(value('(-2)^2')).toBe(4);
    expect(value('2^-1')).toBe(0.5);
    expect(value('3--2')).toBe(5);
  });

  it('knows functions and constants', () => {
    expect(value('sqrt(2)')).toBeCloseTo(Math.SQRT2);
    expect(value('√16 + 1')).toBe(5);
    expect(value('sin(pi/2)')).toBe(1);
    expect(value('cos(π)')).toBe(-1);
    expect(value('log(100)')).toBe(2);
    expect(value('LN(E)')).toBe(1);
    expect(value('abs(-3)')).toBe(3);
    expect(value('round(2.567, 2)')).toBe(2.57);
    expect(value('round(1.005, 2)')).toBe(1.01);
    expect(value('round(-2.5)')).toBe(-3);
    expect(value('floor(2.9)')).toBe(2);
    expect(value('ceil(2.1)')).toBe(3);
    expect(value('1e3 / 8')).toBe(125);
  });

  it('switches between radians and degrees', () => {
    expect(value('sin(90)', 'deg')).toBe(1);
    expect(value('cos(90)', 'deg')).toBe(0);
    expect(value('tan(45)', 'deg')).toBeCloseTo(1);
    expect(value('sin(pi)')).toBe(0);
    expect(value('tan(90)', 'deg')).toBeNull();
    expect(value('tan(pi/2)')).toBeNull();
    expect(value('sin(0.0000000000000000001)')).toBe(1e-19);
  });

  it('multiplies implicitly', () => {
    expect(value('2pi')).toBeCloseTo(2 * Math.PI);
    expect(value('2(3+4)')).toBe(14);
    expect(value('(1+1)(2+2)')).toBe(8);
    expect(value('3sqrt(4)')).toBe(6);
  });

  it('reads factorials and percentages', () => {
    expect(value('10!')).toBe(3628800);
    expect(value('0!')).toBe(1);
    expect(value('15% of 80')).toBe(12);
    expect(value('80 - 15%')).toBe(68);
    expect(value('80 + 15%')).toBe(92);
    expect(value('80 * 15%')).toBe(12);
  });

  it('drops float noise left by cancellation', () => {
    expect(value('0.3 - 0.2 - 0.1')).toBe(0);
  });

  it('returns null for what has no answer', () => {
    for (const expression of [
      '', '2+', '(2+3', '2 3', '1.2.3', 'sin()', 'sin 2', 'foo(2)', '1/0', 'sqrt(-1)', 'ln(0)', '2.5!', '(-1)!',
      '171!', '1/(1/0)', '(0/0)^0', '2 of 3', 'round(1, 2.5)', 'abs(1, 2)', '1,000 + 1', '2)', `${'('.repeat(5000)}1`,
    ]) {
      expect(value(expression), expression).toBeNull();
    }
  });
});

describe('parseCalculation', () => {
  it('reads expressions', () => {
    for (const [query, expression] of [
      ['2+2*3', '2+2*3'],
      ['(1.5 + 2) / 4', '(1.5 + 2) / 4'],
      ['2^10', '2^10'],
      ['sqrt(2)', 'sqrt(2)'],
      ['sin(pi/2)', 'sin(pi/2)'],
      ['10!', '10!'],
      ['15% of 80', '15% of 80'],
      ['80 - 15%', '80 - 15%'],
      ['= 3*7', '3*7'],
      ['what is 12*12', '12*12'],
      ["What's 12 * 12?", '12 * 12'],
      ['calculate 10/2', '10/2'],
      ['1e3 / 7', '1e3 / 7'],
      ['log(100)', 'log(100)'],
      ['ln(e)', 'ln(e)'],
      ['abs(-3)', 'abs(-3)'],
      ['round(2.567, 2)', 'round(2.567, 2)'],
      ['floor(2.5)', 'floor(2.5)'],
      ['ceil(2.5)', 'ceil(2.5)'],
      ['2pi', '2pi'],
      ['2(3+4)', '2(3+4)'],
      ['100/4', '100/4'],
      ['1 / 0', '1 / 0'],
      ['10-3=', '10-3'],
      ['= 9-11', '9-11'],
      ['2020 - 4 =', '2020 - 4'],
    ] as const) {
      expect(parseCalculation(query), query).toEqual({ expression });
    }
  });

  it('leaves other searches alone', () => {
    for (const query of [
      // No operator or function
      '42', '2024', '-5', '+36301234567', '(2024)', 'pi', 'e', 'floor', '50%', '1e3', '5e', '3 e', '= 42',
      'what is 5', 'what is pi', '',
      // Phone numbers, dates, versions, codes
      '06 30 123 4567', '+36 30 123 4567', '1 (800) 555-1234', '06-30-123-4567', '800-555-1234', '555-1234',
      '2024-01-05', '12/05/2024', '1.2.3', '192.168.1.1', '978-3-16-148410-0', '06/30', '007+1',
      // Ranges and idioms
      '2020-2024', '2020 - 2024', '1984-85', '9-11', '3-4', '1.5-2', '24/7', '9/11', '20/20', '50/50', '7/11', '10/11', '1/0',
      '4-4-2', 'what is 9/11',
      // Words the parser half knows
      'c++', 'a+b', 'covid-19', 'i5-12400', '4k', '1920x1080', '18+', '5-in-1', '!g cats', 'yahoo!', 'sin city',
      'log 4j', 'ln -s', 'abs workout', 'pi 4', 'e^', 'windows 10/11', 'what is love', '2+2 fish', '1+1=2',
      'iphone 15 pro', '401(k)', 'round 2', 'floor plan (2)', '12:30', '100% cotton', '#1', 'ceil(', `${'1+'.repeat(200)}1`,
    ]) {
      expect(parseCalculation(query), query).toBeNull();
    }
  });
});

describe('normalizeExpression', () => {
  it('spaces binary operators only', () => {
    expect(normalizeExpression('2+2*3')).toBe('2 + 2 × 3');
    expect(normalizeExpression('(-2)^2 / -4')).toBe('(−2)^2 ÷ −4');
    expect(normalizeExpression('15%of 80-10!')).toBe('15% of 80 − 10!');
    expect(normalizeExpression('ROUND(2.5,1)+2PI')).toBe('round(2.5, 1) + 2π');
    expect(normalizeExpression('1e-3-sqrt(4)')).toBe('1e-3 − √(4)');
  });
});

describe('formatResult', () => {
  it('keeps 12 significant digits and groups thousands', () => {
    expect(formatResult(8, 'en-US')).toBe('8');
    expect(formatResult(0.1 + 0.2, 'en-US')).toBe('0.3');
    expect(formatResult(1234567.5, 'en-US')).toBe('1,234,567.5');
    expect(formatResult(1 / 3, 'en-US')).toBe('0.333333333333');
  });

  it('uses exponents for very large and small numbers', () => {
    expect(formatResult(1e20, 'en-US')).toBe('1e+20');
    expect(formatResult(-1.5e-9, 'en-US')).toBe('-1.5e-9');
  });

  it('hands results back in a form that parses again', () => {
    for (const n of [8, -0.5, 1e20, 1.5e-9]) expect(value(plainResult(n))).toBe(n);
  });
});

describe('calculator instant answer', () => {
  it('needs no server support', () => {
    expect(matchInstant('2+2', { currency: false, homeCurrency: '' })).toEqual({
      answer: calculatorAnswer,
      match: { expression: '2+2' },
    });
    expect(calculatorAnswer.hidesEngines).toEqual(['calculator', 'plugin: calculator']);
  });
});
