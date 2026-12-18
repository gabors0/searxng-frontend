// Coin flips, dice, numbers, letters, UUIDs, passwords and filler text, such as "roll 3d8+2", made in the page.
// All randomness comes from crypto.getRandomValues. Colours are left to the colour widget.

export type RandomMatch =
  | { mode: 'coin' }
  | { mode: 'dice'; count: number; sides: number; modifier: number }
  | { mode: 'number'; min: number; max: number }
  | { mode: 'letter' }
  | { mode: 'uuid' }
  | { mode: 'password'; length: number }
  | { mode: 'lorem'; paragraphs: number };

export const DICE_LIMITS = { count: 100, sides: 1000, modifier: 10000 } as const;
export const PASSWORD_LENGTH = { min: 8, max: 128, initial: 20 } as const;
export const MAX_PARAGRAPHS = 20;
// Keeps ranges well inside what a double counts exactly.
const MAX_BOUND = 1e12;

export function validDice(count: number, sides: number, modifier: number): boolean {
  return (
    Number.isInteger(count) && count >= 1 && count <= DICE_LIMITS.count &&
    Number.isInteger(sides) && sides >= 2 && sides <= DICE_LIMITS.sides &&
    Number.isInteger(modifier) && Math.abs(modifier) <= DICE_LIMITS.modifier
  );
}

// Without "roll" only the usual dice count, and only d20 and d100 without a number in front: "d3" is a library
// and "d6" a camera.
const BARE_DICE = /^(?:\d+d(?:4|6|8|10|12|20|100)|d(?:20|100))(?: ?[+-] ?\d+)?$/;
const NOTATION = /^(\d*)d(\d+)(?: ?([+-]) ?(\d+))?$/;

function dice(count: number, sides: number, modifier = 0): RandomMatch | null {
  return validDice(count, sides, modifier) ? { mode: 'dice', count, sides, modifier } : null;
}

function parseDice(s: string): RandomMatch | null {
  if (/^(?:roll (?:a |one )?die|roll a dice|dice roll(?:er)?|roll a d6)$/.test(s)) return dice(1, 6);
  if (/^roll (?:the |some |two |2 )?dice$/.test(s)) return dice(2, 6);
  const rolled = /^roll (?:a |an )?(.+)$/.exec(s)?.[1];
  const notation = rolled ?? (BARE_DICE.test(s) ? s : undefined);
  const match = notation === undefined ? null : NOTATION.exec(notation);
  if (!match) return null;
  const [, count, sides, sign, modifier = '0'] = match;
  return dice(Number(count || 1), Number(sides), (sign === '-' ? -1 : 1) * Number(modifier) || 0);
}

const NUMBER_ALONE = /^(?:(?:generate (?:a )?)?random number(?: generator)?|pick a (?:random )?number)$/;
const NUMBER_RANGE =
  /^(?:(?:generate (?:a )?)?random(?: number)?(?: generator)?|pick a (?:random )?number)(?: between| from)? (-?\d+) ?(?:-|–| to | and ) ?(-?\d+)$/;

function parseNumberQuery(s: string): RandomMatch | null {
  if (NUMBER_ALONE.test(s)) return { mode: 'number', min: 1, max: 100 };
  const match = NUMBER_RANGE.exec(s);
  if (!match) return null;
  const a = Number(match[1]);
  const b = Number(match[2]);
  if (Math.abs(a) > MAX_BOUND || Math.abs(b) > MAX_BOUND) return null;
  return { mode: 'number', min: Math.min(a, b), max: Math.max(a, b) };
}

// "password" alone, or "strong password" without a length, reads as a search for advice.
const PASSWORD = [
  /^(?:generate (?:a |me a )?(?:(?:strong|secure|random) )?password|random password(?: generator)?|(?:(?:strong|secure|random) )?password generator)(?: (\d+)(?: (?:characters?|chars?))?)?$/,
  /^(?:strong|secure) password (\d+)(?: (?:characters?|chars?))?$/,
  /^generate (?:a )?(\d+)[ -](?:character|char) password$/,
];

function parsePassword(s: string): RandomMatch | null {
  for (const pattern of PASSWORD) {
    const match = pattern.exec(s);
    if (!match) continue;
    const length = match[1] === undefined ? PASSWORD_LENGTH.initial : Number(match[1]);
    // A number outside the range, such as a year, means something else was asked.
    return length >= PASSWORD_LENGTH.min && length <= PASSWORD_LENGTH.max ? { mode: 'password', length } : null;
  }
  return null;
}

const LOREM = [
  /^(?:generate )?lorem ipsum(?: generator| text)?(?: (\d+) paragraphs?)?$/,
  /^(?:generate )?(\d+) paragraphs? (?:of )?lorem ipsum$/,
];

function parseLorem(s: string): RandomMatch | null {
  for (const pattern of LOREM) {
    const match = pattern.exec(s);
    if (!match) continue;
    const paragraphs = match[1] === undefined ? 3 : Number(match[1]);
    return paragraphs >= 1 && paragraphs <= MAX_PARAGRAPHS ? { mode: 'lorem', paragraphs } : null;
  }
  return null;
}

export function parseRandom(query: string): RandomMatch | null {
  if (query.length > 60) return null;
  const s = query.trim().toLowerCase().replace(/\s+/g, ' ').replace(/ ?[?!.]$/, '');
  if (/^(?:flip (?:a )?coin|toss (?:a )?coin|coin[ -]?(?:flip(?:per)?|toss)|heads or tails)$/.test(s)) return { mode: 'coin' };
  if (/^(?:(?:pick a )?random letter(?: generator)?|generate (?:a )?random letter)$/.test(s)) return { mode: 'letter' };
  if (/^(?:(?:generate (?:a |an )?|random |new )?(?:uuid|guid)(?: ?v4)?|(?:uuid|guid)(?: v4)? generator)$/.test(s)) {
    return { mode: 'uuid' };
  }
  return parseDice(s) ?? parseNumberQuery(s) ?? parsePassword(s) ?? parseLorem(s);
}

// Fills the words with random bits; swapped out in tests.
export type Source = (words: Uint32Array<ArrayBuffer>) => void;
const secure: Source = (words) => void crypto.getRandomValues(words);

// A whole number from min to max, both included. Draws past the last full multiple of the range are thrown
// away, as taking them modulo the range would favour the low numbers.
export function randomInt(min: number, max: number, source: Source = secure): number {
  const range = max - min + 1;
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || !(range >= 1 && range <= 2 ** 53)) {
    throw new RangeError('Range too wide or empty.');
  }
  const wide = range > 2 ** 32;
  const span = wide ? 2 ** 53 : 2 ** 32;
  const limit = span - (span % range);
  const words = new Uint32Array(wide ? 2 : 1);
  let value: number;
  do {
    source(words);
    value = wide ? (words[0]! >>> 11) * 2 ** 32 + words[1]! : words[0]!;
  } while (value >= limit);
  return min + (value % range);
}

export function pick<T>(items: ArrayLike<T>, source: Source = secure): T {
  return items[randomInt(0, items.length - 1, source)]!;
}

export function rollDice(count: number, sides: number, source: Source = secure): number[] {
  return Array.from({ length: count }, () => randomInt(1, sides, source));
}

// A number from min to max with that many decimal places, or null when the range holds none or is too wide.
export function randomBetween(min: number, max: number, decimals = 0, source: Source = secure): number | null {
  const scale = 10 ** decimals;
  // 0.07 * 100 is a hair over 7, which must not round up to 8.
  const steps = (value: number, round: (x: number) => number) => {
    const scaled = value * scale;
    const nearest = Math.round(scaled);
    return Math.abs(scaled - nearest) <= Math.abs(scaled) * Number.EPSILON * 4 ? nearest : round(scaled);
  };
  const low = steps(min, Math.ceil);
  const high = steps(max, Math.floor);
  if (!Number.isSafeInteger(low) || !Number.isSafeInteger(high) || low > high || high - low >= 2 ** 53) return null;
  return randomInt(low, high, source) / scale;
}

export const CHARACTER_SETS = {
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  lower: 'abcdefghijklmnopqrstuvwxyz',
  digits: '0123456789',
  symbols: '!@#$%^&*()-_=+[]{};:,.?/',
} as const;

export type CharacterSet = keyof typeof CHARACTER_SETS;
const LOOK_ALIKES = /[Il1O0o]/g;

export function characterSets(chosen: Record<CharacterSet, boolean>, avoidLookAlikes: boolean): string[] {
  return (Object.keys(CHARACTER_SETS) as CharacterSet[])
    .filter((name) => chosen[name])
    .map((name) => (avoidLookAlikes ? CHARACTER_SETS[name].replace(LOOK_ALIKES, '') : CHARACTER_SETS[name]));
}

// Has at least one character of every set, as sign-up forms often demand. Whole passwords are redrawn rather
// than patched, so every one that qualifies stays equally likely. Needs length >= sets.length.
export function generatePassword(length: number, sets: string[], source: Source = secure): string {
  const pool = sets.join('');
  if (!pool || length < sets.length) return '';
  let password: string;
  do {
    password = Array.from({ length }, () => pick(pool, source)).join('');
  } while (!sets.every((set) => [...password].some((c) => set.includes(c))));
  return password;
}

// Bits of entropy: log2 of how many passwords qualify, counted by inclusion and exclusion of the missing sets.
export function passwordBits(length: number, sets: string[]): number {
  const pool = sets.join('').length;
  if (!pool || length < sets.length) return 0;
  let count = 0;
  for (let missing = 0; missing < 1 << sets.length; missing++) {
    let size = pool;
    let sign = 1;
    sets.forEach((set, i) => {
      if (missing & (1 << i)) {
        size -= set.length;
        sign = -sign;
      }
    });
    count += sign * size ** length;
  }
  return Math.log2(count);
}

export function strengthLabel(bits: number): string {
  return bits < 50 ? 'weak' : bits < 70 ? 'fair' : bits < 100 ? 'strong' : 'very strong';
}

export function uuid(): string {
  // randomUUID only exists on secure origins, and a self-hosted page may be on plain HTTP.
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const OPENING = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit.';

const WORDS = (
  'ad adipiscing aliqua aliquip amet anim aute cillum commodo consectetur consequat culpa cupidatat deserunt ' +
  'do dolor dolore duis ea eiusmod elit enim esse est et eu ex excepteur exercitation fugiat id in incididunt ' +
  'ipsum irure labore laboris laborum lorem magna minim mollit nisi non nostrud nulla occaecat officia pariatur ' +
  'proident qui quis reprehenderit sed sint sit sunt tempor ullamco ut velit veniam voluptate'
).split(' ');

export function loremIpsum(paragraphs: number, source: Source = secure): string[] {
  const sentence = () => {
    const words = Array.from({ length: randomInt(6, 14, source) }, () => pick(WORDS, source)).join(' ');
    return `${words[0]!.toUpperCase()}${words.slice(1)}.`;
  };
  return Array.from({ length: paragraphs }, (_, i) => {
    const sentences = Array.from({ length: randomInt(4, 7, source) }, sentence);
    if (i === 0) sentences[0] = OPENING;
    return sentences.join(' ');
  });
}
