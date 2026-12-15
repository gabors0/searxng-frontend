export type ReasoningMode = 'auto' | 'none' | 'low' | 'medium' | 'high' | 'off';
export type ShoppingRegion = 'eu' | 'hu';

export interface AiConfig {
  enabled: boolean;
  model: string;
  provider: string;
  isOpenRouter: boolean;
  zdr: boolean;
  reasoning: ReasoningMode;
}

export interface AppConfig {
  siteName: string;
  ai: AiConfig;
  shoppingRegions: ShoppingRegion[];
  currency: boolean;
}

export interface RawConfig {
  siteName?: unknown;
  ai?: {
    enabled?: unknown;
    model?: unknown;
    provider?: unknown;
    isOpenRouter?: unknown;
    zdr?: unknown;
    reasoning?: unknown;
  };
  shoppingRegions?: unknown;
  currency?: unknown;
}

declare global {
  interface Window {
    __CONFIG__?: RawConfig;
  }
}

export const DEFAULT_MODEL = 'nvidia/nemotron-3.5-super-vl';

const REASONING_MODES = new Set<ReasoningMode>(['auto', 'none', 'low', 'medium', 'high', 'off']);
const VALID_REGIONS = new Set<ShoppingRegion>(['eu', 'hu']);

function parseRegions(value: unknown): ShoppingRegion[] {
  const parts = Array.isArray(value)
    ? value.map((item) => String(item))
    : typeof value === 'string'
      ? value.split(/[\s,]+/)
      : [];
  const seen = new Set<ShoppingRegion>();
  for (const part of parts) {
    const code = part.trim().toLowerCase() as ShoppingRegion;
    if (VALID_REGIONS.has(code)) seen.add(code);
  }
  return Array.from(seen);
}

function nonEmpty(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

export function parseConfig(raw?: RawConfig): AppConfig {
  const ai = raw?.ai;
  const isOpenRouter = typeof ai?.isOpenRouter === 'boolean' ? ai.isOpenRouter : true;
  const model = nonEmpty(ai?.model, DEFAULT_MODEL);
  const rawReasoning = typeof ai?.reasoning === 'string' ? (ai.reasoning.trim().toLowerCase() as ReasoningMode) : undefined;
  const defaultReasoning: ReasoningMode = isOpenRouter && model === DEFAULT_MODEL ? 'auto' : 'off';

  return {
    siteName: nonEmpty(raw?.siteName, 'Search'),
    ai: {
      enabled: typeof ai?.enabled === 'boolean' ? ai.enabled : true,
      model,
      provider: nonEmpty(ai?.provider, isOpenRouter ? 'OpenRouter' : 'the AI provider'),
      isOpenRouter,
      zdr: typeof ai?.zdr === 'boolean' ? ai.zdr : isOpenRouter,
      reasoning: rawReasoning && REASONING_MODES.has(rawReasoning) ? rawReasoning : defaultReasoning,
    },
    shoppingRegions: parseRegions(raw?.shoppingRegions),
    currency: typeof raw?.currency === 'boolean' ? raw.currency : true,
  };
}

// Reads window.__CONFIG__ (injected by /config.js from Caddy) with safe defaults for local tests.
export function getConfig(): AppConfig {
  const raw = typeof window !== 'undefined' ? window.__CONFIG__ : undefined;
  return parseConfig(raw);
}
