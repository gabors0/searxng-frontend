// Kept apart from calculator.ts, which the card imports, so the two don't import each other.
import { parseCalculation, type Calculation } from './calculator';
import CalculatorCard from './CalculatorCard.svelte';
import type { InstantAnswer } from './index';

export const calculatorAnswer: InstantAnswer<Calculation> = {
  id: 'calculator',
  match: parseCalculation,
  component: CalculatorCard,
  key: ({ expression }) => expression,
  hidesEngines: ['calculator', 'plugin: calculator'],
};
