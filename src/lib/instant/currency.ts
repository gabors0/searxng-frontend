// Currency conversions typed into the search box, such as "25 gbp to huf", converted with the European Central
// Bank's daily reference rates. Frankfurter serves them; the Caddyfile proxies it as /fx, because the CSP only
// lets the page connect to its own origin.

export interface Conversion {
  amount: number;
  from: string;
  to: string;
}

// Every currency the ECB publishes a reference rate for. Frankfurter's /v1/currencies lists the same.
export const CURRENCIES = [
  'AUD', 'BRL', 'CAD', 'CHF', 'CNY', 'CZK', 'DKK', 'EUR', 'GBP', 'HKD', 'HUF', 'IDR', 'ILS', 'INR', 'ISK',
  'JPY', 'KRW', 'MXN', 'MYR', 'NOK', 'NZD', 'PHP', 'PLN', 'RON', 'SEK', 'SGD', 'THB', 'TRY', 'USD', 'ZAR',
] as const;

const CODES = new Set<string>(CURRENCIES);

// The countries offered as home: the euro area, then the others whose money the ECB publishes a rate for.
const COUNTRY_CURRENCIES: Record<string, (typeof CURRENCIES)[number]> = {
  AT: 'EUR', BE: 'EUR', BG: 'EUR', CY: 'EUR', DE: 'EUR', EE: 'EUR', ES: 'EUR', FI: 'EUR', FR: 'EUR', GR: 'EUR',
  HR: 'EUR', IE: 'EUR', IT: 'EUR', LT: 'EUR', LU: 'EUR', LV: 'EUR', MT: 'EUR', NL: 'EUR', PT: 'EUR', SI: 'EUR',
  SK: 'EUR', AU: 'AUD', BR: 'BRL', CA: 'CAD', CH: 'CHF', CN: 'CNY', CZ: 'CZK', DK: 'DKK', GB: 'GBP', HK: 'HKD',
  HU: 'HUF', ID: 'IDR', IL: 'ILS', IN: 'INR', IS: 'ISK', JP: 'JPY', KR: 'KRW', LI: 'CHF', MX: 'MXN', MY: 'MYR',
  NO: 'NOK', NZ: 'NZD', PH: 'PHP', PL: 'PLN', RO: 'RON', SE: 'SEK', SG: 'SGD', TH: 'THB', TR: 'TRY', US: 'USD',
  ZA: 'ZAR',
};

const regions = new Intl.DisplayNames(['en'], { type: 'region' });

export const HOME_COUNTRIES: { id: string; label: string }[] = Object.entries(COUNTRY_CURRENCIES)
  .map(([id, code]) => ({ id, label: `${regions.of(id) ?? id} (${code})` }))
  .sort((a, b) => a.label.localeCompare(b.label));

// '' for no country, which leaves lone amounts to the web search.
export function homeCurrencyOf(country: string): string {
  return Object.hasOwn(COUNTRY_CURRENCIES, country) ? (COUNTRY_CURRENCIES[country] ?? '') : '';
}

// Symbols and names people type instead of codes, in English and Hungarian. Ambiguous ones, like "kr" or
// "peso", are left out rather than guessed.
const ALIASES: Record<string, string> = {
  '€': 'EUR', euro: 'EUR', euros: 'EUR', 'euró': 'EUR',
  '£': 'GBP', pound: 'GBP', pounds: 'GBP', quid: 'GBP', sterling: 'GBP', font: 'GBP',
  '$': 'USD', 'us$': 'USD', dollar: 'USD', dollars: 'USD', bucks: 'USD', 'dollár': 'USD',
  ft: 'HUF', forint: 'HUF', forints: 'HUF',
  fr: 'CHF', franc: 'CHF', francs: 'CHF', frank: 'CHF',
  'zł': 'PLN', zloty: 'PLN', zlotys: 'PLN', zlotych: 'PLN', 'zloti': 'PLN',
  'kč': 'CZK', koruna: 'CZK', korun: 'CZK',
  '¥': 'JPY', yen: 'JPY', jen: 'JPY',
  yuan: 'CNY', rmb: 'CNY', renminbi: 'CNY', 'jüan': 'CNY',
  '₹': 'INR', rupee: 'INR', rupees: 'INR', 'rúpia': 'INR',
  '₩': 'KRW', won: 'KRW',
  '₺': 'TRY', lira: 'TRY', 'líra': 'TRY',
  '₪': 'ILS', shekel: 'ILS', shekels: 'ILS',
  lei: 'RON', leu: 'RON', lej: 'RON',
  rand: 'ZAR',
  reais: 'BRL', 'r$': 'BRL',
  'a$': 'AUD', 'c$': 'CAD', 'ca$': 'CAD', 'hk$': 'HKD', 'nz$': 'NZD', 's$': 'SGD',
};

// A Hungarian target often carries a case ending: "forintban", "euróra", "huf-ban".
const HUNGARIAN_ENDING = /-?(?:ban|ben|ra|re)$/;

function currency(word: string | undefined, hungarianEnding = false): string | undefined {
  if (!word) return undefined;
  const direct = CODES.has(word.toUpperCase()) ? word.toUpperCase() : Object.hasOwn(ALIASES, word) ? ALIASES[word] : undefined;
  if (direct || !hungarianEnding) return direct;
  return currency(word.replace(HUNGARIAN_ENDING, ''));
}

function isCode(word: string): boolean {
  return CODES.has(word.toUpperCase());
}

// "1,000.50", "1.000,50", "2,5", "10 000", "1'000". A lone separator before exactly three digits groups thousands.
export function parseAmount(text: string): number | undefined {
  let s = text.replace(/[\s'’]/g, '');
  if (!/^\d[\d.,]*$/.test(s) || /[.,]$/.test(s)) return undefined;
  const comma = s.lastIndexOf(',');
  const dot = s.lastIndexOf('.');
  if (comma !== -1 && dot !== -1) {
    const decimal = comma > dot ? ',' : '.';
    const group = decimal === ',' ? '.' : ',';
    s = s.split(group).join('').replace(decimal, '.');
  } else if (comma !== -1 || dot !== -1) {
    const separator = comma !== -1 ? ',' : '.';
    const grouped = new RegExp(`^\\d{1,3}(\\${separator}\\d{3})+$`);
    const several = s.split(separator).length > 2;
    s = grouped.test(s) && (separator === ',' || several) ? s.split(separator).join('') : s.replace(',', '.');
  }
  const value = Number(s);
  return Number.isFinite(value) && s.split('.').length <= 2 ? value : undefined;
}

const MULTIPLIERS: Record<string, number> = { k: 1e3, m: 1e6, ezer: 1e3, thousand: 1e3, million: 1e6, millió: 1e6 };

// The source side: an amount with a currency before or after it, or a currency alone, which means one unit.
function parseSource(text: string): { amount?: number; from: string } | undefined {
  const match = /^(\D*?)\s*(\d[\d.,'’ ]*\d|\d)?\s*(\D*)$/.exec(text);
  if (!match) return undefined;
  const [, before = '', digits, rest = ''] = match;
  const prefix = before.trim();
  let after = rest.trim();
  let amount = digits === undefined ? undefined : parseAmount(digits);
  if (digits !== undefined && amount === undefined) return undefined;

  // "1.5k huf". The multiplier needs a space or the end after it, so "25kč" stays koruna.
  const multiplied = /^(k|m|ezer|thousand|million|millió)(?:\s+(.*))?$/.exec(after);
  if (amount !== undefined && multiplied?.[1] && currency(multiplied[2] ?? prefix)) {
    amount *= MULTIPLIERS[multiplied[1]] ?? 1;
    after = multiplied[2] ?? '';
  }

  if (prefix && after) return undefined;
  const from = currency(prefix || after);
  return from ? { amount, from } : undefined;
}

const LEADING_WORDS = /^(?:convert|how much is|what is|what's|exchange|váltás|átváltás|mennyi)\s+/;

const SEPARATED = /^(.+?)\s*(?:\s(?:to|in|into)\s|=>|->|=|→)\s*(\S+)$/;
const SPACED = /^(.+) (\S+)$/;
// home is the currency a lone amount such as "20 eur" converts to, or '' to leave it to the web search.
export function parseConversion(query: string, home = ''): Conversion | null {
  const s = query.trim().toLowerCase().replace(/\s*\?$/, '').replace(LEADING_WORDS, '').replace(/\s+/g, ' ');
  if (s.length > 60) return null;
  return parsePair(s) ?? (home ? parseLone(s, home) : null);
}

function parsePair(s: string): Conversion | null {
  // The source and the target, split by a word or sign, or else by the last space.
  let match = SEPARATED.exec(s);
  const separated = match !== null;
  match ??= SPACED.exec(s);
  const left = match?.[1]?.trim();
  const right = match?.[2];
  if (!left || !right) return null;
  const source = parseSource(left);
  const to = currency(right, true);
  if (!source || !to || source.from === to) return null;
  // Without an amount, two names alone ("euro dollar") read more like a search than a request.
  if (source.amount === undefined && !separated && !(isCode(left) && isCode(right))) return null;
  return conversion(source.amount ?? 1, source.from, to);
}

// An amount is required here: a currency's name alone is a search.
function parseLone(s: string, home: string): Conversion | null {
  const source = parseSource(s);
  if (source?.amount === undefined || source.from === home) return null;
  return conversion(source.amount, source.from, home);
}

function conversion(amount: number, from: string, to: string): Conversion | null {
  return amount > 0 && amount < 1e15 ? { amount, from, to } : null;
}

export interface Rates {
  base: string;
  date: string;
  rates: Record<string, number>;
}

const RATE_LIFETIME = 60 * 60 * 1000;
const cache = new Map<string, { at: number; rates: Promise<Rates> }>();

// Rates against one base, all currencies at once, so changing the target needs no new request. One request per
// base an hour is plenty for rates that change once a working day.
export function fetchRates(base: string): Promise<Rates> {
  const cached = cache.get(base);
  if (cached && Date.now() - cached.at < RATE_LIFETIME) return cached.rates;
  const rates = request(base);
  cache.set(base, { at: Date.now(), rates });
  rates.catch(() => cache.delete(base));
  return rates;
}

async function request(base: string): Promise<Rates> {
  let response: Response;
  try {
    response = await fetch(`/fx/v1/latest?${new URLSearchParams({ base })}`);
  } catch {
    throw new Error("Couldn't reach the exchange rate service.");
  }
  if (!response.ok || !response.headers.get('content-type')?.includes('json')) {
    throw new Error(`Exchange rates failed with status ${response.status}.`);
  }
  const body = await response.json();
  if (typeof body?.date !== 'string' || typeof body?.rates !== 'object') throw new Error('Exchange rates came back damaged.');
  return { base, date: body.date, rates: { ...body.rates, [base]: 1 } };
}
