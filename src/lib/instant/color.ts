// Colour values typed into the search box, such as "#ff8800" or "oklch(0.75 0.18 60)", and the conversions
// between the notations. Channels are kept unrounded so that converting back and forth doesn't drift.

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export interface Hsl {
  h: number;
  s: number;
  l: number;
}

export interface Oklch {
  l: number;
  c: number;
  h: number;
}

export interface ColorMatch {
  rgb: Rgb;
  // null when the query gave none.
  alpha: number | null;
  // The query named a colour that sRGB can't show, so rgb is the nearest one it can.
  clipped: boolean;
}

// The CSS named colours. Where two names share a value, the first is the one reported as nearest.
export const NAMED: Record<string, string> = Object.fromEntries(
  `aliceblue f0f8ff antiquewhite faebd7 aqua 00ffff aquamarine 7fffd4 azure f0ffff beige f5f5dc bisque ffe4c4
  black 000000 blanchedalmond ffebcd blue 0000ff blueviolet 8a2be2 brown a52a2a burlywood deb887 cadetblue 5f9ea0
  chartreuse 7fff00 chocolate d2691e coral ff7f50 cornflowerblue 6495ed cornsilk fff8dc crimson dc143c cyan 00ffff
  darkblue 00008b darkcyan 008b8b darkgoldenrod b8860b darkgray a9a9a9 darkgreen 006400 darkgrey a9a9a9
  darkkhaki bdb76b darkmagenta 8b008b darkolivegreen 556b2f darkorange ff8c00 darkorchid 9932cc darkred 8b0000
  darksalmon e9967a darkseagreen 8fbc8f darkslateblue 483d8b darkslategray 2f4f4f darkslategrey 2f4f4f
  darkturquoise 00ced1 darkviolet 9400d3 deeppink ff1493 deepskyblue 00bfff dimgray 696969 dimgrey 696969
  dodgerblue 1e90ff firebrick b22222 floralwhite fffaf0 forestgreen 228b22 fuchsia ff00ff gainsboro dcdcdc
  ghostwhite f8f8ff gold ffd700 goldenrod daa520 gray 808080 green 008000 greenyellow adff2f grey 808080
  honeydew f0fff0 hotpink ff69b4 indianred cd5c5c indigo 4b0082 ivory fffff0 khaki f0e68c lavender e6e6fa
  lavenderblush fff0f5 lawngreen 7cfc00 lemonchiffon fffacd lightblue add8e6 lightcoral f08080 lightcyan e0ffff
  lightgoldenrodyellow fafad2 lightgray d3d3d3 lightgreen 90ee90 lightgrey d3d3d3 lightpink ffb6c1
  lightsalmon ffa07a lightseagreen 20b2aa lightskyblue 87cefa lightslategray 778899 lightslategrey 778899
  lightsteelblue b0c4de lightyellow ffffe0 lime 00ff00 limegreen 32cd32 linen faf0e6 magenta ff00ff maroon 800000
  mediumaquamarine 66cdaa mediumblue 0000cd mediumorchid ba55d3 mediumpurple 9370db mediumseagreen 3cb371
  mediumslateblue 7b68ee mediumspringgreen 00fa9a mediumturquoise 48d1cc mediumvioletred c71585
  midnightblue 191970 mintcream f5fffa mistyrose ffe4e1 moccasin ffe4b5 navajowhite ffdead navy 000080
  oldlace fdf5e6 olive 808000 olivedrab 6b8e23 orange ffa500 orangered ff4500 orchid da70d6 palegoldenrod eee8aa
  palegreen 98fb98 paleturquoise afeeee palevioletred db7093 papayawhip ffefd5 peachpuff ffdab9 peru cd853f
  pink ffc0cb plum dda0dd powderblue b0e0e6 purple 800080 rebeccapurple 663399 red ff0000 rosybrown bc8f8f
  royalblue 4169e1 saddlebrown 8b4513 salmon fa8072 sandybrown f4a460 seagreen 2e8b57 seashell fff5ee
  sienna a0522d silver c0c0c0 skyblue 87ceeb slateblue 6a5acd slategray 708090 slategrey 708090 snow fffafa
  springgreen 00ff7f steelblue 4682b4 tan d2b48c teal 008080 thistle d8bfd8 tomato ff6347 turquoise 40e0d0
  violet ee82ee wheat f5deb3 white ffffff whitesmoke f5f5f5 yellow ffff00 yellowgreen 9acd32`
    .match(/\S+ \S+/g)!
    .map((pair) => pair.split(/\s/) as [string, string]),
);

const clamp = (value: number, max = 1) => Math.min(max, Math.max(0, value));

// 3, 6 or 8 hex digits, without the "#". Alpha is read separately, by hexAlpha.
export function fromHex(digits: string): Rgb {
  const full = digits.length === 3 ? digits.replace(/./g, '$&$&') : digits;
  const channel = (at: number) => parseInt(full.slice(at, at + 2), 16);
  return { r: channel(0), g: channel(2), b: channel(4) };
}

function hexAlpha(digits: string): number | null {
  return digits.length === 8 ? parseInt(digits.slice(6), 16) / 255 : null;
}

export function rgbToHsl({ r, g, b }: Rgb): Hsl {
  const [x, y, z] = [r / 255, g / 255, b / 255];
  const max = Math.max(x, y, z);
  const delta = max - Math.min(x, y, z);
  const l = max - delta / 2;
  if (delta === 0) return { h: 0, s: 0, l: l * 100 };
  const sector = max === x ? (y - z) / delta : max === y ? (z - x) / delta + 2 : (x - y) / delta + 4;
  return { h: (sector * 60 + 360) % 360, s: (delta / (1 - Math.abs(2 * l - 1))) * 100, l: l * 100 };
}

export function hslToRgb({ h, s, l }: Hsl): Rgb {
  const light = l / 100;
  const amount = (s / 100) * Math.min(light, 1 - light);
  const channel = (offset: number) => {
    const k = (offset + h / 30) % 12;
    return (light - amount * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255;
  };
  return { r: channel(0), g: channel(8), b: channel(4) };
}

// The sRGB transfer curve. WCAG's luminance uses the same one.
function toLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function fromLinear(c: number): number {
  return (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055) * 255;
}

// OKLab, from Björn Ottosson's matrices.
function rgbToOklab({ r, g, b }: Rgb): [number, number, number] {
  const [x, y, z] = [toLinear(r), toLinear(g), toLinear(b)];
  const l = Math.cbrt(0.4122214708 * x + 0.5363325363 * y + 0.0514459929 * z);
  const m = Math.cbrt(0.2119034982 * x + 0.6806995451 * y + 0.1073969566 * z);
  const s = Math.cbrt(0.0883024619 * x + 0.2817188376 * y + 0.6299787005 * z);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function rgbToOklch(rgb: Rgb): Oklch {
  const [l, a, b] = rgbToOklab(rgb);
  const c = Math.hypot(a, b);
  // A grey's hue is only rounding noise.
  if (c < 1e-4) return { l, c: 0, h: 0 };
  return { l, c, h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 };
}

function oklchToLinear({ l: lightness, c, h }: Oklch): [number, number, number] {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

// The matrices are rounded, so sRGB's own corners land a hair outside it.
const inGamut = (linear: number[]) => linear.every((c) => c >= -1e-4 && c <= 1 + 1e-4);

// Colours outside sRGB lose chroma until they fit, which keeps their lightness and hue.
export function oklchToRgb(colour: Oklch): { rgb: Rgb; clipped: boolean } {
  let linear = oklchToLinear(colour);
  const clipped = !inGamut(linear);
  if (clipped) {
    let low = 0;
    let high = colour.c;
    for (let i = 0; i < 24; i++) {
      const c = (low + high) / 2;
      if (inGamut(oklchToLinear({ ...colour, c }))) low = c;
      else high = c;
    }
    linear = oklchToLinear({ ...colour, c: low });
  }
  const [r, g, b] = linear.map((c) => fromLinear(clamp(c))) as [number, number, number];
  return { rgb: { r, g, b }, clipped };
}

export interface Cmyk {
  c: number;
  m: number;
  y: number;
  k: number;
}

// The naive formula, without an ink profile, so only approximate.
export function rgbToCmyk({ r, g, b }: Rgb): Cmyk {
  const max = Math.max(r, g, b) / 255;
  const ink = (channel: number) => (max === 0 ? 0 : (1 - channel / 255 / max) * 100);
  return { c: ink(r), m: ink(g), y: ink(b), k: (1 - max) * 100 };
}

const round = (value: number, digits = 0) => Number(value.toFixed(digits));

const alphaSuffix = (alpha: number | null) => (alpha === null ? '' : ` / ${round(alpha, 3)}`);

export function formatHex({ r, g, b }: Rgb, alpha: number | null = null): string {
  const channels = alpha === null ? [r, g, b] : [r, g, b, alpha * 255];
  return `#${channels.map((c) => Math.round(clamp(c, 255)).toString(16).padStart(2, '0')).join('')}`;
}

export function formatRgb({ r, g, b }: Rgb, alpha: number | null = null): string {
  return `rgb(${round(r)} ${round(g)} ${round(b)}${alphaSuffix(alpha)})`;
}

export function formatHsl({ h, s, l }: Hsl, alpha: number | null = null): string {
  return `hsl(${round(h) % 360} ${round(s)}% ${round(l)}%${alphaSuffix(alpha)})`;
}

export function formatOklch({ l, c, h }: Oklch, alpha: number | null = null): string {
  return `oklch(${round(l, 3)} ${round(c, 3)} ${round(h, 1)}${alphaSuffix(alpha)})`;
}

export function formatCmyk({ c, m, y, k }: Cmyk): string {
  return `cmyk(${round(c)}%, ${round(m)}%, ${round(y)}%, ${round(k)}%)`;
}

// A see-through colour as it looks on a solid background.
export function composite(top: Rgb, alpha: number, under: Rgb): Rgb {
  const mix = (a: number, b: number) => a * alpha + b * (1 - alpha);
  return { r: mix(top.r, under.r), g: mix(top.g, under.g), b: mix(top.b, under.b) };
}

// WCAG 2 contrast ratio, from 1 to 21.
export function contrast(first: Rgb, second: Rgb): number {
  const luminance = ({ r, g, b }: Rgb) => 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

// Nearest by distance in OKLab, which is closer to how alike two colours look than distance in RGB.
export function nearestName(rgb: Rgb): { name: string; exact: boolean } {
  const target = rgbToOklab(rgb);
  let name = '';
  let best = Infinity;
  for (const [candidate, value] of Object.entries(NAMED)) {
    const lab = rgbToOklab(fromHex(value));
    const distance = Math.hypot(lab[0] - target[0], lab[1] - target[1], lab[2] - target[2]);
    if (distance < best) [name, best] = [candidate, distance];
  }
  return { name, exact: formatHex(rgb) === `#${NAMED[name]}` };
}

const NUMBER = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/;

// A number, or a percentage of `full`. Without `full`, percentages aren't allowed.
function value(text: string, full?: number): number | undefined {
  const percent = text.endsWith('%');
  const digits = percent ? text.slice(0, -1) : text;
  if (!NUMBER.test(digits) || (percent && full === undefined)) return undefined;
  return percent ? (Number(digits) / 100) * full! : Number(digits);
}

const ANGLES: Record<string, number> = { '': 1, deg: 1, turn: 360, rad: 180 / Math.PI, grad: 0.9 };

function hue(text: string): number | undefined {
  const match = /^(.*?)(deg|turn|rad|grad)?$/.exec(text)!;
  const angle = value(match[1]!);
  return angle === undefined ? undefined : (((angle * ANGLES[match[2] ?? '']!) % 360) + 360) % 360;
}

const within = (n: number | undefined, max: number): n is number => n !== undefined && n >= 0 && n <= max;

// Both CSS syntaxes: "a, b, c[, alpha]" and "a b c[ / alpha]".
function components(body: string): { parts: string[]; alpha: number | null } | undefined {
  let parts: string[];
  if (body.includes(',')) {
    parts = body.split(',').map((part) => part.trim());
  } else {
    const [main = '', after, extra] = body.split('/').map((part) => part.trim());
    parts = main.split(' ');
    if (extra !== undefined || (after !== undefined && parts.length !== 3)) return undefined;
    if (after !== undefined) parts.push(after);
  }
  if (parts.length !== 3 && parts.length !== 4) return undefined;
  if (parts.length === 3) return { parts, alpha: null };
  const alpha = value(parts.pop()!, 1);
  return within(alpha, 1) ? { parts, alpha } : undefined;
}

function parseFunction(text: string): ColorMatch | null {
  const call = /^(rgba?|hsla?|oklch) ?\(([^()]*)\)$/.exec(text);
  if (!call) return null;
  const found = components(call[2]!.trim());
  if (!found) return null;
  const [first, second, third] = found.parts as [string, string, string];
  const { alpha } = found;
  if (call[1]!.startsWith('rgb')) {
    const [r, g, b] = [value(first, 255), value(second, 255), value(third, 255)];
    return within(r, 255) && within(g, 255) && within(b, 255) ? { rgb: { r, g, b }, alpha, clipped: false } : null;
  }
  if (call[1]!.startsWith('hsl')) {
    const h = hue(first);
    const s = second.endsWith('%') ? value(second, 100) : undefined;
    const l = third.endsWith('%') ? value(third, 100) : undefined;
    return h !== undefined && within(s, 100) && within(l, 100)
      ? { rgb: hslToRgb({ h, s, l }), alpha, clipped: false }
      : null;
  }
  const l = value(first, 1);
  const c = value(second, 0.4);
  const h = hue(third);
  if (!within(l, 1) || !within(c, 1) || h === undefined) return null;
  return { ...oklchToRgb({ l, c, h }), alpha };
}

const DEFAULT_COLOUR = 'ff8800';

// Six-letter words that happen to be valid hex, which are searches for the word.
const WORDS = new Set(['accede', 'beaded', 'bedded', 'cabbed', 'dabbed', 'decade', 'deface', 'efface', 'facade']);

const PICKER = /^(?:colou?r(?: picker)?|pick a colou?r)$/;

const fromDigits = (digits: string): ColorMatch => ({ rgb: fromHex(digits), alpha: hexAlpha(digits), clipped: false });

export function parseColor(query: string): ColorMatch | null {
  if (query.length > 80) return null;
  let s = query.trim().toLowerCase().replace(/\s+/g, ' ');
  if (PICKER.test(s)) return fromDigits(DEFAULT_COLOUR);

  // "color x", "x color" or "x hex" says the rest is meant as a colour.
  const asked = /^colou?r (.+)$/.exec(s) ?? /^(.+) (?:colou?r|hex)$/.exec(s);
  const isColour = asked !== null && !s.endsWith(' hex');
  if (asked) s = asked[1]!;

  if (asked && Object.hasOwn(NAMED, s)) return fromDigits(NAMED[s]!);

  const hashed = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(s)?.[1];
  if (hashed) {
    // "#100" is more likely an issue or a ranking than a colour; "#000" and "#f80" are not.
    const numbered = hashed.length === 3 && /^\d+$/.test(hashed) && !/^(\d)\1\1$/.test(hashed);
    return numbered && !asked ? null : fromDigits(hashed);
  }
  if (/^[0-9a-f]{6}$/.test(s)) {
    return isColour || (/[a-f]/.test(s) && !WORDS.has(s)) ? fromDigits(s) : null;
  }
  return parseFunction(s);
}
