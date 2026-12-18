import { describe, expect, it } from 'vitest';
import { matchInstant, type InstantContext } from './index';

// Each widget tests its own parser; this checks them together, since the first match wins and a loose parser
// further up the list could take another widget's queries, or an ordinary search.
const ctx: InstantContext = { currency: true, homeCurrency: '' };
const owner = (query: string, context = ctx) => matchInstant(query, context)?.answer.id ?? null;

describe('instant answer routing', () => {
  it.each([
    ['25 gbp to eur', 'currency'],
    ['€50 in usd', 'currency'],
    ['time in tokyo', 'timezone'],
    ['3pm est to cet', 'timezone'],
    ['4am et to cet', 'timezone'],
    ['5 km to miles', 'units'],
    ['100°F to °C', 'units'],
    ['1 gb to mb', 'units'],
    ['2+2*3', 'calculator'],
    ['sqrt(2)', 'calculator'],
    ['15% of 80', 'calculator'],
    ['#ff8800', 'color'],
    ['rgb(255 136 0)', 'color'],
    ['color picker', 'color'],
    ['flip a coin', 'random'],
    ['roll 2d6', 'random'],
    ['random number between 1 and 100', 'random'],
    ['generate password', 'random'],
    ['uuid', 'random'],
  ])('%s goes to %s', (query, id) => {
    expect(owner(query)).toBe(id);
  });

  it('sends lone amounts to the currency converter only with a home country', () => {
    expect(owner('20 eur')).toBeNull();
    expect(owner('20 eur', { currency: true, homeCurrency: 'HUF' })).toBe('currency');
  });

  it.each([
    'weather budapest',
    'iphone 15 pro',
    'top 10 movies 2024',
    'windows 11',
    'covid 19',
    '1 in 4 people',
    'best time to visit tokyo',
    'time magazine',
    'red dead redemption',
    '#hashtag',
    '24/7 pharmacy',
    'route 66',
    '5 to 10',
    'password manager',
    'dice game rules',
    '2024',
    'euro',
    'tokyo',
  ])('leaves "%s" to the web search', (query) => {
    expect(owner(query)).toBeNull();
  });
});
