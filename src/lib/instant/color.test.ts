import { describe, expect, it } from 'vitest';
import {
  contrast,
  formatCmyk,
  formatHex,
  formatHsl,
  formatOklch,
  formatRgb,
  fromHex,
  hslToRgb,
  NAMED,
  nearestName,
  oklchToRgb,
  parseColor,
  rgbToCmyk,
  rgbToHsl,
  rgbToOklch,
} from './color';
import { colorAnswer } from './color-answer';
import { matchInstant } from './index';

const hex = (query: string) => {
  const match = parseColor(query);
  return match && formatHex(match.rgb, match.alpha);
};

describe('parseColor', () => {
  it('reads hex', () => {
    expect(hex('#ff8800')).toBe('#ff8800');
    expect(hex(' #F80 ')).toBe('#ff8800');
    expect(hex('#ff880080')).toBe('#ff880080');
    expect(hex('#000')).toBe('#000000');
    expect(hex('ff8800')).toBe('#ff8800');
    expect(hex('color #123456')).toBe('#123456');
    expect(hex('colour 123456')).toBe('#123456');
    expect(hex('#123456 color')).toBe('#123456');
    expect(hex('color #123')).toBe('#112233');
  });

  it('reads colour functions', () => {
    for (const q of ['rgb(255 136 0)', 'rgb(255,136,0)', 'RGB(255, 136, 0)', 'hsl(32 100% 50%)', 'color rgb(255 136 0)']) {
      expect(hex(q)?.slice(0, 4), q).toBe('#ff8');
    }
    expect(hex('rgba(255, 136, 0, 0.5)')).toBe('#ff880080');
    expect(hex('rgb(255 136 0 / 50%)')).toBe('#ff880080');
    expect(hex('rgb(100% 0% 0%)')).toBe('#ff0000');
    expect(hex('hsla(0, 100%, 50%, .5)')).toBe('#ff000080');
    expect(hex('hsl(0.5turn 100% 50%)')).toBe('#00ffff');
    expect(hex('oklch(0.628 0.2577 29.23)')).toBe('#ff0000');
    expect(parseColor('oklch(0.75 0.12 60)')?.clipped).toBe(false);
    expect(parseColor('oklch(70% 0.4 150)')?.clipped).toBe(true);
  });

  it('keeps alpha only when given', () => {
    expect(parseColor('#ff8800')?.alpha).toBeNull();
    expect(parseColor('#ff8800ff')?.alpha).toBe(1);
  });

  it('reads names only when asked for as a colour', () => {
    expect(hex('color tomato')).toBe('#ff6347');
    expect(hex('tomato color')).toBe('#ff6347');
    expect(hex('tomato hex')).toBe('#ff6347');
    expect(hex('colour rebeccapurple')).toBe('#663399');
  });

  it('opens a picker', () => {
    for (const q of ['color', 'colour', 'color picker', 'Colour Picker', 'pick a color', 'pick a colour']) {
      expect(parseColor(q), q).not.toBeNull();
    }
  });

  it('leaves other searches alone', () => {
    for (const q of [
      '#hashtag', '#1', '#100', '#cafe', '#12345', '123456', 'f80', 'red dead redemption', 'rgb keyboard',
      'color of the sky', 'tomato', 'red', 'hex', 'color hex', 'facade', 'decade', 'deface', 'colorado',
      'color constructor', 'tostring color', 'rgb(300 0 0)', 'rgb(1 2)', 'rgb(1, 2 3)', 'rgb(a b c)',
      'hsl(32 100 50)', 'oklch(2 0.1 30)', 'rgb()', 'what color is #ff8800 in pantone', 'ff880080', '',
    ]) {
      expect(parseColor(q), q).toBeNull();
    }
  });
});

describe('conversions', () => {
  const samples = ['#000000', '#ffffff', '#ff8800', '#123456', '#808080', '#00ff7f', '#663399', '#010203'];

  it('round-trips through HSL and OKLCH', () => {
    for (const sample of [...samples, ...Object.values(NAMED).map((value) => `#${value}`)]) {
      const rgb = fromHex(sample.slice(1));
      expect(formatHex(hslToRgb(rgbToHsl(rgb))), sample).toBe(sample);
      const back = oklchToRgb(rgbToOklch(rgb));
      expect(formatHex(back.rgb), sample).toBe(sample);
      expect(back.clipped, sample).toBe(false);
    }
  });

  it('gives known values', () => {
    const orange = fromHex('ff8800');
    expect(formatRgb(orange)).toBe('rgb(255 136 0)');
    expect(formatRgb(orange, 0.5)).toBe('rgb(255 136 0 / 0.5)');
    expect(formatHsl(rgbToHsl(orange))).toBe('hsl(32 100% 50%)');
    expect(formatOklch(rgbToOklch(fromHex('ff0000')))).toBe('oklch(0.628 0.258 29.2)');
    expect(formatOklch(rgbToOklch(fromHex('ffffff')))).toBe('oklch(1 0 0)');
    expect(formatCmyk(rgbToCmyk(orange))).toBe('cmyk(0%, 47%, 100%, 0%)');
    expect(formatCmyk(rgbToCmyk(fromHex('000000')))).toBe('cmyk(0%, 0%, 0%, 100%)');
  });

  it('measures contrast', () => {
    expect(contrast(fromHex('000000'), fromHex('ffffff'))).toBeCloseTo(21, 5);
    expect(contrast(fromHex('777777'), fromHex('ffffff'))).toBeCloseTo(4.48, 2);
  });

  it('finds the nearest name', () => {
    expect(nearestName(fromHex('ff6347'))).toEqual({ name: 'tomato', exact: true });
    expect(nearestName(fromHex('fe6246'))).toEqual({ name: 'tomato', exact: false });
  });
});

describe('colorAnswer', () => {
  const ctx = { currency: true, homeCurrency: 'HUF' };

  it('is registered', () => {
    expect(matchInstant('#ff8800', ctx)?.answer.id).toBe('color');
    expect(matchInstant('rgb keyboard', ctx)).toBeNull();
  });

  it('keys on the colour', () => {
    const key = (q: string) => colorAnswer.key(parseColor(q)!);
    expect(key('#ff8800')).not.toBe(key('#ff880080'));
  });
});
