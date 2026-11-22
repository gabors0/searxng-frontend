// Guesses whether a shopping result ships from the EU, and from Hungary in particular. No engine says where a shop's warehouse is, so this reads
// what there is: the country some engines (eBay) give for an item, else the shop's web address. An EU domain
// doesn't promise an EU warehouse; marketplaces like amazon.de also carry sellers who ship from elsewhere.

export type EuReason = 'country' | 'shop' | 'domain';

export interface OriginGuess {
  eu: boolean;
  hu: boolean;
  reason: EuReason;
}

// The 27 member states' country domains, plus .eu.
const EU_TLDS = new Set([
  'eu', 'at', 'be', 'bg', 'cy', 'cz', 'de', 'dk', 'ee', 'es', 'fi', 'fr', 'gr', 'hr', 'hu', 'ie', 'it', 'lt',
  'lu', 'lv', 'mt', 'nl', 'pl', 'pt', 'ro', 'se', 'si', 'sk',
]);

// Shops based in the EU, with warehouses there, that sell on a generic domain.
const EU_SHOPS = [
  'aboutyou.com', 'answear.com', 'bike24.com', 'bol.com', 'boozt.com', 'cdiscount.com', 'conrad.com', 'darty.com',
  'fnac.com', 'hm.com', 'lyko.com', 'miinto.com', 'notino.com', 'pccomponentes.com', 'reichelt.com',
  'vinted.com', 'zalando.com', 'zooplus.com',
];

// Marketplaces and shops that mostly ship from outside the EU, whatever their domain. These win over the rest.
const NON_EU_SHOPS = [
  'alibaba.com', 'aliexpress.com', 'aliexpress.us', 'amazon.com', 'banggood.com', 'bestbuy.com', 'decathlon.com',
  'dhgate.com', 'ebay.com', 'gearbest.com', 'joom.com', 'lightinthebox.com', 'newegg.com', 'shein.com',
  'target.com', 'temu.com', 'walmart.com', 'wish.com',
];

// Country names as engines write them, in English, German, French and Hungarian.
const EU_COUNTRIES = [
  'austria', 'österreich', 'autriche', 'ausztria', 'belgium', 'belgien', 'belgique', 'bulgaria',
  'bulgarien', 'bulgarie', 'bulgária', 'croatia', 'kroatien', 'croatie', 'horvátország', 'cyprus', 'zypern',
  'chypre', 'ciprus', 'czechia', 'czech republic', 'tschechien', 'tchéquie', 'république tchèque', 'csehország',
  'denmark', 'dänemark', 'danemark', 'dánia', 'estonia', 'estland', 'estonie', 'észtország', 'finland',
  'finnland', 'finlande', 'finnország', 'france', 'frankreich', 'franciaország', 'germany', 'deutschland',
  'allemagne', 'németország', 'greece', 'griechenland', 'grèce', 'görögország', 'hungary', 'ungarn', 'hongrie',
  'magyarország', 'ireland', 'irland', 'irlande', 'írország', 'italy', 'italien', 'italie', 'olaszország',
  'latvia', 'lettland', 'lettonie', 'lettország', 'lithuania', 'litauen', 'lituanie', 'litvánia', 'luxembourg',
  'luxemburg', 'malta', 'malte', 'netherlands', 'niederlande', 'pays-bas', 'hollandia', 'poland', 'polen',
  'pologne', 'lengyelország', 'portugal', 'portugália', 'romania', 'rumänien', 'roumanie', 'románia',
  'slovakia', 'slowakei', 'slovaquie', 'szlovákia', 'slovenia', 'slowenien', 'slovénie', 'szlovénia', 'spain',
  'spanien', 'espagne', 'spanyolország', 'sweden', 'schweden', 'suède', 'svédország',
];

const HUNGARY = ['hungary', 'ungarn', 'hongrie', 'magyarország'];

const NON_EU_COUNTRIES = [
  'china', 'chine', 'kína', 'hong kong', 'taiwan', 'japan', 'japon', 'korea', 'united states', 'usa',
  'vereinigte staaten', 'états-unis', 'egyesült államok', 'united kingdom', 'great britain', 'uk',
  'vereinigtes königreich', 'großbritannien', 'royaume-uni', 'egyesült királyság', 'switzerland', 'schweiz',
  'suisse', 'svájc', 'norway', 'norwegen', 'norvège', 'norvégia', 'turkey', 'türkei', 'turquie', 'törökország',
  'canada', 'kanada', 'australia', 'australien', 'india', 'indien', 'ukraine', 'ukrajna', 'serbia', 'serbien',
  'szerbia', 'russia', 'russland', 'oroszország', 'israel', 'izrael',
];

function mentions(text: string, names: readonly string[]): boolean {
  return names.some((name) => new RegExp(`(^|[^\\p{L}])${name}($|[^\\p{L}])`, 'u').test(text));
}

function onDomain(host: string, domains: readonly string[]): boolean {
  return domains.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

export function guessOrigin(result: { url: string; source_country?: string }): OriginGuess | null {
  let host: string;
  try {
    host = new URL(result.url).hostname.toLowerCase().replace(/\.$/, '');
  } catch {
    return null;
  }
  if (!host.includes('.')) return null;

  const country = result.source_country?.toLowerCase();
  if (country) {
    if (mentions(country, EU_COUNTRIES)) return { eu: true, hu: mentions(country, HUNGARY), reason: 'country' };
    if (mentions(country, NON_EU_COUNTRIES)) return { eu: false, hu: false, reason: 'country' };
  }
  if (onDomain(host, NON_EU_SHOPS)) return { eu: false, hu: false, reason: 'shop' };
  // These ship to Hungary, but from warehouses elsewhere in the EU.
  if (onDomain(host, EU_SHOPS)) return { eu: true, hu: false, reason: 'shop' };
  // The last label covers second-level forms like .com.pl too.
  const tld = host.slice(host.lastIndexOf('.') + 1);
  return { eu: EU_TLDS.has(tld), hu: tld === 'hu', reason: 'domain' };
}

// Whether a result passes the Ships from filter.
export function shipsFrom(result: { url: string; source_country?: string }, region: 'any' | 'eu' | 'hu'): boolean {
  if (region === 'any') return true;
  return guessOrigin(result)?.[region] ?? false;
}
