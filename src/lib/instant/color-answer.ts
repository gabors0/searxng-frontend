// Kept apart from color.ts, which the card imports, so the two don't import each other.
import { formatHex, parseColor, type ColorMatch } from './color';
import ColorCard from './ColorCard.svelte';
import type { InstantAnswer } from './index';

export const colorAnswer: InstantAnswer<ColorMatch> = {
  id: 'color',
  match: (query) => parseColor(query),
  component: ColorCard,
  key: ({ rgb, alpha }) => formatHex(rgb, alpha),
  hidesEngines: [],
};
