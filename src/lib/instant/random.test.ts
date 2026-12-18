import { describe, expect, it } from 'vitest';
import {
  characterSets,
  generatePassword,
  loremIpsum,
  parseRandom,
  passwordBits,
  randomBetween,
  randomInt,
  rollDice,
  uuid,
  type Source,
} from './random';
import { randomAnswer } from './random-answer';
import { matchInstant } from './index';

// Hands out the given words in turn.
function words(...values: number[]): Source {
  return (out) => {
    for (let i = 0; i < out.length; i++) {
      const value = values.shift();
      if (value === undefined) throw new Error('ran out of words');
      out[i] = value;
    }
  };
}

const ALL = { upper: true, lower: true, digits: true, symbols: true };

describe('parseRandom', () => {
  it('reads coins, letters and UUIDs', () => {
    for (const q of ['flip a coin', 'Coin Flip', 'coinflip', 'coin-flip', 'cointoss', 'heads or tails?', 'toss a coin']) {
      expect(parseRandom(q), q).toEqual({ mode: 'coin' });
    }
    expect(parseRandom('random letter')).toEqual({ mode: 'letter' });
    for (const q of ['uuid', 'generate uuid', 'guid', 'uuid generator', 'generate a uuid v4']) {
      expect(parseRandom(q), q).toEqual({ mode: 'uuid' });
    }
  });

  it('reads dice', () => {
    for (const [q, count, sides, modifier] of [
      ['roll a die', 1, 6, 0],
      ['roll dice', 2, 6, 0],
      ['roll 2d6', 2, 6, 0],
      ['d20', 1, 20, 0],
      ['roll d3', 1, 3, 0],
      ['roll 3d8+2', 3, 8, 2],
      ['3d8 - 1', 3, 8, -1],
    ] as const) {
      expect(parseRandom(q), q).toEqual({ mode: 'dice', count, sides, modifier });
    }
  });

  it('reads numbers', () => {
    for (const [q, min, max] of [
      ['random number', 1, 100],
      ['random number between 1 and 100', 1, 100],
      ['random 1-10', 1, 10],
      ['pick a number 1 to 50', 1, 50],
      ['random number from -5 to 5', -5, 5],
      ['random number between 10 and 1', 1, 10],
    ] as const) {
      expect(parseRandom(q), q).toEqual({ mode: 'number', min, max });
    }
  });

  it('reads passwords', () => {
    for (const [q, length] of [
      ['generate password', 20],
      ['random password', 20],
      ['password generator', 20],
      ['strong password 24', 24],
      ['generate a 32 character password', 32],
      ['random password 16 characters', 16],
    ] as const) {
      expect(parseRandom(q), q).toEqual({ mode: 'password', length });
    }
  });

  it('reads lorem ipsum', () => {
    expect(parseRandom('lorem ipsum')).toEqual({ mode: 'lorem', paragraphs: 3 });
    expect(parseRandom('lorem ipsum 5 paragraphs')).toEqual({ mode: 'lorem', paragraphs: 5 });
    expect(parseRandom('2 paragraphs of lorem ipsum')).toEqual({ mode: 'lorem', paragraphs: 2 });
  });

  it('leaves other searches alone', () => {
    for (const q of [
      'password',
      'password manager',
      'strong password',
      'strong password 2024',
      'generate password in python',
      'coin market cap',
      'how to flip a coin',
      'dice game rules',
      'dice',
      'roll',
      'roll 500d6',
      'roll 2d1',
      'd3',
      'd6',
      'nikon d850',
      '2d animation',
      '3d8 printer',
      'random',
      'random access memory',
      'random 10',
      'random forest 1-10',
      'random color',
      'uuid v7 spec',
      'uuid v7',
      'guid partition table',
      'lorem',
      'lorem ipsum meaning',
      '1-10',
      '',
    ]) {
      expect(parseRandom(q), q).toBeNull();
    }
  });
});

describe('randomInt', () => {
  it('rejects draws that would bias the low numbers', () => {
    // 2^32 = 6 * 715827882 + 4, so the top four words are thrown away.
    expect(randomInt(1, 6, words(2 ** 32 - 1, 2 ** 32 - 4, 7))).toBe(2);
    expect(randomInt(1, 6, words(2 ** 32 - 5))).toBe(6);
  });

  it('spans ranges wider than 32 bits', () => {
    expect(randomInt(0, 1e12, words(0, 5))).toBe(5);
    expect(randomInt(0, 2 ** 53 - 1, words(2 ** 32 - 1, 2 ** 32 - 1))).toBe(2 ** 53 - 1);
  });

  it('reaches both ends and stays inside', () => {
    const seen = new Set(Array.from({ length: 500 }, () => randomInt(-2, 2)));
    expect([...seen].sort((a, b) => a - b)).toEqual([-2, -1, 0, 1, 2]);
    expect(randomInt(7, 7)).toBe(7);
  });

  it('refuses empty and oversized ranges', () => {
    expect(() => randomInt(2, 1)).toThrow(RangeError);
    expect(() => randomInt(-(2 ** 53) + 1, 2 ** 53 - 1)).toThrow(RangeError);
    expect(() => randomInt(0.5, 2)).toThrow(RangeError);
  });
});

describe('generators', () => {
  it('rolls dice within their sides', () => {
    const faces = rollDice(100, 4);
    expect(faces).toHaveLength(100);
    expect(faces.every((face) => face >= 1 && face <= 4)).toBe(true);
  });

  it('draws numbers with decimals', () => {
    expect(randomBetween(0.07, 0.07, 2)).toBe(0.07);
    expect(randomBetween(1, 2, 0)).toBeGreaterThanOrEqual(1);
    expect(randomBetween(1.2, 1.8, 0)).toBeNull();
    expect(randomBetween(5, 1)).toBeNull();
    expect(randomBetween(NaN, 1)).toBeNull();
    expect(randomBetween(0, 1e12, 6)).toBeNull();
  });

  it('builds passwords with every chosen set', () => {
    const sets = characterSets(ALL, true);
    for (let i = 0; i < 50; i++) {
      const password = generatePassword(8, sets);
      expect(password).toHaveLength(8);
      expect(password).not.toMatch(/[Il1O0o]/);
      for (const set of sets) expect([...password].some((c) => set.includes(c))).toBe(true);
    }
    expect(generatePassword(20, [])).toBe('');
  });

  it('estimates strength in bits', () => {
    expect(passwordBits(10, ['abcdefghijklmnopqrstuvwxyz'])).toBeCloseTo(10 * Math.log2(26));
    // Of the 16 strings of length 4 over "ab", two miss a letter.
    expect(passwordBits(4, ['a', 'b'])).toBeCloseTo(Math.log2(14));
    expect(passwordBits(128, characterSets(ALL, false))).toBeGreaterThan(800);
    expect(passwordBits(20, [])).toBe(0);
  });

  it('makes version 4 UUIDs', () => {
    expect(uuid()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('writes the asked number of paragraphs', () => {
    const text = loremIpsum(4);
    expect(text).toHaveLength(4);
    expect(text[0]).toMatch(/^Lorem ipsum dolor sit amet/);
  });
});

describe('random instant answer', () => {
  it('is registered', () => {
    expect(matchInstant('flip a coin', { currency: true, homeCurrency: 'HUF' })).toEqual({
      answer: randomAnswer,
      match: { mode: 'coin' },
    });
  });
});
