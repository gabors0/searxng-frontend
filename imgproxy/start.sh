#!/bin/sh
# Normalizes environment variables and runs the image proxy beside Caddy.
# Caddy stays PID 1 so it receives the container's stop signal directly.
set -eu

split_url() {
	raw="${1%/}"
	case "$raw" in
		http://* | https://*)
			scheme="${raw%%://*}"
			rest="${raw#*://}"
			;;
		*)
			scheme="http"
			rest="$raw"
			;;
	esac
	host="${rest%%/*}"
	if [ "$host" = "$rest" ]; then
		url_path=""
	else
		url_path="/${rest#*/}"
	fi
	url_origin="${scheme}://${host}"
}

normalize_bool() {
	case "$(printf '%s' "$1" | tr '[:upper:]' '[:lower:]')" in
		1 | true | yes | on) printf 'true' ;;
		0 | false | no | off) printf 'false' ;;
		*) printf '%s' "$2" ;;
	esac
}

# SearXNG upstream. Falls back to core:$SEARXNG_PORT for backwards compatibility.
if [ -z "${SEARXNG_URL:-}" ]; then
	if [ -n "${SEARXNG_PORT:-}" ]; then
		SEARXNG_URL="http://core:${SEARXNG_PORT}"
	else
		SEARXNG_URL="http://searxng:8080"
	fi
fi
split_url "$SEARXNG_URL"
SEARXNG_ORIGIN="$url_origin"
SEARXNG_PATH="$url_path"

# AI summary backend: any OpenAI-compatible chat completions endpoint (OpenRouter by default).
DEFAULT_AI_API_URL="https://openrouter.ai/api/v1/chat/completions"
DEFAULT_AI_MODEL="nvidia/nemotron-3.5-super-vl"

AI_API_KEY="${AI_API_KEY:-${OPENROUTER_API_KEY:-}}"
AI_API_URL="${AI_API_URL:-$DEFAULT_AI_API_URL}"
split_url "$AI_API_URL"
AI_API_ORIGIN="$url_origin"
case "$url_path" in
	"") AI_API_PATH="/v1/chat/completions" ;;
	*/chat/completions) AI_API_PATH="$url_path" ;;
	*) AI_API_PATH="${url_path}/chat/completions" ;;
esac

case "$AI_API_ORIGIN" in
	https://openrouter.ai | https://openrouter.ai:443) AI_IS_OPENROUTER="true" ;;
	*) AI_IS_OPENROUTER="false" ;;
esac

AI_MODEL="${AI_MODEL:-${OPENROUTER_MODEL:-$DEFAULT_AI_MODEL}}"

if [ -n "${AI_ENABLED:-}" ]; then
	AI_ENABLED="$(normalize_bool "$AI_ENABLED" "false")"
elif [ -n "$AI_API_KEY" ] || [ "$AI_IS_OPENROUTER" = "false" ]; then
	AI_ENABLED="true"
else
	AI_ENABLED="false"
fi

if [ -z "${AI_PROVIDER_NAME:-}" ]; then
	if [ "$AI_IS_OPENROUTER" = "true" ]; then
		AI_PROVIDER_NAME="OpenRouter"
	else
		AI_PROVIDER_NAME="the AI provider"
	fi
fi

if [ -n "${AI_ZDR:-}" ]; then
	AI_ZDR="$(normalize_bool "$AI_ZDR" "$AI_IS_OPENROUTER")"
else
	AI_ZDR="$AI_IS_OPENROUTER"
fi

if [ -z "${AI_REASONING:-}" ]; then
	if [ "$AI_IS_OPENROUTER" = "true" ] && [ "$AI_MODEL" = "$DEFAULT_AI_MODEL" ]; then
		AI_REASONING="auto"
	else
		AI_REASONING="off"
	fi
fi

PORT="${PORT:-80}"
SITE_NAME="${SITE_NAME:-Search}"
PUBLIC_URL="${PUBLIC_URL:-}"
PUBLIC_URL="${PUBLIC_URL%/}"
SHOPPING_REGIONS="${SHOPPING_REGIONS:-}"
CURRENCY_CONVERTER="$(normalize_bool "${CURRENCY_CONVERTER:-true}" "true")"
IMGPROXY_ADDR="${IMGPROXY_ADDR:-127.0.0.1:8085}"

export PORT SITE_NAME PUBLIC_URL SHOPPING_REGIONS CURRENCY_CONVERTER IMGPROXY_ADDR
export SEARXNG_ORIGIN SEARXNG_PATH
export AI_API_ORIGIN AI_API_PATH AI_API_KEY AI_MODEL AI_ENABLED AI_IS_OPENROUTER AI_PROVIDER_NAME AI_ZDR AI_REASONING

imgproxy &
exec caddy run --config /etc/caddy/Caddyfile --adapter caddyfile
