// Kept apart from currency.ts, which the card imports, so the two don't import each other.
import { parseConversion, type Conversion } from './currency';
import CurrencyCard from './CurrencyCard.svelte';
import type { InstantAnswer } from './index';

export const currencyAnswer: InstantAnswer<Conversion> = {
  id: 'currency',
  match: (query, ctx) => (ctx.currency ? parseConversion(query, ctx.homeCurrency) : null),
  component: CurrencyCard,
  key: ({ amount, from, to }) => `${amount} ${from} ${to}`,
  hidesEngines: ['currency'],
};
