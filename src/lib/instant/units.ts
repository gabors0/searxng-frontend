// Unit conversions typed into the search box, such as "5 km to miles" or "100°F in C", worked out on the page.
import { parseAmount } from './currency';

export type Category =
  | 'length' | 'mass' | 'temperature' | 'volume' | 'area' | 'speed'
  | 'time' | 'data' | 'pressure' | 'energy' | 'power' | 'angle';

export interface Unit {
  id: string;
  category: Category;
  // The heading it sits under in the card's selects.
  group: string;
  symbol: string;
  label: string;
  // In the category's base unit: base = (value + offset) * factor. Only temperatures have an offset.
  factor: number;
  offset: number;
}

export interface UnitConversion {
  amount: number;
  from: string;
  to: string;
}

export const UNITS: Unit[] = [];
const BY_ID = new Map<string, Unit>();
// Symbols whose case carries meaning, looked up as typed, before the case-blind names.
const EXACT = new Map<string, string[]>();
const NAMES = new Map<string, string[]>();

function alias(table: Map<string, string[]>, name: string, id: string) {
  table.set(name, [...(table.get(name) ?? []), id]);
}

// names is a "|" separated list, matched in any case.
function unit(category: Category, group: string, id: string, symbol: string, label: string, factor: number, names: string, offset = 0) {
  const entry = { id, category, group, symbol, label, factor, offset };
  UNITS.push(entry);
  BY_ID.set(id, entry);
  if (names) for (const name of names.split('|')) alias(NAMES, name, id);
}

const METRIC = 'Metric';
const IMPERIAL = 'US & imperial';
const OTHER = 'Other';

// Base: metre.
unit('length', METRIC, 'nm', 'nm', 'nanometres', 1e-9, 'nm|nanometer|nanometers|nanometre|nanometres');
unit('length', METRIC, 'um', 'µm', 'micrometres', 1e-6, 'um|µm|μm|micrometer|micrometers|micrometre|micrometres|micron|microns');
unit('length', METRIC, 'mm', 'mm', 'millimetres', 0.001, 'mm|millimeter|millimeters|millimetre|millimetres|milliméter');
unit('length', METRIC, 'cm', 'cm', 'centimetres', 0.01, 'cm|centimeter|centimeters|centimetre|centimetres|centi|centiméter');
unit('length', METRIC, 'dm', 'dm', 'decimetres', 0.1, 'dm|decimeter|decimeters|decimetre|decimetres|deciméter');
unit('length', METRIC, 'm', 'm', 'metres', 1, 'm|meter|meters|metre|metres|méter');
unit('length', METRIC, 'km', 'km', 'kilometres', 1000, 'km|kms|kilometer|kilometers|kilometre|kilometres|kilométer');
unit('length', IMPERIAL, 'in', 'in', 'inches', 0.0254, 'in|inch|inches|"|″|hüvelyk');
unit('length', IMPERIAL, 'ft', 'ft', 'feet', 0.3048, "ft|foot|feet|'|′|láb");
unit('length', IMPERIAL, 'yd', 'yd', 'yards', 0.9144, 'yd|yds|yard|yards');
unit('length', IMPERIAL, 'mi', 'mi', 'miles', 1609.344, 'mi|mile|miles|mérföld');
unit('length', OTHER, 'nmi', 'nmi', 'nautical miles', 1852, 'nmi|nautical mile|nautical miles');

// Base: kilogram.
unit('mass', METRIC, 'mg', 'mg', 'milligrams', 1e-6, 'mg|milligram|milligrams|milligramme|milligrammes|milligramm');
unit('mass', METRIC, 'ug', 'µg', 'micrograms', 1e-9, 'ug|µg|μg|microgram|micrograms');
unit('mass', METRIC, 'g', 'g', 'grams', 0.001, 'g|gram|grams|gramme|grammes|gramm');
unit('mass', METRIC, 'dag', 'dag', 'decagrams', 0.01, 'dag|dkg|decagram|decagrams|dekagram|dekagrams|dekagramm');
unit('mass', METRIC, 'kg', 'kg', 'kilograms', 1, 'kg|kgs|kilo|kilos|kilogram|kilograms|kilogramme|kilogrammes|kilogramm');
unit('mass', METRIC, 't', 't', 'tonnes', 1000, 't|tonne|tonnes|metric ton|metric tons|tonna');
unit('mass', IMPERIAL, 'oz', 'oz', 'ounces', 0.028349523125, 'oz|ounce|ounces|uncia');
unit('mass', IMPERIAL, 'lb', 'lb', 'pounds', 0.45359237, 'lb|lbs|pound|pounds');
unit('mass', IMPERIAL, 'st', 'st', 'stone', 6.35029318, 'st|stone|stones');
unit('mass', IMPERIAL, 'ton', 'ton', 'US tons', 907.18474, 'ton|tons|short ton|short tons|us ton|us tons');
unit('mass', IMPERIAL, 'longton', 'long ton', 'imperial tons', 1016.0469088, 'long ton|long tons|imperial ton|imperial tons|uk ton|uk tons');

// Base: kelvin.
unit('temperature', METRIC, 'C', '°C', 'Celsius', 1, 'c|℃|celsius|centigrade', 273.15);
unit('temperature', IMPERIAL, 'F', '°F', 'Fahrenheit', 5 / 9, 'f|℉|fahrenheit', 459.67);
unit('temperature', OTHER, 'K', 'K', 'kelvin', 1, 'k|kelvin|kelvins');

// Base: litre. Kitchen and pub measures are US unless "uk" or "imperial" says otherwise.
unit('volume', METRIC, 'ml', 'mL', 'millilitres', 0.001, 'ml|milliliter|milliliters|millilitre|millilitres|milliliteres');
unit('volume', METRIC, 'cl', 'cL', 'centilitres', 0.01, 'cl|centiliter|centiliters|centilitre|centilitres');
unit('volume', METRIC, 'dl', 'dL', 'decilitres', 0.1, 'dl|deciliter|deciliters|decilitre|decilitres|deci');
unit('volume', METRIC, 'l', 'L', 'litres', 1, 'l|liter|liters|litre|litres');
unit('volume', METRIC, 'hl', 'hL', 'hectolitres', 100, 'hl|hectoliter|hectoliters|hectolitre|hectolitres');
unit('volume', METRIC, 'cm3', 'cm³', 'cubic centimetres', 0.001, 'cc|ccm');
unit('volume', METRIC, 'm3', 'm³', 'cubic metres', 1000, 'cbm');
unit('volume', METRIC, 'mcup', 'metric cup', 'metric cups', 0.25, 'metric cup|metric cups');
unit('volume', IMPERIAL, 'tsp', 'tsp', 'US teaspoons', 0.00492892159375, 'tsp|teaspoon|teaspoons');
unit('volume', IMPERIAL, 'tbsp', 'tbsp', 'US tablespoons', 0.01478676478125, 'tbsp|tbs|tablespoon|tablespoons');
unit('volume', IMPERIAL, 'floz', 'fl oz', 'US fluid ounces', 0.0295735295625, 'floz|fl oz|fluid ounce|fluid ounces|oz|ounce|ounces');
unit('volume', IMPERIAL, 'cup', 'cup', 'US cups', 0.2365882365, 'cup|cups');
unit('volume', IMPERIAL, 'pt', 'pt', 'US pints', 0.473176473, 'pt|pint|pints|us pint|us pints');
unit('volume', IMPERIAL, 'qt', 'qt', 'US quarts', 0.946352946, 'qt|quart|quarts');
unit('volume', IMPERIAL, 'gal', 'gal', 'US gallons', 3.785411784, 'gal|gallon|gallons|us gallon|us gallons');
unit('volume', IMPERIAL, 'impfloz', 'imp fl oz', 'imperial fluid ounces', 0.0284130625, 'imperial fl oz|uk fl oz|imperial fluid ounces|uk fluid ounces');
unit('volume', IMPERIAL, 'imppt', 'imp pt', 'imperial pints', 0.56826125, 'imperial pint|imperial pints|uk pint|uk pints');
unit('volume', IMPERIAL, 'impgal', 'imp gal', 'imperial gallons', 4.54609, 'imperial gallon|imperial gallons|uk gallon|uk gallons|imp gal');
unit('volume', IMPERIAL, 'in3', 'in³', 'cubic inches', 0.016387064, '');
unit('volume', IMPERIAL, 'ft3', 'ft³', 'cubic feet', 28.316846592, 'cft');

// Base: square metre.
unit('area', METRIC, 'mm2', 'mm²', 'square millimetres', 1e-6, '');
unit('area', METRIC, 'cm2', 'cm²', 'square centimetres', 1e-4, '');
unit('area', METRIC, 'm2', 'm²', 'square metres', 1, 'sqm|nm2|négyzetméter');
unit('area', METRIC, 'ha', 'ha', 'hectares', 1e4, 'ha|hectare|hectares|hektár');
unit('area', METRIC, 'km2', 'km²', 'square kilometres', 1e6, 'négyzetkilométer');
unit('area', IMPERIAL, 'in2', 'in²', 'square inches', 0.00064516, '');
unit('area', IMPERIAL, 'ft2', 'ft²', 'square feet', 0.09290304, 'sqft');
unit('area', IMPERIAL, 'yd2', 'yd²', 'square yards', 0.83612736, '');
unit('area', IMPERIAL, 'acre', 'acre', 'acres', 4046.8564224, 'acre|acres');
unit('area', IMPERIAL, 'mi2', 'mi²', 'square miles', 2589988.110336, '');

// Base: metre per second.
unit('speed', METRIC, 'ms', 'm/s', 'metres per second', 1, 'm/s|mps|meters per second|metres per second');
unit('speed', METRIC, 'kmh', 'km/h', 'kilometres per hour', 1 / 3.6, 'km/h|kmh|kph|km/hr|kmph|kilometers per hour|kilometres per hour|km/óra');
unit('speed', IMPERIAL, 'fts', 'ft/s', 'feet per second', 0.3048, 'ft/s|fps|feet per second');
unit('speed', IMPERIAL, 'mph', 'mph', 'miles per hour', 0.44704, 'mph|mi/h|miles per hour');
unit('speed', OTHER, 'kn', 'kn', 'knots', 1852 / 3600, 'kn|kt|kts|knot|knots');

// Base: second. Months and years are Gregorian averages.
const DAY = 86400;
const YEAR = 365.2425 * DAY;
unit('time', OTHER, 'ns', 'ns', 'nanoseconds', 1e-9, 'ns|nanosecond|nanoseconds');
unit('time', OTHER, 'us', 'µs', 'microseconds', 1e-6, 'µs|μs|microsecond|microseconds');
unit('time', OTHER, 'millis', 'ms', 'milliseconds', 0.001, 'ms|millisecond|milliseconds');
unit('time', OTHER, 's', 's', 'seconds', 1, 's|sec|secs|second|seconds|másodperc');
unit('time', OTHER, 'min', 'min', 'minutes', 60, 'min|mins|minute|minutes|perc');
unit('time', OTHER, 'h', 'h', 'hours', 3600, 'h|hr|hrs|hour|hours|óra');
unit('time', OTHER, 'day', 'days', 'days', DAY, 'day|days|nap');
unit('time', OTHER, 'week', 'weeks', 'weeks', 7 * DAY, 'wk|wks|week|weeks|hét');
unit('time', OTHER, 'month', 'months', 'months (average)', YEAR / 12, 'month|months|hónap');
unit('time', OTHER, 'year', 'years', 'years (average)', YEAR, 'yr|yrs|year|years|év');

// Base: bit.
const DECIMAL = 'Bytes';
const BINARY = 'Binary bytes';
const BITS = 'Bits';
unit('data', DECIMAL, 'B', 'B', 'bytes', 8, 'byte|bytes');
['k', 'M', 'G', 'T', 'P'].forEach((prefix, index) => {
  const lower = prefix.toLowerCase();
  const word = ['kilo', 'mega', 'giga', 'tera', 'peta'][index]!;
  const binary = ['kibi', 'mebi', 'gibi', 'tebi', 'pebi'][index]!;
  const head = prefix.toUpperCase();
  // All lower case is how people type bytes in a hurry. A capital before a small b means bits.
  unit('data', DECIMAL, `${prefix}B`, `${prefix}B`, `${word}bytes`, 8 * 1000 ** (index + 1), `${lower}b|${word}byte|${word}bytes`);
  unit('data', BINARY, `${head}iB`, `${head}iB`, `${binary}bytes`, 8 * 1024 ** (index + 1), `${lower}ib|${binary}byte|${binary}bytes`);
  unit('data', BITS, `${prefix}bit`, `${prefix}bit`, `${word}bits`, 1000 ** (index + 1), `${lower}bit|${lower}bits|${word}bit|${word}bits`);
  unit('data', BITS, `${head}ibit`, `${head}ibit`, `${binary}bits`, 1024 ** (index + 1), `${lower}ibit|${binary}bit|${binary}bits`);
  alias(EXACT, `${head}b`, `${prefix}bit`);
  alias(EXACT, `${head}ib`, `${head}ibit`);
});
unit('data', BITS, 'bit', 'bit', 'bits', 1, 'bit|bits');
alias(EXACT, 'b', 'bit');
alias(EXACT, 'B', 'B');

// Base: pascal.
unit('pressure', METRIC, 'Pa', 'Pa', 'pascals', 1, 'pa|pascal|pascals');
unit('pressure', METRIC, 'hPa', 'hPa', 'hectopascals', 100, 'hpa|hectopascal|hectopascals');
unit('pressure', METRIC, 'kPa', 'kPa', 'kilopascals', 1000, 'kpa|kilopascal|kilopascals');
unit('pressure', METRIC, 'MPa', 'MPa', 'megapascals', 1e6, 'mpa|megapascal|megapascals');
unit('pressure', METRIC, 'mbar', 'mbar', 'millibars', 100, 'mbar|millibar|millibars');
unit('pressure', METRIC, 'bar', 'bar', 'bars', 1e5, 'bar|bars');
unit('pressure', IMPERIAL, 'psi', 'psi', 'pounds per square inch', 6894.757293168, 'psi');
unit('pressure', IMPERIAL, 'inHg', 'inHg', 'inches of mercury', 3386.389, 'inhg');
unit('pressure', OTHER, 'atm', 'atm', 'atmospheres', 101325, 'atm|atmosphere|atmospheres');
unit('pressure', OTHER, 'mmHg', 'mmHg', 'millimetres of mercury', 133.322387415, 'mmhg');
unit('pressure', OTHER, 'torr', 'Torr', 'torr', 101325 / 760, 'torr');

// Base: joule. "Calories" in everyday use are the food label's kilocalories.
unit('energy', METRIC, 'J', 'J', 'joules', 1, 'j|joule|joules');
unit('energy', METRIC, 'kJ', 'kJ', 'kilojoules', 1000, 'kj|kilojoule|kilojoules');
unit('energy', METRIC, 'MJ', 'MJ', 'megajoules', 1e6, 'mj|megajoule|megajoules');
unit('energy', METRIC, 'Wh', 'Wh', 'watt-hours', 3600, 'wh|watt hour|watt hours');
unit('energy', METRIC, 'kWh', 'kWh', 'kilowatt-hours', 3.6e6, 'kwh|kilowatt hour|kilowatt hours');
unit('energy', METRIC, 'MWh', 'MWh', 'megawatt-hours', 3.6e9, 'mwh|megawatt hour|megawatt hours');
unit('energy', OTHER, 'cal', 'cal', 'calories', 4.184, 'cal');
unit('energy', OTHER, 'kcal', 'kcal', 'kilocalories', 4184, 'kcal|calorie|calories|kilocalorie|kilocalories|kalória');
unit('energy', OTHER, 'BTU', 'BTU', 'British thermal units', 1055.05585262, 'btu|btus');
unit('energy', OTHER, 'eV', 'eV', 'electronvolts', 1.602176634e-19, 'ev|electronvolt|electronvolts');

// Base: watt.
unit('power', METRIC, 'mW', 'mW', 'milliwatts', 0.001, 'milliwatt|milliwatts');
unit('power', METRIC, 'W', 'W', 'watts', 1, 'w|watt|watts');
unit('power', METRIC, 'kW', 'kW', 'kilowatts', 1000, 'kw|kilowatt|kilowatts');
unit('power', METRIC, 'MW', 'MW', 'megawatts', 1e6, 'mw|megawatt|megawatts');
unit('power', METRIC, 'GW', 'GW', 'gigawatts', 1e9, 'gw|gigawatt|gigawatts');
unit('power', OTHER, 'hp', 'hp', 'horsepower', 745.6998715822702, 'hp|bhp|horsepower');
unit('power', OTHER, 'PS', 'PS', 'metric horsepower', 735.49875, 'metric horsepower|lóerő');
unit('power', OTHER, 'btuh', 'BTU/h', 'BTU per hour', 1055.05585262 / 3600, 'btu/h|btu/hr');
alias(EXACT, 'mW', 'mW');
alias(EXACT, 'MW', 'MW');

// Base: radian.
unit('angle', OTHER, 'deg', '°', 'degrees', Math.PI / 180, '°|deg|degree|degrees|fok');
unit('angle', OTHER, 'rad', 'rad', 'radians', 1, 'rad|radian|radians');
unit('angle', OTHER, 'grad', 'gon', 'gradians', Math.PI / 200, 'grad|grads|gradian|gradians|gon');
unit('angle', OTHER, 'turn', 'turns', 'turns', 2 * Math.PI, 'turn|turns|revolution|revolutions');
unit('angle', OTHER, 'arcmin', 'arcmin', 'arcminutes', Math.PI / 10800, 'arcmin|arcminute|arcminutes');
unit('angle', OTHER, 'arcsec', 'arcsec', 'arcseconds', Math.PI / 648000, 'arcsec|arcsecond|arcseconds');

export function unitById(id: string): Unit | undefined {
  return BY_ID.get(id);
}

function named(word: string): string[] {
  return EXACT.get(word) ?? NAMES.get(word.toLowerCase()) ?? [];
}

// Every unit a phrase can mean: "oz" is a weight or a liquid measure, and the other side decides.
function unitsNamed(phrase: string): string[] {
  const word = phrase
    .trim()
    .replace(/\./g, '')
    // "° C", "degrees celsius" and "deg f" all name the scale alone.
    .replace(/^(?:° ?|(?:deg|degrees?) )(?=(?:c|f|celsius|fahrenheit)$)/i, '');
  const direct = named(word);
  if (direct.length) return direct;
  // "sq ft", "square metres", "m²", "m^2" and "cubic inches" are built from the lengths.
  const powered = /^(?:(sq|square|cu|cubic) (.+)|(.+?)\^?([23²³]))$/i.exec(word);
  if (!powered) return [];
  const [, prefix, prefixed, suffixed, exponent] = powered;
  const power = prefix ? (/^sq/i.test(prefix) ? 2 : 3) : exponent === '2' || exponent === '²' ? 2 : 3;
  return named(prefixed ?? suffixed ?? '')
    .map((id) => `${id}${power}`)
    .filter((id) => BY_ID.has(id));
}

interface Source {
  amount: number;
  units: string[];
}

// What follows the first number: a unit, or two parts such as "ft 2 in", which add up in the smaller one.
function parseSource(amount: number, text: string): Source | undefined {
  const units = unitsNamed(text);
  if (units.length) return { amount, units };
  const parts = /^(\D+?)\s*(\d+(?:[.,]\d+)?)\s*(\D+)$/.exec(text);
  if (!parts || amount < 0) return undefined;
  const [, first = '', digits = '', second = ''] = parts;
  const rest = parseAmount(digits);
  if (rest === undefined) return undefined;
  for (const a of unitsNamed(first)) {
    for (const b of unitsNamed(second)) {
      const large = BY_ID.get(a)!;
      const small = BY_ID.get(b)!;
      const addable = ['length', 'mass', 'time'].includes(large.category);
      if (addable && large.category === small.category && large.factor > small.factor) {
        // The ratio of two factors isn't exact in binary: 3 ft is 36.000000000000007 in.
        const sum = amount * (large.factor / small.factor) + rest;
        return { amount: Number(sum.toPrecision(12)), units: [b] };
      }
    }
  }
  return undefined;
}

const LEADING_WORDS = /^(?:convert|what is|what's|how much is|mennyi)\s+/i;
const AMOUNT = /^([-−]?)(\d(?:[\d.,'’]| (?=\d{3}(?!\d)))*)\s*(\D.*)$/;
// The lookahead lets "in in cm" offer both splits.
const SEPARATOR = /\s+(?:to|in|into|as)(?=\s)|\s*(?:=>|->|=|→)/gi;

// Needs an amount and a target, both in units of one kind. Anything else is left to the web search.
export function parseUnitConversion(query: string): UnitConversion | null {
  const s = query.trim().replace(/\s+/g, ' ').replace(/ ?\?$/, '').replace(LEADING_WORDS, '');
  if (s.length > 60) return null;
  const [, sign, digits, rest] = AMOUNT.exec(s) ?? [];
  if (digits === undefined || rest === undefined) return null;
  const size = parseAmount(digits);
  if (size === undefined || size >= 1e15) return null;
  const amount = sign ? -size : size;

  for (const separator of rest.matchAll(SEPARATOR)) {
    const source = parseSource(amount, rest.slice(0, separator.index).trim());
    if (!source) continue;
    const targets = unitsNamed(rest.slice(separator.index + separator[0].length));
    for (const from of source.units) {
      for (const to of targets) {
        const category = BY_ID.get(from)!.category;
        if (from === to || BY_ID.get(to)!.category !== category) continue;
        // Only a temperature or an angle is ordinarily below zero.
        if (source.amount < 0 && category !== 'temperature' && category !== 'angle') return null;
        return { amount: source.amount, from, to };
      }
    }
  }
  return null;
}

// The amount field's number, which may be negative.
export function parseSigned(text: string): number | undefined {
  const [, sign, digits = ''] = /^([-−]?)\s*(.*)$/.exec(text.trim()) ?? [];
  const size = parseAmount(digits);
  return size === undefined ? undefined : sign ? -size : size;
}

export function convert(amount: number, from: string, to: string): number | null {
  const a = BY_ID.get(from);
  const b = BY_ID.get(to);
  if (!a || !b || a.category !== b.category) return null;
  const result = ((amount + a.offset) * a.factor) / b.factor - b.offset;
  // Subtracting an offset leaves dust where the answer is zero.
  return a.offset && Math.abs(result) < 1e-9 ? 0 : result;
}

export function formatValue(value: number, locale?: string): string {
  const size = Math.abs(value);
  if (size !== 0 && (size < 1e-6 || size >= 1e15)) {
    return new Intl.NumberFormat(locale, { notation: 'scientific', maximumSignificantDigits: 7 }).format(value);
  }
  // Seven digits, but never rounding away part of a whole number.
  const whole = size >= 1 ? Math.floor(Math.log10(size)) + 1 : 1;
  return new Intl.NumberFormat(locale, { maximumSignificantDigits: Math.min(15, Math.max(7, whole)) }).format(value);
}

const TEMPERATURE_FORMULAS: Record<string, string> = {
  'C F': '°C × 9/5 + 32',
  'F C': '(°F − 32) × 5/9',
  'C K': '°C + 273.15',
  'K C': 'K − 273.15',
  'F K': '(°F − 32) × 5/9 + 273.15',
  'K F': '(K − 273.15) × 9/5 + 32',
};

export function formula(from: string, to: string, locale?: string): string {
  const a = BY_ID.get(from);
  const b = BY_ID.get(to);
  if (!a || !b || a.category !== b.category) return '';
  if (from === to) return 'the same unit';
  if (a.category === 'temperature') return TEMPERATURE_FORMULAS[`${from} ${to}`] ?? '';
  const ratio = a.factor / b.factor;
  return ratio >= 1 ? `multiply by ${formatValue(ratio, locale)}` : `divide by ${formatValue(b.factor / a.factor, locale)}`;
}
