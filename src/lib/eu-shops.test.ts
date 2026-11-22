import { describe, expect, it } from 'vitest';
import { guessEu } from './eu-shops';

const eu = (url: string, source_country?: string) => guessEu({ url, source_country })?.eu;

describe('guessEu', () => {
  it('counts EU country domains and .eu', () => {
    expect(eu('https://www.amazon.de/dp/B0')).toBe(true);
    expect(eu('https://shop.example.hu/termek')).toBe(true);
    expect(eu('https://example.com.pl/')).toBe(true);
    expect(eu('https://www.bergfreunde.eu/')).toBe(true);
  });

  it('leaves out other domains', () => {
    expect(eu('https://www.amazon.com/dp/B0')).toBe(false);
    expect(eu('https://foo.co.uk/')).toBe(false);
    expect(eu('https://example.ch/')).toBe(false);
    expect(eu('https://example.com/')).toBe(false);
  });

  it('knows EU shops on generic domains and non-EU marketplaces anywhere', () => {
    expect(eu('https://en.zalando.com/x')).toBe(true);
    expect(eu('https://www.bol.com/nl/')).toBe(true);
    expect(eu('https://www.aliexpress.com/item/1')).toBe(false);
    expect(eu('https://de.aliexpress.com/item/1')).toBe(false);
    expect(eu('https://www.temu.com/de/x')).toBe(false);
  });

  it('trusts the country an engine gives over the domain', () => {
    expect(eu('https://www.ebay.com/itm/1', 'from Germany')).toBe(true);
    expect(eu('https://www.ebay.de/itm/1', 'aus China')).toBe(false);
    expect(eu('https://www.ebay.de/itm/1', 'from UK')).toBe(false);
    expect(guessEu({ url: 'https://www.ebay.de/itm/1', source_country: 'aus Deutschland' })?.reason).toBe('country');
    // Words that only contain a country's name don't count.
    expect(eu('https://www.ebay.de/itm/1', 'Ukulele')).toBe(true);
  });

  it('gives nothing for an address it cannot read', () => {
    expect(guessEu({ url: 'not a url' })).toBeNull();
    expect(guessEu({ url: 'http://localhost/' })).toBeNull();
  });
});
