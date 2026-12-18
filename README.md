# searxng-frontend

A clean, fast single-page search frontend for [SearXNG](https://docs.searxng.org/), built with Svelte 5, Tailwind CSS 4, Vite, Caddy and a small Go image proxy. It talks to SearXNG's JSON API and adds optional AI summaries (via [OpenRouter](https://openrouter.ai/) or any OpenAI-compatible API such as Ollama or vLLM).

![A search for "voyager 1" in the dark theme with the clock logo: results with site icons and thumbnails, with the AI summary, an answered follow-up question and an infobox beside them](docs/screenshot.png)

## Features

- **General, Images, News and Shopping** search tabs with time ranges, paging, completions, instant answers, infoboxes and related searches.
- **Optional AI summaries** with numbered citations, hover/tap citation previews, up to four follow-up questions, and autonomous follow-up web search when snippets don't answer a question. Works with OpenRouter (zero-data-retention by default) or any OpenAI-compatible endpoint (Ollama, llama.cpp, vLLM, OpenAI, LiteLLM). Completely hidden when not configured.
- **Instant currency converter** for queries like `25 gbp to eur` or `€50 in usd`, using ECB daily reference rates via [Frankfurter](https://frankfurter.dev) without hitting search engines until you ask (can be disabled). Pick a home country in settings and a lone amount like `20 eur` converts to its currency.
- **Instant answers that run in your browser**, each an editable card shown before any web search (a link below runs the search): a calculator (`2+2*3`, `sqrt(2)`, `15% of 80`), unit conversion (`5 km to miles`, `100°F to °C`, `1 GiB to MB`), a color picker (`#ff8800`, `rgb(255 136 0)`, `color picker`), time zones (`time in tokyo`, `3pm est to cet`) and random generators (`flip a coin`, `roll 2d6`, `random number 1-100`, `generate password`, `uuid`).
- **Image viewer** with pan/zoom and server-proxied **Save** and **Copy**, backed by an SSRF-hardened Go proxy ([imgproxy/main.go](imgproxy/main.go)).
- **Themes, logos and per-category engine settings** — Light, Dark, Silver and Graphite themes, an optional live clock logo, safe search, language and per-category engine selection kept in browser `localStorage`.
- **Browser address-bar integration** via dynamically generated `/opensearch.xml`.
- **Lightweight and read-only friendly** — runs in a small Caddy + Go Alpine container under 64 MiB of RAM with `read_only: true` and no access logs.

When AI summaries are enabled, start a search with `-` to summarize just that search while the AI toggle is Off.

## Quick start

### Interactive installer (recommended)

Run the zero-dependency TUI installer to configure a fresh SearXNG stack or attach to an existing instance, generate `.env` (`chmod 600`) and `docker-compose.yml`, and optionally start the containers:

```sh
curl -fsSL https://raw.githubusercontent.com/gabors0/searxng-frontend/main/install.sh | bash
```

Pass `--help` to inspect non-interactive flags (`--mode`, `--dir`, `--bind`, `--rootless`, `--no-start`, `-y`). You can inspect the script first with `curl -fsSL https://raw.githubusercontent.com/gabors0/searxng-frontend/main/install.sh | less`.

### Option 1: Manual fresh stack (SearXNG + frontend)

1. Copy the example environment file and generate a random SearXNG secret:

   ```sh
   cp .env.example .env
   # Edit .env and replace SEARXNG_SECRET (e.g. openssl rand -hex 32)
   ```

2. Start both services:

   ```sh
   docker compose up -d
   ```

3. Open `http://127.0.0.1:8080`.

### Option 2: Attach to an existing SearXNG instance

1. Make sure your SearXNG `settings.yml` enables the `json` format (see [examples/searxng-settings.yml](examples/searxng-settings.yml)):

   ```yaml
   search:
     formats:
       - html
       - json
   ```

2. Add the frontend container to your compose stack (on the same Docker network as SearXNG, or pointing at its URL):

   ```yaml
   services:
     searxng-frontend:
       image: ghcr.io/gabors0/searxng-frontend:latest
       restart: unless-stopped
       ports:
         - "127.0.0.1:8080:80"
       environment:
         SEARXNG_URL: http://searxng:8080
         # SITE_NAME: My Search
         # OPENROUTER_API_KEY: sk-or-v1-...
       read_only: true
       tmpfs:
         - /data
         - /config
       security_opt:
         - no-new-privileges:true
       cap_drop:
         - ALL
       cap_add:
         - NET_BIND_SERVICE
   ```

> **Rootless / non-root containers:** Set `PORT=8080`, publish `127.0.0.1:8080:8080`, drop `NET_BIND_SERVICE`, run with `user: "1000:1000"`, and set writable `tmpfs` options (e.g. `"/data:uid=1000,gid=1000"`, `"/config:uid=1000,gid=1000"`).

## Configuration

All settings are configured via environment variables at runtime — no rebuild is required. See [.env.example](.env.example) for examples.

| Variable | Default | Purpose |
| --- | --- | --- |
| `SEARXNG_URL` | `http://searxng:8080` | Upstream SearXNG base URL (supports `http://`, `https://`, and optional path prefix). Falls back to `http://core:$SEARXNG_PORT` if `SEARXNG_PORT` is set. |
| `PORT` | `80` | HTTP port Caddy listens on inside the container. |
| `SITE_NAME` | `Search` | Page title suffix, logo alt text and OpenSearch short name. |
| `PUBLIC_URL` | *(from request)* | Public origin (e.g. `https://search.example.com`) for `/opensearch.xml`. If unset, derived from `X-Forwarded-Proto` and `Host`. |
| `OPENROUTER_API_KEY` | *(unset)* | OpenRouter API key. Alias for `AI_API_KEY`. Leave unset (with default `AI_API_URL`) to hide AI summaries completely. |
| `AI_API_URL` | `https://openrouter.ai/api/v1/chat/completions` | Any OpenAI-compatible chat completions endpoint (e.g. `http://ollama:11434/v1` or `https://api.openai.com/v1`). `/chat/completions` is appended if omitted. |
| `AI_API_KEY` | *(unset)* | Bearer token for `AI_API_URL`. Optional when using a local unauthenticated endpoint like Ollama or vLLM. |
| `AI_MODEL` | `nvidia/nemotron-3.5-super-vl` | Model ID sent in chat completion requests. |
| `AI_PROVIDER_NAME` | `OpenRouter` / `the AI provider` | Provider label shown in tooltips and error messages. |
| `AI_ZDR` | `true` (OpenRouter) / `false` | Request zero-data-retention providers on OpenRouter (`true`/`false`). |
| `AI_REASONING` | `auto` (default Nemotron) / `off` | Reasoning effort: `auto` (low only when searching), `none`, `low`, `medium`, `high`, or `off` (omit field). |
| `AI_ENABLED` | *(auto)* | Explicitly force AI summaries `true` or `false`. |
| `SHOPPING_REGIONS` | *(empty)* | Optional comma-separated "Ships from" filters for the Shopping tab (`eu`, `hu`, e.g. `eu,hu`). Empty hides the filter. |
| `CURRENCY_CONVERTER` | `true` | Set to `false` to disable the currency converter and `/fx` proxy to Frankfurter. |
| `IMGPROXY_ADDR` | `127.0.0.1:8085` | Internal listen address for the image proxy. |

### Using a local model (Ollama / vLLM / llama.cpp)

```yaml
environment:
  SEARXNG_URL: http://searxng:8080
  AI_API_URL: http://ollama:11434/v1
  AI_MODEL: qwen3:8b
  AI_PROVIDER_NAME: Ollama
```

## Security and privacy

- **Put authentication in front when AI summaries are enabled.** The container has no built-in login or rate limiting, and `Sec-Fetch-Site: same-origin` only blocks cross-site *browser* requests — not direct `curl` calls. Exposing an instance with `OPENROUTER_API_KEY` or `AI_API_URL` publicly without auth (such as Tailscale, Authelia, Authentik, Cloudflare Access, or reverse-proxy basic auth) will allow anyone to spend your API credit or use `/img` as an image proxy.
- **No query logging:** Caddy runs with access logging off and serves `Referrer-Policy: no-referrer` plus a strict Content Security Policy.
- **Stripped upstream headers:** Requests to `/ai/summary`, `/fx/*` and `/img` strip cookies, `X-Forwarded-*` and browser headers before leaving the container.
- **External requests:** Result thumbnails and site icons load directly in your browser (so those hosts see your IP). Save/Copy routes through the SSRF-hardened Go image proxy (blocks private, loopback, link-local, CGNAT/Tailscale addresses and SVG). Currency conversions proxy through `/fx` to `api.frankfurter.dev` unless `CURRENCY_CONVERTER=false`.

## Reverse proxy

Caddy listens on plain HTTP (`PORT`, default `80`) and expects a reverse proxy in front to terminate TLS and pass `Host` and `X-Forwarded-Proto`.

Example Caddyfile on your host:

```caddy
search.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

Example Nginx location:

```nginx
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_buffering off; # Required for streamed AI summaries
}
```

## Troubleshooting

- **403 error on search:** Make sure `json` is listed under `search.formats` in SearXNG's `settings.yml` and restart SearXNG.
- **429 rate-limited error:** If SearXNG's `server.limiter` is enabled, either disable it for private/authenticated deployments or ensure your proxy forwards real client IPs and Valkey/Redis is configured per SearXNG's docs.
- **Shopping tab falls back to web results:** SearXNG disables most shopping engines by default. Enable engines in the `shopping` category (such as `ebay`) in `settings.yml`.

## How it fits together

The production image runs Caddy and `imgproxy` side by side ([Caddyfile](Caddyfile)):

| Path | Goes to |
| --- | --- |
| `/api/*` | SearXNG (`SEARXNG_URL`) |
| `/ai/summary` | OpenAI-compatible chat completions (`AI_API_URL`), injecting `AI_API_KEY` on the server |
| `/img` | [imgproxy/main.go](imgproxy/main.go), which only fetches public HTTP(S) image URLs |
| `/fx/v1/latest` | Frankfurter exchange rates (`api.frankfurter.dev`), unless `CURRENCY_CONVERTER=false` |
| `/config.js`, `/opensearch.xml` | Rendered in memory by Caddy from environment variables |
| `/healthz` | `200 OK` |
| everything else | Static SPA from `/srv` |

## Development

Requires Node 26+ (frontend) and Go 1.27+ (optional, for the image proxy).

```sh
npm install
npm run dev
```

In development, Vite proxies `/api` (`127.0.0.1:8083`), `/ai` (`127.0.0.1:8084`), `/img` (started automatically on `127.0.0.1:8085`) and `/fx` (Frankfurter), and serves `/config.js` from environment variables.

| Command | Does |
| --- | --- |
| `npm run dev` | Starts the dev server |
| `npm run check` | Type-checks with `svelte-check` |
| `npm test` | Runs unit tests with Vitest |
| `npm run build` | Builds the app into `dist/` |

## License

Licensed under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-or-later). Bundled fonts (`Geist`, `Geist Mono`, `Source Serif 4`) remain under their respective SIL Open Font Licenses in `src/assets/fonts/`.
