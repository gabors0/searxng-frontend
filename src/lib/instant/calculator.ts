// Arithmetic typed into the search box, such as "2+2*3" or "15% of 80". The CSP forbids eval, so this is a
// small recursive-descent parser, which computes as it reads.

export interface Calculation {
  expression: string;
}

export type AngleMode = 'rad' | 'deg';

interface Token {
  type: 'number' | 'name' | 'op';
  text: string;
}

const FUNCTIONS = new Set(['sqrt', 'sin', 'cos', 'tan', 'log', 'ln', 'abs', 'round', 'floor', 'ceil']);
const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E };
const SPELLINGS: Record<string, string> = { '×': '*', '÷': '/', '−': '-', '**': '^', 'π': 'pi', '√': 'sqrt' };

// Also bounds how deep the parser can recurse.
const MAX_LENGTH = 200;

function tokenize(expression: string): Token[] | null {
  if (expression.length > MAX_LENGTH) return null;
  const tokens: Token[] = [];
  const pattern = /\s*(?:(\d+(?:\.\d+)?(?:e[+-]?\d+)?|\.\d+)(?![.\d])|(\*\*|[-+*/^!%(),×÷−√π])|([a-z]+))/y;
  const text = expression.toLowerCase().trimEnd();
  while (pattern.lastIndex < text.length) {
    const found = pattern.exec(text);
    if (!found) return null;
    const [, number, symbol, word] = found;
    if (number !== undefined) {
      tokens.push({ type: 'number', text: number });
      continue;
    }
    const name = word ?? SPELLINGS[symbol!] ?? symbol!;
    if (FUNCTIONS.has(name) || Object.hasOwn(CONSTANTS, name) || name === 'of') {
      tokens.push({ type: name === 'of' ? 'op' : 'name', text: name });
    } else if (word === undefined) {
      tokens.push({ type: 'op', text: name });
    } else {
      return null;
    }
  }
  return tokens;
}

// Differences far below the size of their operands are float noise, as in 0.3 - 0.2 - 0.1.
function add(a: number, b: number): number {
  const sum = a + b;
  return Math.abs(sum) < Math.abs(a) * 1e-15 ? 0 : sum;
}

function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0 || n > 170) return NaN;
  let product = 1;
  for (let i = 2; i <= n; i++) product *= i;
  return product;
}

// Halves round away from zero, and 1.005 rounds up although its float lies just below.
function round(x: number, places = 0): number {
  if (!Number.isInteger(places) || Math.abs(places) > 100) return NaN;
  const scale = 10 ** places;
  return (Math.sign(x) * Math.round(Math.abs(x) * scale * (1 + Number.EPSILON))) / scale;
}

function trig(name: 'sin' | 'cos' | 'tan', x: number, mode: AngleMode): number {
  const angle = mode === 'deg' ? (x * Math.PI) / 180 : x;
  // sin(pi) comes out as 1.2e-16 rather than 0.
  const snap = (v: number) => (Math.abs(angle) > 1 && Math.abs(v) < Math.abs(angle) * 1e-15 ? 0 : v);
  if (name === 'tan' && snap(Math.cos(angle)) === 0) return NaN;
  return snap(Math[name](angle));
}

function apply(name: string, args: number[], mode: AngleMode): number {
  const [x, places] = args as [number, number | undefined];
  if (args.length > (name === 'round' ? 2 : 1)) return NaN;
  switch (name) {
    case 'sin':
    case 'cos':
    case 'tan':
      return trig(name, x, mode);
    case 'round':
      return round(x, places);
    case 'log':
      return Math.log10(x);
    case 'ln':
      return Math.log(x);
    default:
      return Math[name as 'sqrt' | 'abs' | 'floor' | 'ceil'](x);
  }
}

// A percentage keeps its mark until it is used, so that "80 - 15%" can take 15% of the 80.
interface Value {
  n: number;
  percent?: boolean;
}

interface Parsed {
  value: number;
  // Whether there is anything to calculate. A lone number, constant or percentage is an ordinary search.
  calculates: boolean;
}

// null for a syntax error. Arithmetic errors give a value that isn't finite.
function parse(expression: string, mode: AngleMode): Parsed | null {
  const tokens = tokenize(expression);
  if (!tokens) return null;
  let at = 0;
  let calculates = false;

  const peek = () => tokens[at]?.text;
  const accept = (text: string) => peek() === text && ++at > 0;
  const expect = (text: string) => {
    if (!accept(text)) throw new SyntaxError();
  };

  function sum(): number {
    let total = term().n;
    while (peek() === '+' || peek() === '-') {
      const sign = tokens![at++]!.text === '+' ? 1 : -1;
      const next = term();
      total = add(total, sign * (next.percent ? total * next.n : next.n));
      calculates = true;
    }
    return total;
  }

  function term(): Value {
    let left = unary();
    for (;;) {
      const next = tokens![at];
      // Never before a number, or "06 30 123" would multiply.
      const implicit = next !== undefined && (next.text === '(' || next.type === 'name');
      if (accept('*')) left = { n: left.n * unary().n };
      else if (accept('/')) {
        const divisor = unary().n;
        left = { n: divisor === 0 ? NaN : left.n / divisor };
      } else if (left.percent && accept('of')) left = { n: left.n * unary().n };
      else if (implicit) {
        left = { n: left.n * unary().n };
        // "5e" is more likely a name than five times e.
        if (next.text === 'e') continue;
      } else return left;
      calculates = true;
    }
  }

  function unary(): Value {
    if (accept('-')) {
      const { n, percent } = unary();
      return { n: -n, percent };
    }
    if (accept('+')) return unary();
    return power();
  }

  function power(): Value {
    const base = postfix();
    if (!accept('^')) return base;
    calculates = true;
    const exponent = unary().n;
    // NaN ** 0 is 1, which would hide the error.
    return { n: Number.isNaN(base.n) ? NaN : base.n ** exponent };
  }

  function postfix(): Value {
    let value: Value = { n: primary() };
    for (;;) {
      if (accept('!')) {
        value = { n: factorial(value.n) };
        calculates = true;
      } else if (accept('%')) value = { n: value.n / 100, percent: true };
      else return value;
    }
  }

  function primary(): number {
    const token = tokens![at++];
    if (!token) throw new SyntaxError();
    if (token.type === 'number') return Number(token.text);
    if (token.text === '(') {
      const inner = sum();
      expect(')');
      return inner;
    }
    if (token.type !== 'name') throw new SyntaxError();
    if (Object.hasOwn(CONSTANTS, token.text)) return CONSTANTS[token.text]!;
    calculates = true;
    // The keypad's √ may stand before a bare number.
    if (token.text === 'sqrt' && peek() !== '(') return Math.sqrt(unary().n);
    expect('(');
    const args = [sum()];
    while (accept(',')) args.push(sum());
    expect(')');
    return apply(token.text, args, mode);
  }

  try {
    const value = sum();
    return at === tokens.length ? { value, calculates } : null;
  } catch {
    return null;
  }
}

export function evaluate(expression: string, mode: AngleMode): number | null {
  const value = parse(expression, mode)?.value;
  return value !== undefined && Number.isFinite(value) ? value : null;
}

// Text that parses as arithmetic but is usually searched for: phone numbers, dates, year and page ranges, and
// idioms such as "24/7" or "9/11".
function looksLikeSomethingElse(text: string): boolean {
  // Leading zeros belong to phone numbers and codes, not to amounts.
  if (/(?<![\d.])0\d/.test(text)) return true;
  // Three or more numbers joined only by hyphens or slashes.
  if (/^\d+([-/])\d+(\1\d+)+$/.test(text)) return true;
  if (/^(19|20)\d\d\s*-\s*((19|20)\d\d|\d\d)$/.test(text)) return true;
  if (/^\d+(\.\d+)?-\d+(\.\d+)?$/.test(text)) return true;
  const slash = /^(\d+)\/(\d+)$/.exec(text);
  // Dates and fractions, and the likes of "50/50".
  return slash !== null && (slash[1] === slash[2] || (Number(slash[1]) <= 31 && Number(slash[2]) <= 31));
}

export function parseCalculation(query: string): Calculation | null {
  let text = query.trim().replace(/\s*\?+$/, '');
  if (text.length > MAX_LENGTH) return null;
  // A leading or trailing "=" or "calculate" says it is meant as arithmetic, whatever else it looks like.
  const asked = /^(?:=|calculate\b|calc\b)\s*|\s*=$/i;
  const explicit = asked.test(text);
  text = text.replace(asked, '').replace(/^what(?:'s|’s| is)\s+/i, '');
  if (!explicit && looksLikeSomethingElse(text)) return null;
  return parse(text, 'rad')?.calculates ? { expression: text } : null;
}

const DISPLAY: Record<string, string> = { '*': '×', '/': '÷', '-': '−', pi: 'π', sqrt: '√' };

// "2+2*3" as "2 + 2 × 3". Only meaningful for an expression that evaluates.
export function normalizeExpression(expression: string): string {
  let out = '';
  let afterValue = false;
  for (const { type, text } of tokenize(expression) ?? []) {
    const shown = DISPLAY[text] ?? text;
    const binary = text === 'of' || (afterValue && '+-*/'.includes(text));
    out += binary ? ` ${shown} ` : text === ',' ? ', ' : shown;
    afterValue = type === 'number' || Object.hasOwn(CONSTANTS, text) || text === ')' || text === '!' || text === '%';
  }
  return out;
}

// 12 significant digits hide the float noise of results such as 0.1 + 0.2.
export function plainResult(value: number): string {
  return String(Number(value.toPrecision(12)));
}

export function formatResult(value: number, locale?: string): string {
  const rounded = Number(value.toPrecision(12));
  const size = Math.abs(rounded);
  if (size >= 1e12 || (size !== 0 && size < 1e-6)) return rounded.toExponential();
  return new Intl.NumberFormat(locale, { maximumSignificantDigits: 12 }).format(rounded);
}
