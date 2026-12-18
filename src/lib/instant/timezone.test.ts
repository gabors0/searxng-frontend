import { describe, expect, it } from 'vitest';
import { matchInstant } from './index';
import { dayShift, formatOffset, instantAt, offsetAt, parseTimeQuery, placeNames, resolvePlace } from './timezone';
import { timezoneAnswer } from './timezone-answer';

const read = (query: string) => {
  const match = parseTimeQuery(query);
  return match && [match.from.label, match.to.label, match.time];
};

describe('parseTimeQuery', () => {
  it('reads questions about the time somewhere', () => {
    for (const [q, place] of [
      ['time in tokyo', 'Tokyo'],
      ['tokyo time', 'Tokyo'],
      ['what time is it in new york', 'New York'],
      ['What time is it in New York?', 'New York'],
      ["what's the time in paris", 'Paris'],
      ['current time london', 'London'],
      ['now in sydney', 'Sydney'],
      ['london time now', 'London'],
      ['local time in budapest', 'Budapest'],
      ['time in san francisco right now', 'San Francisco'],
      ['uk time', 'UK'],
      ['time in utc+5:30', 'UTC+5:30'],
      ['ist time', 'IST'],
      ['et time', 'ET'],
      ['pacific time', 'Pacific'],
    ] as const) {
      expect(read(q), q).toEqual(['Local time', place, null]);
    }
  });

  it('reads questions about the time here', () => {
    for (const q of ['time', 'what time is it', 'what time is it now', 'current time', 'time now', 'local time']) {
      expect(read(q), q).toEqual(['Local time', 'Local time', null]);
    }
  });

  it('reads conversions', () => {
    for (const [q, from, to, time] of [
      ['3pm est to cet', 'EST', 'CET', 15 * 60],
      ['15:00 cet in pst', 'CET', 'PST', 15 * 60],
      ['9am new york to budapest', 'New York', 'Budapest', 9 * 60],
      ['10:30 utc+2 to utc-5', 'UTC+2', 'UTC−5', 10 * 60 + 30],
      ['12 am london to tokyo', 'London', 'Tokyo', 0],
      ['12:15pm gmt -> jst', 'GMT', 'JST', 12 * 60 + 15],
      ['convert 5 p.m. tokyo time to london time', 'Tokyo', 'London', 17 * 60],
      ['noon paris in mumbai', 'Paris', 'Mumbai', 720],
      ['4am et to cet', 'ET', 'CET', 4 * 60],
      ['4 am pt to ct', 'PT', 'CT', 4 * 60],
      ['9am eastern time to pacific time', 'Eastern', 'Pacific', 9 * 60],
      ['6pm sgt to nzdt', 'SGT', 'NZDT', 18 * 60],
    ] as const) {
      expect(read(q), q).toEqual([from, to, time]);
    }
  });

  it('leaves other searches alone', () => {
    for (const q of [
      'time travel',
      'tokyo',
      'time magazine',
      'london eye',
      'best time to visit tokyo',
      'cet exam',
      'new york times',
      'time in a bottle',
      'timex',
      'lunch time',
      'christmas time',
      'easter time',
      'wet time',
      'now in theaters',
      'midnight in paris',
      'midnight train to georgia',
      '3pm est',
      '3pm meeting to cet',
      '9 to 5',
      '9am new york to london flights',
      '13pm est to cet',
      '25:00 cet to pst',
      '10:30 utc+20 to utc',
      '3:16 john to luke',
      'time in constructor',
      'london to paris',
      'et al',
      'pacific ocean',
      'eat time',
      '',
    ]) {
      expect(parseTimeQuery(q), q).toBeNull();
    }
  });
});

describe('places', () => {
  it('reads cities from zone ids, aliases and offsets', () => {
    expect(resolvePlace('new york')?.id).toBe('America/New_York');
    expect(resolvePlace('Beijing')?.id).toBe('Asia/Shanghai');
    expect(resolvePlace('hungary')?.id).toBe('Europe/Budapest');
    expect(resolvePlace('gmt-03:30')).toEqual({ label: 'UTC−3:30', id: '-03:30' });
    expect(resolvePlace('atlantis')).toBeNull();
    expect(resolvePlace('toString')).toBeNull();
  });

  it('reads every suggestion back, as a zone Intl knows', () => {
    for (const name of placeNames()) {
      const zone = resolvePlace(name);
      expect(zone, name).not.toBeNull();
      expect(() => offsetAt(zone!.id, 0), name).not.toThrow();
    }
  });
});

describe('offsets', () => {
  const winter = Date.UTC(2026, 0, 15, 12);
  const summer = Date.UTC(2026, 6, 15, 12);
  const at = (zone: string, hour: number, now: number) => new Date(instantAt(zone, hour * 60, now)).toISOString();

  it('follows daylight saving', () => {
    expect(offsetAt('Europe/Budapest', winter)).toBe(60);
    expect(offsetAt('Europe/Budapest', summer)).toBe(120);
    expect(offsetAt('+05:30', summer)).toBe(330);
    expect(at('America/New_York', 15, winter)).toBe('2026-01-15T20:00:00.000Z');
    expect(at('America/New_York', 15, summer)).toBe('2026-07-15T19:00:00.000Z');
  });

  it('handles the hours the clocks skip and repeat', () => {
    // 2:30 doesn't exist on 8 March in New York, and happens twice on 1 November.
    expect(at('America/New_York', 2.5, Date.UTC(2026, 2, 8, 12))).toBe('2026-03-08T07:30:00.000Z');
    expect(at('America/New_York', 1.5, Date.UTC(2026, 10, 1, 12))).toBe('2026-11-01T05:30:00.000Z');
  });

  it('uses the date the source has, and counts the days to the target', () => {
    // 20:00 UTC on the 15th is already the 16th in Tokyo.
    const evening = Date.UTC(2026, 0, 15, 20);
    expect(at('Asia/Tokyo', 9, evening)).toBe('2026-01-16T00:00:00.000Z');
    expect(dayShift('America/New_York', 'Asia/Tokyo', instantAt('America/New_York', 15 * 60, winter))).toBe(1);
    expect(dayShift('Asia/Tokyo', 'America/New_York', instantAt('Asia/Tokyo', 9 * 60, winter))).toBe(-1);
    expect(dayShift('Europe/London', 'Europe/Paris', winter)).toBe(0);
  });

  it('writes offsets', () => {
    expect([0, 60, -300, 345].map(formatOffset)).toEqual(['UTC', 'UTC+1', 'UTC−5', 'UTC+5:45']);
  });
});

describe('timezone instant answer', () => {
  it('is registered', () => {
    const ctx = { currency: true, homeCurrency: 'HUF' };
    expect(matchInstant('time in tokyo', ctx)?.answer).toBe(timezoneAnswer);
    expect(matchInstant('time travel', ctx)).toBeNull();
  });
});
