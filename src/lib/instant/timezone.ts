// Times and time zone conversions typed into the search box, such as "time in tokyo" or "3pm est to cet". Offsets
// and daylight saving come from the browser's own tz database through Intl, so none is bundled.

export interface Zone {
  // What the card calls it; resolvePlace reads it back to the same zone.
  label: string;
  // An IANA name such as "Asia/Tokyo", or a fixed offset such as "+05:30".
  id: string;
}

export interface TimeQuery {
  from: Zone;
  to: Zone;
  // Minutes after midnight in `from`, or null for the current time.
  time: number | null;
}

// Abbreviations follow their zone through daylight saving: "est" typed in July nearly always means New York time.
const ABBREVIATIONS: Record<string, string> = {
  utc: '+00:00', gmt: '+00:00', wet: 'Europe/Lisbon', bst: 'Europe/London', cet: 'Europe/Berlin',
  cest: 'Europe/Berlin', eet: 'Europe/Athens', ist: 'Asia/Kolkata', jst: 'Asia/Tokyo', kst: 'Asia/Seoul',
  aest: 'Australia/Sydney', aedt: 'Australia/Sydney', est: 'America/New_York', edt: 'America/New_York',
  cst: 'America/Chicago', cdt: 'America/Chicago', mst: 'America/Denver', pst: 'America/Los_Angeles',
  pdt: 'America/Los_Angeles', akst: 'America/Anchorage', hst: 'Pacific/Honolulu',
  // The US zones without the standard or daylight letter, as people usually write them: "4am et".
  et: 'America/New_York', ct: 'America/Chicago', mt: 'America/Denver', pt: 'America/Los_Angeles',
  mdt: 'America/Denver', akdt: 'America/Anchorage', eest: 'Europe/Athens', msk: 'Europe/Moscow',
  sast: 'Africa/Johannesburg', pkt: 'Asia/Karachi', ict: 'Asia/Bangkok', wib: 'Asia/Jakarta',
  sgt: 'Asia/Singapore', hkt: 'Asia/Hong_Kong', pht: 'Asia/Manila', awst: 'Australia/Perth',
  acst: 'Australia/Adelaide', acdt: 'Australia/Adelaide', aet: 'Australia/Sydney', nzt: 'Pacific/Auckland',
  nzst: 'Pacific/Auckland', nzdt: 'Pacific/Auckland', brt: 'America/Sao_Paulo',
};

// Big cities that name no zone, the newer spellings of some that do, and countries with a single zone.
const ALIASES: Record<string, string> = Object.fromEntries(
  Object.entries({
    'America/New_York': 'nyc,boston,washington,washington dc,miami,atlanta,philadelphia,eastern',
    'America/Chicago': 'houston,dallas,austin,central',
    'America/Denver': 'salt lake city,mountain',
    'America/Los_Angeles': 'san francisco,sf,seattle,san diego,las vegas,portland,pacific',
    'America/Toronto': 'ottawa,montreal',
    'America/Sao_Paulo': 'rio,rio de janeiro,brasilia',
    'America/Argentina/Buenos_Aires': 'buenos aires',
    'America/Lima': 'peru',
    'America/Bogota': 'colombia',
    'Europe/London': 'uk,united kingdom,england,scotland,manchester,birmingham,liverpool,edinburgh,glasgow',
    'Europe/Dublin': 'ireland',
    'Europe/Paris': 'france,lyon,marseille',
    'Europe/Berlin': 'germany,munich,frankfurt,hamburg,cologne',
    'Europe/Madrid': 'spain,barcelona,valencia',
    'Europe/Rome': 'italy,milan,naples,venice,florence',
    'Europe/Zurich': 'switzerland,geneva,bern',
    'Europe/Vienna': 'austria',
    'Europe/Budapest': 'hungary',
    'Europe/Amsterdam': 'netherlands',
    'Europe/Brussels': 'belgium',
    'Europe/Warsaw': 'poland,krakow',
    'Europe/Prague': 'czechia,czech republic',
    'Europe/Bratislava': 'slovakia',
    'Europe/Ljubljana': 'slovenia',
    'Europe/Zagreb': 'croatia',
    'Europe/Belgrade': 'serbia',
    'Europe/Bucharest': 'romania',
    'Europe/Sofia': 'bulgaria',
    'Europe/Athens': 'greece',
    'Europe/Stockholm': 'sweden',
    'Europe/Oslo': 'norway',
    'Europe/Copenhagen': 'denmark',
    'Europe/Helsinki': 'finland',
    'Europe/Kyiv': 'kyiv,ukraine',
    'Europe/Istanbul': 'turkey',
    'Europe/Moscow': 'st petersburg',
    'Atlantic/Reykjavik': 'iceland',
    'Africa/Cairo': 'egypt',
    'Africa/Lagos': 'nigeria',
    'Africa/Nairobi': 'kenya',
    'Africa/Johannesburg': 'south africa,cape town',
    'Asia/Jerusalem': 'israel,tel aviv',
    'Asia/Riyadh': 'saudi arabia,mecca',
    'Asia/Dubai': 'uae,abu dhabi',
    'Asia/Qatar': 'doha',
    'Asia/Tehran': 'iran',
    'Asia/Baghdad': 'iraq',
    'Asia/Karachi': 'pakistan',
    'Asia/Kolkata': 'india,kolkata,mumbai,delhi,new delhi,bangalore,bengaluru,chennai,hyderabad',
    'Asia/Kathmandu': 'kathmandu,nepal',
    'Asia/Bangkok': 'thailand',
    'Asia/Ho_Chi_Minh': 'vietnam,hanoi,ho chi minh city',
    'Asia/Manila': 'philippines',
    'Asia/Shanghai': 'china,beijing,shenzhen,guangzhou',
    'Asia/Seoul': 'korea,south korea',
    'Asia/Tokyo': 'japan,osaka,kyoto',
    'Australia/Sydney': 'canberra',
    'Pacific/Auckland': 'wellington',
  }).flatMap(([id, names]) => names.split(',').map((name) => [name, id])),
);

// Zone names that are also everyday words, so "christmas time" stays a search.
const WORDS = new Set([
  'casey', 'center', 'christmas', 'davis', 'easter', 'male', 'midway', 'resolute', 'reunion', 'troll', 'wake',
]);

let cityZones: Map<string, string> | undefined;

// Built on first use, keyed by the last part of each id: "America/New_York" is "new york".
function cities(): Map<string, string> {
  if (cityZones) return cityZones;
  cityZones = new Map();
  for (const id of Intl.supportedValuesOf('timeZone')) {
    const name = id.slice(id.lastIndexOf('/') + 1).replaceAll('_', ' ').toLowerCase();
    if (id.includes('/') && !WORDS.has(name)) cityZones.set(name, id);
  }
  for (const [name, id] of Object.entries(ALIASES)) cityZones.set(name, id);
  return cityZones;
}

const CAPITALS = new Set(['dc', 'nyc', 'sf', 'uae', 'uk']);
const SMALL = new Set(['de', 'of']);

function title(name: string): string {
  return name.replace(/[^ -]+/g, (word) =>
    CAPITALS.has(word) ? word.toUpperCase() : SMALL.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1),
  );
}

export function localZone(): Zone {
  return { label: 'Local time', id: Intl.DateTimeFormat().resolvedOptions().timeZone };
}

export function formatOffset(minutes: number): string {
  if (minutes === 0) return 'UTC';
  const rest = Math.abs(minutes) % 60;
  const hours = Math.floor(Math.abs(minutes) / 60);
  return `UTC${minutes < 0 ? '−' : '+'}${hours}${rest ? `:${String(rest).padStart(2, '0')}` : ''}`;
}

// A city, country, abbreviation or "utc+5:30".
export function resolvePlace(text: string): Zone | null {
  const name = text.trim().toLowerCase().replace(/\s+/g, ' ');
  if (name === 'local' || name === 'local time') return localZone();

  const offset = /^(?:utc|gmt) ?([+\-−]) ?(\d{1,2})(?::?([0-5]\d))?$/.exec(name);
  if (offset) {
    const [, sign, hours = '0', minutes = '00'] = offset;
    const total = Number(hours) * 60 + Number(minutes);
    if (total > 14 * 60) return null;
    const id = `${sign === '+' ? '+' : '-'}${hours.padStart(2, '0')}:${minutes}`;
    return { label: formatOffset(sign === '+' ? total : -total), id };
  }

  const abbreviation = Object.hasOwn(ABBREVIATIONS, name) ? ABBREVIATIONS[name] : undefined;
  if (abbreviation) return { label: name.toUpperCase(), id: abbreviation };

  const city = cities().get(name);
  return city ? { label: title(name), id: city } : null;
}

// Suggestions for the pickers.
export function placeNames(): string[] {
  const names = [...cities().keys()].map(title).sort((a, b) => a.localeCompare(b));
  return ['Local time', ...Object.keys(ABBREVIATIONS).map((name) => name.toUpperCase()), ...names];
}

const CLOCK = /^(?:(1[0-2]|0?[1-9])(?::([0-5]\d))? ?([ap])\.?m\.?|([01]?\d|2[0-3]):([0-5]\d)|(noon|midnight)) /;

function parseConversion(s: string): TimeQuery | null {
  const clock = CLOCK.exec(s);
  if (!clock) return null;
  const [matched, hour12, minute12 = '0', half, hour24, minute24, word] = clock;
  const time = word
    ? word === 'noon' ? 720 : 0
    : half
      ? ((Number(hour12) % 12) + (half === 'p' ? 12 : 0)) * 60 + Number(minute12)
      : Number(hour24) * 60 + Number(minute24);

  const [left, right, ...more] = s.slice(matched.length).split(/ (?:to|in|into) | ?(?:->|=>|→) ?/);
  if (!left || !right || more.length) return null;
  const from = resolvePlace(left.replace(/ time$/, ''));
  const to = resolvePlace(right.replace(/ time$/, ''));
  return from && to ? { from, to, time } : null;
}

const ASKING = /^(?:what(?:'s| is|s) the (?:current |local )?time|what time is it|(?:current |local )?time)(?: (?:right )?now)?/;

// The place asked about: '' for here, or undefined when the query doesn't ask for a time.
function askedPlace(s: string): string | undefined {
  const rest = s.replace(/ (?:right )?now$/, '');
  const asking = ASKING.exec(rest);
  if (asking) {
    const after = rest.slice(asking[0].length);
    if (!after) return '';
    // A space must follow, so "timex" isn't the time in "x".
    return after.startsWith(' ') ? after.slice(1).replace(/^(?:in|at) /, '') : undefined;
  }
  const place = /^now in (.+)$/.exec(s)?.[1] ?? /^(.+?)(?: local| current)? time$/.exec(rest)?.[1];
  // "wet time" is about the weather.
  return place === 'wet' ? undefined : place;
}

export function parseTimeQuery(query: string): TimeQuery | null {
  const s = query.trim().toLowerCase().replace(/’/g, "'").replace(/\s*\?$/, '').replace(/\s+/g, ' ');
  // This runs on every search, so most are turned away before any zone is looked up.
  if (s.length > 60 || !/\btime\b|^now in |\d ?[ap]\.?m|\d:\d\d|noon|midnight/.test(s)) return null;

  const conversion = parseConversion(s.replace(/^(?:convert|what is|what's) /, ''));
  if (conversion) return conversion;

  const place = askedPlace(s);
  if (place === undefined) return null;
  const to = place ? resolvePlace(place) : localZone();
  return to ? { from: localZone(), to, time: null } : null;
}

const DAY = 24 * 60 * 60 * 1000;
const formats = new Map<string, Intl.DateTimeFormat>();

// Minutes ahead of UTC that the zone is at this instant.
export function offsetAt(id: string, instant: number): number {
  const fixed = /^([+-])(\d\d):(\d\d)$/.exec(id);
  if (fixed) return (fixed[1] === '-' ? -1 : 1) * (Number(fixed[2]) * 60 + Number(fixed[3]));
  let format = formats.get(id);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone: id,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    formats.set(id, format);
  }
  const parts: Record<string, number> = {};
  for (const { type, value } of format.formatToParts(instant)) parts[type] = Number(value);
  const { year = 0, month = 1, day = 1, hour = 0, minute = 0, second = 0 } = parts;
  return Math.round((Date.UTC(year, month - 1, day, hour, minute, second) - instant) / 60000);
}

// The zone's wall clock at an instant, as a Date to be read in UTC.
export function wallClock(id: string, instant: number): Date {
  return new Date(instant + offsetAt(id, instant) * 60000);
}

// The instant the zone's clock shows `minutes` past midnight, on the date it has at `now`. A time that happens
// twice when the clocks go back means the first; one skipped when they go forward moves past the gap.
export function instantAt(id: string, minutes: number, now: number): number {
  const today = Math.floor(wallClock(id, now).getTime() / DAY) * DAY;
  const wall = today + minutes * 60000;
  const before = offsetAt(id, wall - DAY);
  for (const offset of [before, offsetAt(id, wall + DAY)]) {
    const instant = wall - offset * 60000;
    if (offsetAt(id, instant) === offset) return instant;
  }
  return wall - before * 60000;
}

// Calendar days the target's date is ahead of the source's.
export function dayShift(from: string, to: string, instant: number): number {
  const day = (id: string) => Math.floor(wallClock(id, instant).getTime() / DAY);
  return day(to) - day(from);
}
