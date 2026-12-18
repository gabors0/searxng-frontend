import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App.svelte';
import { setAiSummary } from './lib/ai-summary.svelte';
import { setHomeCountry } from './lib/search-prefs.svelte';

class FakeResizeObserver {
  observe() {}
  disconnect() {}
}

let component: ReturnType<typeof mount> | undefined;
let requests: string[] = [];

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

function sseResponse(text: string): Response {
  const chunk = JSON.stringify({ choices: [{ delta: { content: text }, finish_reason: 'stop' }] });
  return new Response(`data: ${chunk}\n\ndata: [DONE]\n\n`, {
    status: 200,
    headers: { 'content-type': 'text/event-stream' },
  });
}

function searchPayload(query: string) {
  return {
    query,
    results: [
      {
        url: 'https://example.com/rates',
        title: `Results for ${query}`,
        content: 'Exchange rate overview.',
        engine: 'duckduckgo',
        engines: ['duckduckgo'],
        publishedDate: null,
        img_src: '',
      },
    ],
    answers: [],
    corrections: [],
    infoboxes: [],
    suggestions: [],
    unresponsive_engines: [],
  };
}

async function settle() {
  for (let i = 0; i < 4; i += 1) {
    flushSync();
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  flushSync();
}

function open(url: string) {
  history.replaceState(null, '', url);
  component = mount(App, { target: document.body });
  flushSync();
}

beforeEach(() => {
  requests = [];
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  vi.stubGlobal('scrollTo', vi.fn());
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      requests.push(url);
      if (url.startsWith('/fx/v1/latest')) {
        return jsonResponse({ date: '2026-11-20', rates: { HUF: 480, EUR: 1.18, USD: 1.27 } });
      }
      if (url.startsWith('/api/search')) {
        const q = new URL(url, 'http://localhost').searchParams.get('q') ?? '';
        return jsonResponse(searchPayload(q));
      }
      if (url === '/ai/summary') {
        return sseResponse('A short summary [1].');
      }
      return jsonResponse({});
    }),
  );
  setAiSummary('off');
});

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  delete window.__CONFIG__;
  setAiSummary('off');
  history.replaceState(null, '', '/');
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('currency conversion manual search', () => {
  it('shows the converter without auto-searching or summarizing until requested', async () => {
    setAiSummary('on');
    open('/?q=25+gbp+to+huf');
    await settle();

    expect(document.querySelector('[aria-label="Currency conversion"]')).not.toBeNull();
    expect(requests.some((url) => url.startsWith('/fx/v1/latest'))).toBe(true);
    expect(requests.some((url) => url.startsWith('/api/search'))).toBe(false);
    expect(requests.some((url) => url === '/ai/summary')).toBe(false);

    const searchLink = document.querySelector<HTMLAnchorElement>('a[href="/?q=25+gbp+to+huf&results=1"]');
    expect(searchLink).not.toBeNull();
    expect(searchLink!.parentElement!.textContent).toContain('Web results & AI summary');

    searchLink!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    await settle();

    expect(location.search).toBe('?q=25+gbp+to+huf&results=1');
    expect(requests.some((url) => url.startsWith('/api/search'))).toBe(true);
    expect(requests.some((url) => url === '/ai/summary')).toBe(true);
    expect(document.body.textContent).toContain('Results for 25 gbp to huf');
    expect(document.querySelector('[aria-label="AI summary"]')).not.toBeNull();
  });

  it('skips the summary when AI summary is off unless requested with -', async () => {
    open('/?q=25+gbp+to+huf');
    await settle();

    const searchLink = document.querySelector<HTMLAnchorElement>('a[href="/?q=25+gbp+to+huf&results=1"]');
    expect(searchLink).not.toBeNull();
    expect(searchLink!.parentElement!.textContent).not.toContain('AI summary');

    searchLink!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    await settle();

    expect(requests.some((url) => url.startsWith('/api/search'))).toBe(true);
    expect(requests.some((url) => url === '/ai/summary')).toBe(false);
    expect(document.querySelector('[aria-label="AI summary"]')).toBeNull();
  });

  it('defers a - prefixed conversion until started, then runs both search and summary', async () => {
    open('/?q=-+25+gbp+to+huf');
    await settle();

    expect(requests.some((url) => url.startsWith('/api/search'))).toBe(false);
    expect(requests.some((url) => url === '/ai/summary')).toBe(false);

    const searchLink = document.querySelector<HTMLAnchorElement>('a[href="/?q=-+25+gbp+to+huf&results=1"]');
    expect(searchLink).not.toBeNull();
    expect(searchLink!.parentElement!.textContent).toContain('Web results & AI summary');

    searchLink!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    await settle();

    expect(requests.some((url) => url.startsWith('/api/search'))).toBe(true);
    expect(requests.some((url) => url === '/ai/summary')).toBe(true);
  });

  it('starts searching when a time filter is picked, and keeps results when returning to Any time', async () => {
    open('/?q=25+gbp+to+huf');
    await settle();
    expect(requests.some((url) => url.startsWith('/api/search'))).toBe(false);

    const weekLink = document.querySelector<HTMLAnchorElement>('a[href="/?q=25+gbp+to+huf&time=week"]');
    expect(weekLink).not.toBeNull();
    weekLink!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    await settle();

    expect(requests.filter((url) => url.startsWith('/api/search')).length).toBe(1);

    const anyTimeLink = document.querySelector<HTMLAnchorElement>('a[href="/?q=25+gbp+to+huf&results=1"]');
    expect(anyTimeLink).not.toBeNull();
    anyTimeLink!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    await settle();

    expect(location.search).toBe('?q=25+gbp+to+huf&results=1');
    expect(requests.filter((url) => url.startsWith('/api/search')).length).toBe(2);
  });

  it('still auto-searches non-conversion queries', async () => {
    open('/?q=mount+everest');
    await settle();

    expect(document.querySelector('[aria-label="Currency conversion"]')).toBeNull();
    expect(requests.some((url) => url.startsWith('/api/search'))).toBe(true);
  });
});

describe('instant answers', () => {
  it('rolls again when the same query is searched again', async () => {
    open('/?q=flip+a+coin');
    await settle();
    const card = () => document.querySelector('[aria-label="Coin flip"]')!;
    expect(card().querySelector('.flip')).toBeNull();

    document.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await settle();

    // The coin turns over even when it lands the same way up, and the web still isn't searched.
    expect(card().querySelector('.flip')?.textContent).toMatch(/^(?:Heads|Tails)$/);
    expect(location.search).toBe('?q=flip+a+coin');
    expect(requests.some((url) => url.startsWith('/api/search'))).toBe(false);
  });
});

describe('home currency', () => {
  afterEach(() => setHomeCountry(''));

  it('converts a lone amount once a country is picked in settings', async () => {
    open('/');
    const select = document.querySelector<HTMLSelectElement>('#home-country')!;
    expect(select.value).toBe('');
    select.value = 'HU';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    expect(localStorage.getItem('homeCountry')).toBe('HU');

    unmount(component!);
    document.body.innerHTML = '';
    open('/?q=20+eur');
    await settle();

    expect(document.querySelector('[aria-label="Currency conversion"]')!.textContent).toContain('1 EUR = 480 HUF');
    expect(requests.some((url) => url.startsWith('/api/search'))).toBe(false);
  });

  it('is not offered when conversions are disabled', () => {
    window.__CONFIG__ = { currency: false };
    open('/');
    expect(document.querySelector('#home-country')).toBeNull();
  });
});

describe('runtime configuration', () => {
  it('hides AI UI and skips summaries when AI is disabled', async () => {
    window.__CONFIG__ = { siteName: 'Acme Search', ai: { enabled: false } };
    setAiSummary('on');
    open('/?q=mount+everest');
    await settle();

    expect(document.title).toBe('mount everest - Acme Search');
    expect(document.querySelector('#ai-toggle-label')).toBeNull();
    expect(document.querySelector('[aria-label="AI summary"]')).toBeNull();
    expect(requests.some((url) => url === '/ai/summary')).toBe(false);
  });

  it('hides the shopping Ships from filter by default and shows configured regions', async () => {
    open('/?q=boots&category=shopping');
    await settle();
    expect(document.querySelector('#ships-label')).toBeNull();

    unmount(component!);
    component = undefined;
    document.body.innerHTML = '';
    window.__CONFIG__ = { shoppingRegions: 'eu,hu' };
    open('/?q=boots&category=shopping');
    await settle();

    expect(document.querySelector('#ships-label')).not.toBeNull();
    expect(document.body.textContent).toContain('The EU');
    expect(document.body.textContent).toContain('Hungary');
  });

  it('bypasses the currency converter when disabled', async () => {
    window.__CONFIG__ = { currency: false };
    open('/?q=25+gbp+to+huf');
    await settle();

    expect(document.querySelector('[aria-label="Currency conversion"]')).toBeNull();
    expect(requests.some((url) => url.startsWith('/fx/v1/latest'))).toBe(false);
    expect(requests.some((url) => url.startsWith('/api/search'))).toBe(true);
  });
});
