import type { Category, TimeRange } from './searxng';

export interface Route {
  q: string;
  category: Category;
  page: number;
  time: TimeRange;
  // Only show shopping results that look like they ship from there. It has no effect on other categories.
  ships: Ships;
  // Ask for web results even when the query is answered directly, such as by the currency converter.
  results: boolean;
}

export const CATEGORIES: { id: Category; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'images', label: 'Images' },
  { id: 'news', label: 'News' },
  { id: 'shopping', label: 'Shopping' },
];

export type Ships = 'any' | 'eu' | 'hu';

export const SHIPS: { id: Ships; label: string }[] = [
  { id: 'any', label: 'Anywhere' },
  { id: 'eu', label: 'The EU' },
  { id: 'hu', label: 'Hungary' },
];

export const TIME_RANGES: { id: TimeRange; label: string }[] = [
  { id: 'any', label: 'Any time' },
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'year', label: 'Year' },
];

// A leading "-" asks for an AI summary of that search, even with the setting off. It's removed before searching,
// because engines read "-word" as leaving that word out.
const SUMMARY_PREFIX = /^-\s*/;

export function wantsSummary(q: string): boolean {
  return SUMMARY_PREFIX.test(q);
}

export function searchText(q: string): string {
  return q.replace(SUMMARY_PREFIX, '');
}

export function readRoute(search: string): Route {
  const params = new URLSearchParams(search);
  const q = params.get('q')?.trim() ?? '';
  const category = CATEGORIES.find((c) => c.id === params.get('category'))?.id ?? 'general';
  const time = params.get('time');
  const page = Number(params.get('page'));
  return {
    q,
    category,
    page: Number.isInteger(page) && page > 0 ? page : 1,
    time: TIME_RANGES.find((t) => t.id === time)?.id ?? 'any',
    // eu=1 is how the EU filter was first written.
    ships:
      category !== 'shopping'
        ? 'any'
        : (SHIPS.find((s) => s.id === params.get('ships'))?.id ?? (params.get('eu') === '1' ? 'eu' : 'any')),
    results: Boolean(q) && category === 'general' && params.get('results') === '1',
  };
}

export function hrefFor(route: Route): string {
  const params = new URLSearchParams();
  if (route.q) params.set('q', route.q);
  if (route.category !== 'general') params.set('category', route.category);
  if (route.time !== 'any') params.set('time', route.time);
  if (route.page > 1) params.set('page', String(route.page));
  if (route.ships !== 'any' && route.category === 'shopping') params.set('ships', route.ships);
  if (route.results && route.category === 'general' && route.q) params.set('results', '1');
  const query = params.toString();
  return query ? `/?${query}` : '/';
}
