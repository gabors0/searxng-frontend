// Kept apart from random.ts, which the card imports, so the two don't import each other.
import { parseRandom, type RandomMatch } from './random';
import RandomCard from './RandomCard.svelte';
import type { InstantAnswer } from './index';

export const randomAnswer: InstantAnswer<RandomMatch> = {
  id: 'random',
  match: (query) => parseRandom(query),
  component: RandomCard,
  key: (match) => JSON.stringify(match),
  hidesEngines: ['random', 'answerer: random'],
};
