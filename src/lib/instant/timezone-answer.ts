// Kept apart from timezone.ts, which the card imports, so the two don't import each other.
import { parseTimeQuery, type TimeQuery } from './timezone';
import TimezoneCard from './TimezoneCard.svelte';
import type { InstantAnswer } from './index';

export const timezoneAnswer: InstantAnswer<TimeQuery> = {
  id: 'timezone',
  match: (query) => parseTimeQuery(query),
  component: TimezoneCard,
  key: ({ from, to, time }) => `${from.label} ${to.label} ${time}`,
  hidesEngines: ['plugin: time_zone'],
};
