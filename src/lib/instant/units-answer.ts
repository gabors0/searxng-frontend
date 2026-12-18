// Kept apart from units.ts, which the card imports, so the two don't import each other.
import type { InstantAnswer } from './index';
import { parseUnitConversion, type UnitConversion } from './units';
import UnitsCard from './UnitsCard.svelte';

export const unitsAnswer: InstantAnswer<UnitConversion> = {
  id: 'units',
  match: (query) => parseUnitConversion(query),
  component: UnitsCard,
  key: ({ amount, from, to }) => `${amount} ${from} ${to}`,
  // SearXNG names a plugin's answers "plugin: <id>".
  hidesEngines: ['unit_converter', 'plugin: unit_converter'],
};
