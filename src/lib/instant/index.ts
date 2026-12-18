// Instant answers: cards that answer a query on the page itself, in place of a web search until one is asked for.
//
// To add one, say "xxx":
//   xxx.ts              parse the query; return what the card needs, or null to leave the query alone
//   XxxCard.svelte      takes { match }, what the parser returned
//   xxx-answer.ts       export const xxxAnswer: InstantAnswer<Xxx>
//   xxx.test.ts         test the parser
//   INSTANT_ANSWERS     add xxxAnswer below
import type { Component } from 'svelte';
import { calculatorAnswer } from './calculator-answer';
import { colorAnswer } from './color-answer';
import { currencyAnswer } from './currency-answer';
import { randomAnswer } from './random-answer';
import { timezoneAnswer } from './timezone-answer';
import { unitsAnswer } from './units-answer';

export interface InstantContext {
  // Whether the server proxies exchange rates at /fx.
  currency: boolean;
  // '' when off, else an ISO code such as 'HUF', which lone amounts convert to.
  homeCurrency: string;
}

export interface InstantAnswer<T = unknown> {
  id: string;
  // null leaves the query to the next entry, and in the end to the web search.
  match(query: string, ctx: InstantContext): T | null;
  // repeat counts searches for the same query again, which a card may take as a request to redo its answer.
  component: Component<{ match: T; repeat?: number }>;
  // A new key remounts the card, so it starts afresh from the new query.
  key(match: T): string;
  // SearXNG answer engines this card replaces.
  hidesEngines: string[];
}

// Tried in order, and the first match wins.
export const INSTANT_ANSWERS: InstantAnswer<any>[] = [
  currencyAnswer,
  timezoneAnswer,
  unitsAnswer,
  calculatorAnswer,
  colorAnswer,
  randomAnswer,
];

export function matchInstant(query: string, ctx: InstantContext): { answer: InstantAnswer<any>; match: unknown } | null {
  for (const answer of INSTANT_ANSWERS) {
    const match = answer.match(query, ctx);
    if (match !== null) return { answer, match };
  }
  return null;
}
