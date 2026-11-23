import { describe, expect, it } from 'vitest';
import { hrefFor, readRoute, searchText, wantsSummary, type Route } from './route';

describe('readRoute', () => {
  it('falls back to the defaults for an empty query string', () => {
    expect(readRoute('')).toEqual({ q: '', category: 'general', page: 1, time: 'any', ships: 'any', results: false });
  });

  it('reads every part of the address', () => {
    expect(readRoute('?q=%20cats%20&category=images&time=week&page=3')).toEqual({
      q: 'cats',
      category: 'images',
      page: 3,
      time: 'week',
      ships: 'any',
      results: false,
    });
  });

  it('ignores values it does not know', () => {
    for (const page of ['0', '-2', '1.5', 'abc']) {
      expect(readRoute(`?q=a&category=videos&time=decade&page=${page}`)).toEqual({
        q: 'a',
        category: 'general',
        page: 1,
        time: 'any',
        ships: 'any',
        results: false,
      });
    }
  });
});

describe('hrefFor', () => {
  it('leaves the defaults out of the address', () => {
    expect(hrefFor({ q: '', category: 'general', page: 1, time: 'any', ships: 'any', results: false })).toBe('/');
    expect(hrefFor({ q: 'cats', category: 'general', page: 1, time: 'any', ships: 'any', results: false })).toBe('/?q=cats');
  });

  it('round-trips through readRoute', () => {
    const route: Route = { q: '- a&b=c ?', category: 'news', page: 4, time: 'month', ships: 'any', results: false };
    expect(readRoute(hrefFor(route).slice(1))).toEqual(route);
    const shopping: Route = { q: 'boots', category: 'shopping', page: 2, time: 'any', ships: 'hu', results: false };
    expect(hrefFor(shopping)).toBe('/?q=boots&category=shopping&page=2&ships=hu');
    expect(readRoute(hrefFor(shopping).slice(1))).toEqual(shopping);
    const conversion: Route = { q: '25 gbp to huf', category: 'general', page: 1, time: 'any', ships: 'any', results: true };
    expect(hrefFor(conversion)).toBe('/?q=25+gbp+to+huf&results=1');
    expect(readRoute(hrefFor(conversion).slice(1))).toEqual(conversion);
  });

  it('keeps the shipping filter to shopping', () => {
    expect(hrefFor({ q: 'boots', category: 'general', page: 1, time: 'any', ships: 'eu', results: false })).toBe('/?q=boots');
    expect(readRoute('?q=boots&ships=eu').ships).toBe('any');
    expect(readRoute('?q=boots&category=shopping&ships=mars').ships).toBe('any');
  });

  it('keeps results=1 to general searches with a query', () => {
    expect(hrefFor({ q: '', category: 'general', page: 1, time: 'any', ships: 'any', results: true })).toBe('/');
    expect(hrefFor({ q: '25 gbp to huf', category: 'images', page: 1, time: 'any', ships: 'any', results: true })).toBe(
      '/?q=25+gbp+to+huf&category=images',
    );
    expect(readRoute('?results=1').results).toBe(false);
    expect(readRoute('?q=25+gbp+to+huf&category=images&results=1').results).toBe(false);
    expect(readRoute('?q=25+gbp+to+huf&results=2').results).toBe(false);
  });

  it('reads the old EU filter address', () => {
    expect(readRoute('?q=boots&category=shopping&eu=1').ships).toBe('eu');
  });
});

describe('the summary prefix', () => {
  it('asks for a summary and is removed from the search', () => {
    expect(wantsSummary('- tallest mountain')).toBe(true);
    expect(searchText('- tallest mountain')).toBe('tallest mountain');
    expect(searchText('-tallest')).toBe('tallest');
  });

  it('leaves other searches alone', () => {
    expect(wantsSummary('cats -dogs')).toBe(false);
    expect(searchText('cats -dogs')).toBe('cats -dogs');
    expect(searchText('-')).toBe('');
  });
});
