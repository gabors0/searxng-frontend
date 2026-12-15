import { describe, expect, it } from 'vitest';
import { DEFAULT_MODEL, parseConfig } from './config';

describe('parseConfig', () => {
  it('returns sensible defaults when no runtime config is present', () => {
    expect(parseConfig()).toEqual({
      siteName: 'Search',
      ai: {
        enabled: true,
        model: DEFAULT_MODEL,
        provider: 'OpenRouter',
        isOpenRouter: true,
        zdr: true,
        reasoning: 'auto',
      },
      shoppingRegions: [],
      currency: true,
    });
  });

  it('defaults non-OpenRouter endpoints without ZDR or reasoning', () => {
    expect(
      parseConfig({
        siteName: 'Local Search',
        ai: { enabled: true, isOpenRouter: false, model: 'qwen3:8b' },
        shoppingRegions: 'eu, hu, invalid, eu',
        currency: false,
      }),
    ).toEqual({
      siteName: 'Local Search',
      ai: {
        enabled: true,
        model: 'qwen3:8b',
        provider: 'the AI provider',
        isOpenRouter: false,
        zdr: false,
        reasoning: 'off',
      },
      shoppingRegions: ['eu', 'hu'],
      currency: false,
    });
  });

  it('defaults non-default OpenRouter models to reasoning off unless explicitly set', () => {
    expect(parseConfig({ ai: { isOpenRouter: true, model: 'openai/gpt-4o-mini' } }).ai.reasoning).toBe('off');
    expect(parseConfig({ ai: { isOpenRouter: true, model: 'openai/gpt-4o-mini', reasoning: 'low' } }).ai.reasoning).toBe(
      'low',
    );
  });
});
