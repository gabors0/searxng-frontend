#!/usr/bin/env bash
# Interactive installer for searxng-frontend
# https://github.com/gabors0/searxng-frontend
#
# Usage:
#   curl -fsSL https://raw.githubusercontent.com/gabors0/searxng-frontend/main/install.sh | bash
#   ./install.sh [options]

set -euo pipefail

# -----------------------------------------------------------------------------
# Defaults & state
# -----------------------------------------------------------------------------

IMAGE="${SEARXNG_FRONTEND_IMAGE:-ghcr.io/gabors0/searxng-frontend:latest}"
SEARXNG_IMAGE="${SEARXNG_IMAGE:-docker.io/searxng/searxng:latest}"

INSTALL_DIR="${INSTALL_DIR:-./searxng-frontend}"
MODE="${MODE:-fresh}"                 # fresh | attach
SEARXNG_URL="${SEARXNG_URL:-http://searxng:8080}"
DOCKER_NETWORK="${DOCKER_NETWORK:-}"
BIND_ADDR="${BIND_ADDR:-127.0.0.1:8080}"
ROOTLESS="${ROOTLESS:-false}"         # true | false
SITE_NAME="${SITE_NAME:-Search}"
PUBLIC_URL="${PUBLIC_URL:-}"

AI_MODE="${AI_MODE:-none}"            # none | openrouter | custom
OPENROUTER_API_KEY="${OPENROUTER_API_KEY:-}"
AI_API_URL="${AI_API_URL:-}"
AI_API_KEY="${AI_API_KEY:-}"
AI_MODEL="${AI_MODEL:-nvidia/nemotron-3.5-super-vl}"
AI_PROVIDER_NAME="${AI_PROVIDER_NAME:-}"
AI_ZDR="${AI_ZDR:-true}"

CURRENCY_CONVERTER="${CURRENCY_CONVERTER:-true}"
SHOPPING_REGIONS="${SHOPPING_REGIONS:-}"
ENABLE_EBAY="${ENABLE_EBAY:-false}"

NON_INTERACTIVE=false
NO_START=false
NO_COLOR_FLAG=false
FORCE_OVERWRITE=false

COMPOSE_CMD=()
COMPOSE_LABEL=""
HAS_TTY=false
CURSOR_HIDDEN=false
ORIG_STTY=""
SPINNER_PID=""
TMP_FILES=()

# -----------------------------------------------------------------------------
# Argument parsing
# -----------------------------------------------------------------------------

usage() {
  cat <<'EOF'
searxng-frontend installer

Usage:
  install.sh [options]

Options:
  -d, --dir DIR            Install directory (default: ./searxng-frontend)
      --mode MODE          Deployment mode: fresh | attach (default: fresh)
      --searxng-url URL    Upstream SearXNG URL for attach mode (default: http://searxng:8080)
      --network NAME       External Docker network for attach mode
      --bind HOST:PORT     Host bind address (default: 127.0.0.1:8080)
      --rootless           Configure non-root container (PORT=8080, zero caps)
      --site-name NAME     Site title and OpenSearch name (default: Search)
      --public-url URL     Public origin for /opensearch.xml (optional)
      --no-start           Generate files only; skip docker compose up -d
  -f, --force              Overwrite existing files without prompting
  -y, --yes                Non-interactive mode (use defaults, flags, and env vars)
      --no-color           Disable ANSI colors
  -h, --help               Show this help

Environment overrides:
  SEARXNG_FRONTEND_IMAGE   Frontend image (default: ghcr.io/gabors0/searxng-frontend:latest)
  AI_MODE                  none | openrouter | custom
  OPENROUTER_API_KEY       OpenRouter API key
  AI_API_URL               OpenAI-compatible endpoint URL
  AI_API_KEY               API key for custom endpoint
  AI_MODEL                 Model ID
  AI_PROVIDER_NAME         Provider display label
  AI_ZDR                   true | false (OpenRouter zero-data-retention)
  CURRENCY_CONVERTER       true | false
  SHOPPING_REGIONS         Comma-separated: eu, hu
  ENABLE_EBAY              true | false (fresh mode searxng-settings.yml)
EOF
}

while [ $# -gt 0 ]; do
  case "$1" in
    -d|--dir)
      [ $# -ge 2 ] || { echo "Missing value for $1" >&2; exit 2; }
      INSTALL_DIR="$2"; shift 2 ;;
    --mode)
      [ $# -ge 2 ] || { echo "Missing value for $1" >&2; exit 2; }
      MODE="$2"; shift 2 ;;
    --searxng-url)
      [ $# -ge 2 ] || { echo "Missing value for $1" >&2; exit 2; }
      SEARXNG_URL="$2"; shift 2 ;;
    --network)
      [ $# -ge 2 ] || { echo "Missing value for $1" >&2; exit 2; }
      DOCKER_NETWORK="$2"; shift 2 ;;
    --bind)
      [ $# -ge 2 ] || { echo "Missing value for $1" >&2; exit 2; }
      BIND_ADDR="$2"; shift 2 ;;
    --rootless)
      ROOTLESS="true"; shift ;;
    --site-name)
      [ $# -ge 2 ] || { echo "Missing value for $1" >&2; exit 2; }
      SITE_NAME="$2"; shift 2 ;;
    --public-url)
      [ $# -ge 2 ] || { echo "Missing value for $1" >&2; exit 2; }
      PUBLIC_URL="$2"; shift 2 ;;
    --no-start)
      NO_START=true; shift ;;
    -f|--force)
      FORCE_OVERWRITE=true; shift ;;
    -y|--yes|--non-interactive)
      NON_INTERACTIVE=true; shift ;;
    --no-color)
      NO_COLOR_FLAG=true; shift ;;
    -h|--help)
      usage; exit 0 ;;
    *)
      echo "Unknown option: $1" >&2
      echo "Run with --help for usage." >&2
      exit 2 ;;
  esac
done

# Auto-infer AI_MODE when API env vars are supplied without AI_MODE
if [ "$AI_MODE" = "none" ]; then
  if [ -n "$AI_API_URL" ]; then
    AI_MODE="custom"
  elif [ -n "$OPENROUTER_API_KEY" ]; then
    AI_MODE="openrouter"
  fi
fi

case "$MODE" in
  fresh|attach) ;;
  *) echo "Invalid --mode '$MODE' (expected 'fresh' or 'attach')" >&2; exit 2 ;;
esac

case "$AI_MODE" in
  none|openrouter|custom) ;;
  *) echo "Invalid AI_MODE '$AI_MODE' (expected 'none', 'openrouter', or 'custom')" >&2; exit 2 ;;
esac

# -----------------------------------------------------------------------------
# Terminal & color setup (matches searxng-frontend dark theme palette)
# -----------------------------------------------------------------------------

if [ "$NON_INTERACTIVE" = "false" ] && [ -t 1 ] && [ -r /dev/tty ] && [ -w /dev/tty ]; then
  if ( : </dev/tty ) 2>/dev/null; then
    HAS_TTY=true
  fi
fi

USE_COLOR=false
if [ "$NO_COLOR_FLAG" = "false" ] && [ -z "${NO_COLOR:-}" ] && [ -t 1 ] && [ "${TERM:-dumb}" != "dumb" ]; then
  USE_COLOR=true
fi

if [ "$USE_COLOR" = "true" ]; then
  if [ "${COLORTERM:-}" = "truecolor" ] || [ "${COLORTERM:-}" = "24bit" ]; then
    C_RESET=$'\033[0m'
    C_BOLD=$'\033[1m'
    C_DIM=$'\033[2m'
    C_TEXT=$'\033[38;2;232;232;230m'
    C_MUTED=$'\033[38;2;142;146;153m'
    C_RAIL=$'\033[38;2;76;79;85m'
    C_ACCENT=$'\033[38;2;126;162;242m'
    C_ACCENT_BOLD=$'\033[1;38;2;147;179;247m'
    C_SUCCESS=$'\033[38;2;121;196;154m'
    C_WARN=$'\033[38;2;229;192;123m'
    C_DANGER=$'\033[38;2;239;138;128m'
    C_BADGE=$'\033[48;2;35;50;82m\033[1;38;2;147;179;247m'
  else
    C_RESET=$'\033[0m'
    C_BOLD=$'\033[1m'
    C_DIM=$'\033[2m'
    C_TEXT=$'\033[37m'
    C_MUTED=$'\033[90m'
    C_RAIL=$'\033[90m'
    C_ACCENT=$'\033[34m'
    C_ACCENT_BOLD=$'\033[1;34m'
    C_SUCCESS=$'\033[32m'
    C_WARN=$'\033[33m'
    C_DANGER=$'\033[31m'
    C_BADGE=$'\033[44;1;37m'
  fi
else
  C_RESET=""
  C_BOLD=""
  C_DIM=""
  C_TEXT=""
  C_MUTED=""
  C_RAIL=""
  C_ACCENT=""
  C_ACCENT_BOLD=""
  C_SUCCESS=""
  C_WARN=""
  C_DANGER=""
  C_BADGE=""
fi

RAIL="${C_RAIL}│${C_RESET}"

# -----------------------------------------------------------------------------
# Cleanup & signal traps
# -----------------------------------------------------------------------------

hide_cursor() {
  if [ "$HAS_TTY" = "true" ] && [ "$CURSOR_HIDDEN" = "false" ]; then
    printf '\033[?25l'
    CURSOR_HIDDEN=true
  fi
}

show_cursor() {
  if [ "$CURSOR_HIDDEN" = "true" ]; then
    printf '\033[?25h'
    CURSOR_HIDDEN=false
  fi
}

cleanup() {
  if [ -n "$SPINNER_PID" ]; then
    kill "$SPINNER_PID" 2>/dev/null || true
    wait "$SPINNER_PID" 2>/dev/null || true
    SPINNER_PID=""
  fi
  show_cursor
  if [ -n "$ORIG_STTY" ] && [ -r /dev/tty ]; then
    stty "$ORIG_STTY" </dev/tty 2>/dev/null || true
  fi
  if [ "${#TMP_FILES[@]}" -gt 0 ]; then
    rm -f "${TMP_FILES[@]}" 2>/dev/null || true
  fi
}

on_interrupt() {
  cleanup
  printf '\n%s  %sInstallation cancelled.%s\n\n' "${C_DANGER}└${C_RESET}" "$C_MUTED" "$C_RESET"
  exit 130
}

trap cleanup EXIT
trap on_interrupt INT TERM

if [ "$HAS_TTY" = "true" ]; then
  ORIG_STTY="$(stty -g </dev/tty 2>/dev/null || true)"
fi

# -----------------------------------------------------------------------------
# Small helpers
# -----------------------------------------------------------------------------

mktemp_tracked() {
  local f
  f="$(mktemp)"
  TMP_FILES+=("$f")
  printf '%s' "$f"
}

to_lower() {
  printf '%s' "$1" | tr '[:upper:]' '[:lower:]'
}

trim() {
  local s="$1"
  s="${s#"${s%%[![:space:]]*}"}"
  s="${s%"${s##*[![:space:]]}"}"
  printf '%s' "$s"
}

expand_tilde() {
  local p="$1"
  if [ "$p" = "~" ]; then
    printf '%s' "$HOME"
  elif [[ "$p" == "~/"* ]]; then
    printf '%s/%s' "$HOME" "${p#\~/}"
  else
    printf '%s' "$p"
  fi
}

mask_secret() {
  local s="$1"
  local len="${#s}"
  if [ "$len" -eq 0 ]; then
    printf '(none)'
  elif [ "$len" -le 8 ]; then
    printf '••••••••'
  else
    printf '%s••••%s' "${s:0:4}" "${s:$((len - 4)):4}"
  fi
}

# Safely quote a value for Docker Compose .env files.
env_quote() {
  local v="$1"
  if [ -z "$v" ]; then
    printf ''
    return
  fi
  if [[ "$v" =~ ^[A-Za-z0-9._:/@-]+$ ]]; then
    printf '%s' "$v"
    return
  fi
  if [[ "$v" != *"'"* ]]; then
    printf "'%s'" "$v"
    return
  fi
  local esc="$v"
  esc="${esc//\\/\\\\}"
  esc="${esc//\"/\\\"}"
  esc="${esc//\$/\\\$}"
  printf '"%s"' "$esc"
}

generate_secret() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex 32
    return
  fi
  if [ -r /dev/urandom ] && command -v od >/dev/null 2>&1; then
    od -An -tx1 -N32 /dev/urandom | tr -d ' \n'
    printf '\n'
    return
  fi
  if command -v python3 >/dev/null 2>&1; then
    python3 -c 'import secrets; print(secrets.token_hex(32))'
    return
  fi
  printf 'change-me-%s-%s\n' "$(date +%s)" "$$"
}

# Normalize and validate host:port bind string. Sets BIND_NORM, BIND_HOST, BIND_PORT.
parse_bind() {
  local raw
  raw="$(trim "$1")"
  BIND_NORM=""
  BIND_HOST=""
  BIND_PORT=""

  if [[ "$raw" =~ ^[0-9]+$ ]]; then
    BIND_HOST="127.0.0.1"
    BIND_PORT="$raw"
  elif [[ "$raw" =~ ^\[([0-9a-fA-F:]+)\]:([0-9]+)$ ]]; then
    BIND_HOST="[${BASH_REMATCH[1]}]"
    BIND_PORT="${BASH_REMATCH[2]}"
  elif [[ "$raw" =~ ^([^:]+):([0-9]+)$ ]]; then
    BIND_HOST="${BASH_REMATCH[1]}"
    BIND_PORT="${BASH_REMATCH[2]}"
  else
    return 1
  fi

  if [ "$BIND_PORT" -lt 1 ] || [ "$BIND_PORT" -gt 65535 ]; then
    return 1
  fi

  BIND_NORM="${BIND_HOST}:${BIND_PORT}"
  return 0
}

bind_to_local_url() {
  parse_bind "$1" || { printf 'http://127.0.0.1:8080'; return; }
  local h="$BIND_HOST"
  if [ "$h" = "0.0.0.0" ] || [ "$h" = "[::]" ]; then
    h="127.0.0.1"
  fi
  printf 'http://%s:%s' "$h" "$BIND_PORT"
}

validate_http_url() {
  local u="$1"
  [[ "$u" =~ ^https?://[^[:space:]]+$ ]]
}

# Infer a friendly provider name from an AI API URL.
infer_provider_name() {
  local lower
  lower="$(to_lower "$1")"
  case "$lower" in
    *openrouter.ai*)     printf 'OpenRouter' ;;
    *11434*|*ollama*)    printf 'Ollama' ;;
    *api.openai.com*)    printf 'OpenAI' ;;
    *vllm*)              printf 'vLLM' ;;
    *litellm*)           printf 'LiteLLM' ;;
    *llama*|*8080*)      printf 'llama.cpp' ;;
    *groq.com*)          printf 'Groq' ;;
    *together.xyz*)      printf 'Together' ;;
    *mistral.ai*)        printf 'Mistral' ;;
    *)                   printf 'Local AI' ;;
  esac
}

# -----------------------------------------------------------------------------
# TUI primitives (Clack / Charm-inspired rail design, Bash 3.2+ compatible)
# -----------------------------------------------------------------------------

# Read a single logical keypress from /dev/tty.
# Sets KEY_EVENT to: UP, DOWN, LEFT, RIGHT, ENTER, SPACE, BACKSPACE, ESC, TAB, or CHAR
# and KEY_CHAR to the raw character when KEY_EVENT=CHAR.
read_key() {
  KEY_EVENT=""
  KEY_CHAR=""
  local k="" k1="" k2=""
  IFS= read -rsn1 k </dev/tty || { KEY_EVENT="EOF"; return; }

  if [ -z "$k" ]; then
    KEY_EVENT="ENTER"
    return
  fi

  case "$k" in
    ' ')
      KEY_EVENT="SPACE"
      return ;;
    $'\t')
      KEY_EVENT="TAB"
      return ;;
    $'\x7f'|$'\x08')
      KEY_EVENT="BACKSPACE"
      return ;;
    $'\x15')
      KEY_EVENT="CTRL_U"
      return ;;
    $'\x1b')
      if [ "${BASH_VERSINFO[0]:-3}" -ge 4 ]; then
        IFS= read -rsn1 -t 0.05 k1 </dev/tty 2>/dev/null || true
      else
        IFS= read -rsn1 -t 1 k1 </dev/tty 2>/dev/null || true
      fi
      if [ "$k1" = "[" ] || [ "$k1" = "O" ]; then
        if [ "${BASH_VERSINFO[0]:-3}" -ge 4 ]; then
          IFS= read -rsn1 -t 0.05 k2 </dev/tty 2>/dev/null || true
        else
          IFS= read -rsn1 -t 1 k2 </dev/tty 2>/dev/null || true
        fi
        case "$k2" in
          A) KEY_EVENT="UP"; return ;;
          B) KEY_EVENT="DOWN"; return ;;
          C) KEY_EVENT="RIGHT"; return ;;
          D) KEY_EVENT="LEFT"; return ;;
        esac
      fi
      KEY_EVENT="ESC"
      return ;;
  esac

  KEY_EVENT="CHAR"
  KEY_CHAR="$k"
}

move_up_clear() {
  local lines="$1"
  if [ "$lines" -gt 0 ]; then
    printf '\033[%dA\r\033[J' "$lines"
  fi
}

print_banner() {
  printf '\n'
  printf '  %s╭────────────────────────────────────────────────────────╮%s\n' "$C_RAIL" "$C_RESET"
  printf '  %s│%s  %s SXNG %s  %ssearxng-frontend%s                              %s│%s\n' \
    "$C_RAIL" "$C_RESET" "$C_BADGE" "$C_RESET" "$C_BOLD$C_TEXT" "$C_RESET" "$C_RAIL" "$C_RESET"
  printf '  %s│%s          %sClean, fast search frontend for SearXNG%s       %s│%s\n' \
    "$C_RAIL" "$C_RESET" "$C_MUTED" "$C_RESET" "$C_RAIL" "$C_RESET"
  printf '  %s╰────────────────────────────────────────────────────────╯%s\n' "$C_RAIL" "$C_RESET"
  printf '\n'
}

rail_start() {
  printf '%s  %s%s%s\n' "${C_ACCENT}┌${C_RESET}" "$C_BOLD$C_TEXT" "$1" "$C_RESET"
  printf '%s\n' "$RAIL"
}

rail_note() {
  local kind="$1"
  local msg="$2"
  case "$kind" in
    ok)   printf '%s  %s✓%s %s%s%s\n' "$RAIL" "$C_SUCCESS" "$C_RESET" "$C_TEXT" "$msg" "$C_RESET" ;;
    warn) printf '%s  %s▲%s %s%s%s\n' "$RAIL" "$C_WARN" "$C_RESET" "$C_WARN" "$msg" "$C_RESET" ;;
    err)  printf '%s  %s✕%s %s%s%s\n' "$RAIL" "$C_DANGER" "$C_RESET" "$C_DANGER" "$msg" "$C_RESET" ;;
    info) printf '%s  %s•%s %s%s%s\n' "$RAIL" "$C_MUTED" "$C_RESET" "$C_MUTED" "$msg" "$C_RESET" ;;
  esac
}

rail_callout() {
  local color="$1"
  local title="$2"
  shift 2
  printf '%s  %s╭─ %s%s\n' "$RAIL" "$color" "$title" "$C_RESET"
  local line
  for line in "$@"; do
    printf '%s  %s│%s %s%s%s\n' "$RAIL" "$color" "$C_RESET" "$C_TEXT" "$line" "$C_RESET"
  done
  printf '%s  %s╰────────────────────────────────────────────────────%s\n' "$RAIL" "$color" "$C_RESET"
  printf '%s\n' "$RAIL"
}

rail_settled() {
  local label="$1"
  local value="$2"
  printf '%s  %s%s%s\n' "${C_SUCCESS}◇${C_RESET}" "$C_BOLD$C_TEXT" "$label" "$C_RESET"
  printf '%s  %s%s%s\n' "$RAIL" "$C_MUTED" "$value" "$C_RESET"
  printf '%s\n' "$RAIL"
}

# Interactive single-choice menu.
# Usage: tui_select RESULT_VAR "Title" "Settled Label" default_idx "opt1|desc1" "opt2|desc2" ...
tui_select() {
  local __res_var="$1"
  local title="$2"
  local settled="$3"
  local selected="$4"
  shift 4

  local labels=()
  local descs=()
  local item
  for item in "$@"; do
    labels+=("${item%%|*}")
    if [[ "$item" == *"|"* ]]; then
      descs+=("${item#*|}")
    else
      descs+=("")
    fi
  done

  local count="${#labels[@]}"

  if [ "$HAS_TTY" = "false" ]; then
    printf -v "$__res_var" '%s' "$selected"
    rail_settled "$settled" "${labels[$selected]}"
    return 0
  fi

  hide_cursor
  local drawn_lines=0

  while true; do
    if [ "$drawn_lines" -gt 0 ]; then
      move_up_clear "$drawn_lines"
    fi

    printf '%s  %s%s%s\n' "${C_ACCENT}◆${C_RESET}" "$C_BOLD$C_TEXT" "$title" "$C_RESET"
    local i=0
    while [ "$i" -lt "$count" ]; do
      if [ "$i" -eq "$selected" ]; then
        if [ -n "${descs[$i]}" ]; then
          printf '%s  %s●%s %s%s%s  %s— %s%s\n' \
            "$RAIL" "$C_ACCENT_BOLD" "$C_RESET" "$C_BOLD$C_TEXT" "${labels[$i]}" "$C_RESET" "$C_MUTED" "${descs[$i]}" "$C_RESET"
        else
          printf '%s  %s●%s %s%s%s\n' \
            "$RAIL" "$C_ACCENT_BOLD" "$C_RESET" "$C_BOLD$C_TEXT" "${labels[$i]}" "$C_RESET"
        fi
      else
        if [ -n "${descs[$i]}" ]; then
          printf '%s  %s○ %s  — %s%s\n' "$RAIL" "$C_MUTED" "${labels[$i]}" "${descs[$i]}" "$C_RESET"
        else
          printf '%s  %s○ %s%s\n' "$RAIL" "$C_MUTED" "${labels[$i]}" "$C_RESET"
        fi
      fi
      i=$((i + 1))
    done
    printf '%s  %s↑/↓ move · enter select · ctrl+c cancel%s\n' "$RAIL" "$C_DIM$C_MUTED" "$C_RESET"
    drawn_lines=$((count + 2))

    read_key
    case "$KEY_EVENT" in
      UP)
        selected=$(( (selected - 1 + count) % count )) ;;
      DOWN)
        selected=$(( (selected + 1) % count )) ;;
      ENTER)
        break ;;
      CHAR)
        case "$KEY_CHAR" in
          k|K) selected=$(( (selected - 1 + count) % count )) ;;
          j|J) selected=$(( (selected + 1) % count )) ;;
          [1-9])
            if [ "$KEY_CHAR" -le "$count" ]; then
              selected=$((KEY_CHAR - 1))
            fi ;;
        esac ;;
      EOF)
        break ;;
    esac
  done

  move_up_clear "$drawn_lines"
  show_cursor
  rail_settled "$settled" "${labels[$selected]}"
  printf -v "$__res_var" '%s' "$selected"
}

# Interactive multi-select menu.
# Usage: tui_multiselect RESULT_VAR "Title" "Settled Label" "0|1|Label|Desc" ...
# Sets RESULT_VAR to space-separated 0/1 flags matching the input items.
tui_multiselect() {
  local __res_var="$1"
  local title="$2"
  local settled="$3"
  shift 3

  local states=()
  local labels=()
  local descs=()
  local item rest
  for item in "$@"; do
    states+=("${item%%|*}")
    rest="${item#*|}"
    labels+=("${rest%%|*}")
    if [[ "$rest" == *"|"* ]]; then
      descs+=("${rest#*|}")
    else
      descs+=("")
    fi
  done

  local count="${#labels[@]}"
  local cursor=0

  if [ "$HAS_TTY" = "false" ]; then
    local out="" summary="" i=0
    while [ "$i" -lt "$count" ]; do
      out="${out:+${out} }${states[$i]}"
      if [ "${states[$i]}" = "1" ]; then
        summary="${summary:+${summary}, }${labels[$i]}"
      fi
      i=$((i + 1))
    done
    [ -n "$summary" ] || summary="None"
    rail_settled "$settled" "$summary"
    printf -v "$__res_var" '%s' "$out"
    return 0
  fi

  hide_cursor
  local drawn_lines=0

  while true; do
    if [ "$drawn_lines" -gt 0 ]; then
      move_up_clear "$drawn_lines"
    fi

    printf '%s  %s%s%s\n' "${C_ACCENT}◆${C_RESET}" "$C_BOLD$C_TEXT" "$title" "$C_RESET"
    local i=0
    while [ "$i" -lt "$count" ]; do
      local ptr="  " box="◻" box_col="$C_MUTED" lbl_col="$C_MUTED"
      if [ "${states[$i]}" = "1" ]; then
        box="◼"
        box_col="$C_SUCCESS"
        lbl_col="$C_TEXT"
      fi
      if [ "$i" -eq "$cursor" ]; then
        ptr="${C_ACCENT_BOLD}▸ ${C_RESET}"
        lbl_col="$C_BOLD$C_TEXT"
        if [ "${states[$i]}" = "0" ]; then
          box_col="$C_ACCENT"
        fi
      fi
      if [ -n "${descs[$i]}" ]; then
        printf '%s  %s%s%s%s %s%s%s  %s— %s%s\n' \
          "$RAIL" "$ptr" "$box_col" "$box" "$C_RESET" "$lbl_col" "${labels[$i]}" "$C_RESET" "$C_MUTED" "${descs[$i]}" "$C_RESET"
      else
        printf '%s  %s%s%s%s %s%s%s\n' \
          "$RAIL" "$ptr" "$box_col" "$box" "$C_RESET" "$lbl_col" "${labels[$i]}" "$C_RESET"
      fi
      i=$((i + 1))
    done
    printf '%s  %s↑/↓ move · space toggle · enter confirm%s\n' "$RAIL" "$C_DIM$C_MUTED" "$C_RESET"
    drawn_lines=$((count + 2))

    read_key
    case "$KEY_EVENT" in
      UP)    cursor=$(( (cursor - 1 + count) % count )) ;;
      DOWN)  cursor=$(( (cursor + 1) % count )) ;;
      SPACE)
        if [ "${states[$cursor]}" = "1" ]; then
          states[$cursor]="0"
        else
          states[$cursor]="1"
        fi ;;
      ENTER|EOF)
        break ;;
      CHAR)
        case "$KEY_CHAR" in
          k|K) cursor=$(( (cursor - 1 + count) % count )) ;;
          j|J) cursor=$(( (cursor + 1) % count )) ;;
        esac ;;
    esac
  done

  move_up_clear "$drawn_lines"
  show_cursor

  local out="" summary="" i=0
  while [ "$i" -lt "$count" ]; do
    out="${out:+${out} }${states[$i]}"
    if [ "${states[$i]}" = "1" ]; then
      summary="${summary:+${summary}, }${labels[$i]}"
    fi
    i=$((i + 1))
  done
  [ -n "$summary" ] || summary="None"
  rail_settled "$settled" "$summary"
  printf -v "$__res_var" '%s' "$out"
}

# Interactive Yes/No toggle.
# Usage: tui_confirm RESULT_VAR "Title" "Settled Label" default("true"|"false")
tui_confirm() {
  local __res_var="$1"
  local title="$2"
  local settled="$3"
  local val="$4"

  if [ "$HAS_TTY" = "false" ]; then
    printf -v "$__res_var" '%s' "$val"
    if [ "$val" = "true" ]; then
      rail_settled "$settled" "Yes"
    else
      rail_settled "$settled" "No"
    fi
    return 0
  fi

  hide_cursor
  local drawn_lines=0

  while true; do
    if [ "$drawn_lines" -gt 0 ]; then
      move_up_clear "$drawn_lines"
    fi

    printf '%s  %s%s%s\n' "${C_ACCENT}◆${C_RESET}" "$C_BOLD$C_TEXT" "$title" "$C_RESET"
    if [ "$val" = "true" ]; then
      printf '%s  %s●%s %sYes%s   %s○ No%s\n' \
        "$RAIL" "$C_ACCENT_BOLD" "$C_RESET" "$C_BOLD$C_TEXT" "$C_RESET" "$C_MUTED" "$C_RESET"
    else
      printf '%s  %s○ Yes%s   %s●%s %sNo%s\n' \
        "$RAIL" "$C_MUTED" "$C_RESET" "$C_ACCENT_BOLD" "$C_RESET" "$C_BOLD$C_TEXT" "$C_RESET"
    fi
    printf '%s  %s←/→ toggle · y/n · enter confirm%s\n' "$RAIL" "$C_DIM$C_MUTED" "$C_RESET"
    drawn_lines=3

    read_key
    case "$KEY_EVENT" in
      LEFT|RIGHT|TAB|SPACE)
        if [ "$val" = "true" ]; then val="false"; else val="true"; fi ;;
      ENTER|EOF)
        break ;;
      CHAR)
        case "$KEY_CHAR" in
          y|Y) val="true"; break ;;
          n|N) val="false"; break ;;
          h|H|l|L) if [ "$val" = "true" ]; then val="false"; else val="true"; fi ;;
        esac ;;
    esac
  done

  move_up_clear "$drawn_lines"
  show_cursor
  if [ "$val" = "true" ]; then
    rail_settled "$settled" "Yes"
  else
    rail_settled "$settled" "No"
  fi
  printf -v "$__res_var" '%s' "$val"
}

# Interactive text prompt with optional validation.
# Usage: tui_input RESULT_VAR "Title" "Settled Label" "default" "hint" "validator_fn" "empty_display"
tui_input() {
  local __res_var="$1"
  local title="$2"
  local settled="$3"
  local default="$4"
  local hint="${5:-}"
  local validator="${6:-}"
  local empty_display="${7:-}"

  if [ "$HAS_TTY" = "false" ]; then
    if [ -n "$validator" ]; then
      local v_err=""
      if ! v_err="$("$validator" "$default")"; then
        rail_note err "${settled}: ${v_err}"
        exit 2
      fi
    fi
    printf -v "$__res_var" '%s' "$default"
    local disp="$default"
    [ -n "$disp" ] || disp="${empty_display:-(empty)}"
    rail_settled "$settled" "$disp"
    return 0
  fi

  local err_msg=""
  local val=""
  local drawn_lines=0

  while true; do
    if [ "$drawn_lines" -gt 0 ]; then
      move_up_clear "$drawn_lines"
    fi

    drawn_lines=0
    printf '%s  %s%s%s\n' "${C_ACCENT}◆${C_RESET}" "$C_BOLD$C_TEXT" "$title" "$C_RESET"
    drawn_lines=$((drawn_lines + 1))

    if [ -n "$hint" ]; then
      printf '%s  %s%s%s\n' "$RAIL" "$C_MUTED" "$hint" "$C_RESET"
      drawn_lines=$((drawn_lines + 1))
    fi

    if [ -n "$err_msg" ]; then
      printf '%s  %s▲ %s%s\n' "$RAIL" "$C_DANGER" "$err_msg" "$C_RESET"
      drawn_lines=$((drawn_lines + 1))
    fi

    if [ -n "$default" ]; then
      printf '%s  %s›%s %s[%s]%s ' "$RAIL" "$C_ACCENT_BOLD" "$C_RESET" "$C_MUTED" "$default" "$C_RESET"
    else
      printf '%s  %s›%s ' "$RAIL" "$C_ACCENT_BOLD" "$C_RESET"
    fi

    IFS= read -r val </dev/tty || val=""
    drawn_lines=$((drawn_lines + 1))
    val="$(trim "$val")"
    if [ -z "$val" ]; then
      val="$default"
    fi

    if [ -n "$validator" ]; then
      if err_msg="$("$validator" "$val")"; then
        break
      fi
    else
      break
    fi
  done

  move_up_clear "$drawn_lines"
  local disp="$val"
  [ -n "$disp" ] || disp="${empty_display:-(empty)}"
  rail_settled "$settled" "$disp"
  printf -v "$__res_var" '%s' "$val"
}

# Masked secret input (prints bullet per character, supports backspace & Ctrl+U).
# Usage: tui_secret RESULT_VAR "Title" "Settled Label" "default" "hint" "required(true|false)"
tui_secret() {
  local __res_var="$1"
  local title="$2"
  local settled="$3"
  local default="$4"
  local hint="${5:-}"
  local required="${6:-false}"

  if [ "$HAS_TTY" = "false" ]; then
    if [ "$required" = "true" ] && [ -z "$default" ]; then
      rail_note err "${settled}: an API key is required for this option."
      exit 2
    fi
    printf -v "$__res_var" '%s' "$default"
    rail_settled "$settled" "$(mask_secret "$default")"
    return 0
  fi

  local err_msg=""
  local val=""
  local drawn_lines=0

  while true; do
    if [ "$drawn_lines" -gt 0 ]; then
      move_up_clear "$drawn_lines"
    fi

    drawn_lines=0
    printf '%s  %s%s%s\n' "${C_ACCENT}◆${C_RESET}" "$C_BOLD$C_TEXT" "$title" "$C_RESET"
    drawn_lines=$((drawn_lines + 1))

    if [ -n "$hint" ]; then
      printf '%s  %s%s%s\n' "$RAIL" "$C_MUTED" "$hint" "$C_RESET"
      drawn_lines=$((drawn_lines + 1))
    fi

    if [ -n "$err_msg" ]; then
      printf '%s  %s▲ %s%s\n' "$RAIL" "$C_DANGER" "$err_msg" "$C_RESET"
      drawn_lines=$((drawn_lines + 1))
    fi

    if [ -n "$default" ]; then
      printf '%s  %s›%s %s[keep existing: %s]%s ' "$RAIL" "$C_ACCENT_BOLD" "$C_RESET" "$C_MUTED" "$(mask_secret "$default")" "$C_RESET"
    else
      printf '%s  %s›%s ' "$RAIL" "$C_ACCENT_BOLD" "$C_RESET"
    fi

    val=""
    stty -echo </dev/tty 2>/dev/null || true
    while true; do
      local ch=""
      IFS= read -rsn1 ch </dev/tty || break
      if [ -z "$ch" ]; then
        break
      fi
      case "$ch" in
        $'\x7f'|$'\x08')
          if [ "${#val}" -gt 0 ]; then
            val="${val%?}"
            printf '\b \b'
          fi ;;
        $'\x15')
          while [ "${#val}" -gt 0 ]; do
            val="${val%?}"
            printf '\b \b'
          done ;;
        $'\x1b')
          # Ignore stray escape sequences (arrow keys) inside password input
          if [ "${BASH_VERSINFO[0]:-3}" -ge 4 ]; then
            IFS= read -rsn2 -t 0.05 _ </dev/tty 2>/dev/null || true
          fi ;;
        *)
          val="${val}${ch}"
          printf '%s•%s' "$C_ACCENT" "$C_RESET" ;;
      esac
    done
    stty echo </dev/tty 2>/dev/null || true
    printf '\n'
    drawn_lines=$((drawn_lines + 1))

    val="$(trim "$val")"
    if [ -z "$val" ] && [ -n "$default" ]; then
      val="$default"
    fi

    if [ "$required" = "true" ] && [ -z "$val" ]; then
      err_msg="An API key is required for this option."
      continue
    fi
    break
  done

  move_up_clear "$drawn_lines"
  rail_settled "$settled" "$(mask_secret "$val")"
  printf -v "$__res_var" '%s' "$val"
}

# Run a command with an animated Braille spinner; output is captured to $SPINNER_LOG.
# Usage: run_with_spinner "Label" command [args...]
SPINNER_LOG=""
run_with_spinner() {
  local label="$1"
  shift

  SPINNER_LOG="$(mktemp_tracked)"
  local start_ts
  start_ts="$(date +%s)"

  if [ "$HAS_TTY" = "false" ]; then
    printf '%s  %s… %s%s\n' "$RAIL" "$C_MUTED" "$label" "$C_RESET"
    local rc=0
    "$@" >"$SPINNER_LOG" 2>&1 || rc=$?
    local elapsed=$(( $(date +%s) - start_ts ))
    if [ "$rc" -eq 0 ]; then
      rail_note ok "${label} (${elapsed}s)"
    else
      rail_note err "${label} failed"
    fi
    return "$rc"
  fi

  hide_cursor
  "$@" >"$SPINNER_LOG" 2>&1 &
  local cmd_pid=$!
  SPINNER_PID="$cmd_pid"

  local frames=('⠋' '⠙' '⠹' '⠸' '⠼' '⠴' '⠦' '⠧' '⠇' '⠏')
  local idx=0
  while kill -0 "$cmd_pid" 2>/dev/null; do
    printf '\r\033[K%s  %s%s%s %s%s%s' \
      "$RAIL" "$C_ACCENT_BOLD" "${frames[$idx]}" "$C_RESET" "$C_TEXT" "$label" "$C_RESET"
    idx=$(( (idx + 1) % 10 ))
    sleep 0.08
  done

  local rc=0
  wait "$cmd_pid" || rc=$?
  SPINNER_PID=""
  local elapsed=$(( $(date +%s) - start_ts ))

  printf '\r\033[K'
  show_cursor

  if [ "$rc" -eq 0 ]; then
    rail_note ok "${label} ${C_MUTED}(${elapsed}s)${C_RESET}"
  else
    rail_note err "${label} failed"
  fi
  return "$rc"
}

# -----------------------------------------------------------------------------
# Validators
# -----------------------------------------------------------------------------

validate_nonempty() {
  if [ -z "$1" ]; then
    printf 'Value cannot be empty.'
    return 1
  fi
  return 0
}

validate_bind_input() {
  if ! parse_bind "$1"; then
    printf 'Use host:port (e.g. 127.0.0.1:8080) or a port number (1-65535).'
    return 1
  fi
  return 0
}

validate_required_url() {
  if ! validate_http_url "$1"; then
    printf 'Enter a full URL starting with http:// or https://'
    return 1
  fi
  return 0
}

validate_optional_url() {
  if [ -z "$1" ]; then
    return 0
  fi
  if ! validate_http_url "$1"; then
    printf 'Enter a full URL starting with http:// or https:// (or leave blank).'
    return 1
  fi
  return 0
}

# -----------------------------------------------------------------------------
# Preflight & probes
# -----------------------------------------------------------------------------

detect_compose() {
  if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
    COMPOSE_CMD=(docker compose)
    COMPOSE_LABEL="docker compose"
  elif command -v docker-compose >/dev/null 2>&1; then
    COMPOSE_CMD=(docker-compose)
    COMPOSE_LABEL="docker-compose"
  elif command -v podman >/dev/null 2>&1 && podman compose version >/dev/null 2>&1; then
    COMPOSE_CMD=(podman compose)
    COMPOSE_LABEL="podman compose"
  else
    COMPOSE_CMD=()
    COMPOSE_LABEL=""
  fi
}

# Extract host part of an http(s):// URL (without port or path).
url_host() {
  local rest="${1#http://}"
  rest="${rest#https://}"
  rest="${rest%%/*}"
  rest="${rest%%:*}"
  printf '%s' "$rest"
}

probe_searxng() {
  local base="${1%/}"
  local host
  host="$(url_host "$base")"

  if ! command -v curl >/dev/null 2>&1; then
    return 0
  fi

  # Skip probing Docker-internal hostnames (bare service names or host.docker.internal)
  if [ "$host" = "host.docker.internal" ] || { [ "$host" != "localhost" ] && [[ "$host" != *.* ]] && [[ "$host" != \[* ]]; }; then
    rail_note info "Skipping live probe for Docker-internal host '${host}'"
    printf '%s\n' "$RAIL"
    return 0
  fi

  local probe_out probe_code_file
  probe_out="$(mktemp_tracked)"
  probe_code_file="$(mktemp_tracked)"
  local probe_url="${base}/search?q=test&format=json"

  local http_code="000"
  if [ "$HAS_TTY" = "true" ]; then
    hide_cursor
    (
      code="$(curl -sS --connect-timeout 4 --max-time 6 -o "$probe_out" -w '%{http_code}' "$probe_url" 2>/dev/null || true)"
      printf '%s' "${code:-000}"
    ) >"$probe_code_file" &
    local probe_pid=$!
    SPINNER_PID="$probe_pid"
    local frames=('⠋' '⠙' '⠹' '⠸' '⠼' '⠴' '⠦' '⠧' '⠇' '⠏')
    local idx=0
    while kill -0 "$probe_pid" 2>/dev/null; do
      printf '\r\033[K%s  %s%s%s Checking SearXNG JSON API at %s…' \
        "$RAIL" "$C_ACCENT_BOLD" "${frames[$idx]}" "$C_RESET" "$base"
      idx=$(( (idx + 1) % 10 ))
      sleep 0.08
    done
    wait "$probe_pid" || true
    SPINNER_PID=""
    printf '\r\033[K'
    show_cursor
    http_code="$(cat "$probe_code_file" 2>/dev/null || true)"
    [ -n "$http_code" ] || http_code="000"
  else
    http_code="$(curl -sS --connect-timeout 4 --max-time 6 -o "$probe_out" -w '%{http_code}' "$probe_url" 2>/dev/null || true)"
    [ -n "$http_code" ] || http_code="000"
  fi

  case "$http_code" in
    200)
      if grep -q '"results"' "$probe_out" 2>/dev/null || grep -q '"query"' "$probe_out" 2>/dev/null; then
        rail_note ok "SearXNG JSON API responded (HTTP 200)"
      else
        rail_note warn "HTTP 200 from ${base}, but response did not look like SearXNG JSON"
      fi ;;
    403)
      rail_note warn "HTTP 403 from SearXNG — enable 'json' under search.formats in settings.yml" ;;
    429)
      rail_note warn "HTTP 429 from SearXNG — rate limiter is active (see README troubleshooting)" ;;
    000)
      rail_note info "Could not reach ${base} from this host (fine if only reachable inside Docker)" ;;
    *)
      rail_note warn "SearXNG returned HTTP ${http_code} at ${probe_url}" ;;
  esac
  printf '%s\n' "$RAIL"
}

wait_for_stack() {
  local base_url="$1"
  local check_api="$2"
  local i=0
  while [ "$i" -lt 30 ]; do
    if curl -fsS --max-time 2 "${base_url}/healthz" >/dev/null 2>&1; then
      if [ "$check_api" = "false" ] || curl -fsS --max-time 3 "${base_url}/api/config" >/dev/null 2>&1; then
        return 0
      fi
    fi
    sleep 1
    i=$((i + 1))
  done
  return 1
}

# -----------------------------------------------------------------------------
# File generators
# -----------------------------------------------------------------------------

write_searxng_settings() {
  local target="$1"
  cat >"$target" <<'EOF'
# Minimal SearXNG settings.yml for use with searxng-frontend.
use_default_settings: true

# Optional: required by Wikipedia, Wikidata (infoboxes) and OpenStreetMap engines.
# general:
#   contact_url: mailto:you@example.com

server:
  # Keep false for private/authenticated instances. If exposing publicly without auth,
  # enable limiter and configure a Valkey/Redis instance per SearXNG docs.
  limiter: false

search:
  # Required: searxng-frontend reads SearXNG's JSON API.
  formats:
    - html
    - json
  # Optional: enables search-box autocomplete suggestions.
  autocomplete: duckduckgo
EOF

  if [ "$ENABLE_EBAY" = "true" ]; then
    cat >>"$target" <<'EOF'

# Shopping engines
engines:
  - name: ebay
    inactive: false
EOF
  else
    cat >>"$target" <<'EOF'

# Optional: enable shopping engines so the Shopping tab doesn't fall back to web search.
# engines:
#   - name: ebay
#     inactive: false
EOF
  fi
}

write_env_file() {
  local target="$1"
  local secret="$2"

  (
    umask 077
    {
      printf '# Generated by searxng-frontend install.sh\n'
      printf '# Re-run install.sh or edit this file and run: docker compose up -d\n\n'

      if [ "$MODE" = "fresh" ]; then
        printf '# SearXNG secret key\n'
        printf 'SEARXNG_SECRET=%s\n\n' "$(env_quote "$secret")"
      fi

      printf '# Upstream SearXNG URL\n'
      printf 'SEARXNG_URL=%s\n\n' "$(env_quote "$SEARXNG_URL")"

      printf '# Branding & OpenSearch\n'
      printf 'SITE_NAME=%s\n' "$(env_quote "$SITE_NAME")"
      if [ -n "$PUBLIC_URL" ]; then
        printf 'PUBLIC_URL=%s\n' "$(env_quote "$PUBLIC_URL")"
      else
        printf '# PUBLIC_URL=https://search.example.com\n'
      fi
      printf '\n'

      printf '# AI summaries\n'
      case "$AI_MODE" in
        openrouter)
          printf 'OPENROUTER_API_KEY=%s\n' "$(env_quote "$OPENROUTER_API_KEY")"
          printf 'AI_MODEL=%s\n' "$(env_quote "$AI_MODEL")"
          printf 'AI_ZDR=%s\n' "$(env_quote "$AI_ZDR")"
          ;;
        custom)
          printf 'AI_API_URL=%s\n' "$(env_quote "$AI_API_URL")"
          printf 'AI_MODEL=%s\n' "$(env_quote "$AI_MODEL")"
          if [ -n "$AI_PROVIDER_NAME" ]; then
            printf 'AI_PROVIDER_NAME=%s\n' "$(env_quote "$AI_PROVIDER_NAME")"
          fi
          if [ -n "$AI_API_KEY" ]; then
            printf 'AI_API_KEY=%s\n' "$(env_quote "$AI_API_KEY")"
          fi
          ;;
        *)
          printf '# Leave unset to keep AI summaries hidden.\n'
          printf '# OPENROUTER_API_KEY=sk-or-v1-...\n'
          ;;
      esac
      printf '\n'

      printf '# Optional features\n'
      printf 'CURRENCY_CONVERTER=%s\n' "$(env_quote "$CURRENCY_CONVERTER")"
      if [ -n "$SHOPPING_REGIONS" ]; then
        printf 'SHOPPING_REGIONS=%s\n' "$(env_quote "$SHOPPING_REGIONS")"
      else
        printf '# SHOPPING_REGIONS=eu\n'
      fi
    } >"$target"
  )
  chmod 600 "$target"
}

write_compose_file() {
  local target="$1"
  local container_port="80"
  local run_uid run_gid
  run_uid="$(id -u)"
  run_gid="$(id -g)"
  if [ "$run_uid" -eq 0 ]; then
    run_uid=1000
    run_gid=1000
  fi

  if [ "$ROOTLESS" = "true" ]; then
    container_port="8080"
  fi

  local needs_host_gateway=false
  if [[ "$SEARXNG_URL" == *"host.docker.internal"* ]] || [[ "$AI_API_URL" == *"host.docker.internal"* ]]; then
    needs_host_gateway=true
  fi

  {
    printf 'services:\n'

    if [ "$MODE" = "fresh" ]; then
      cat <<EOF
  searxng:
    image: ${SEARXNG_IMAGE}
    restart: unless-stopped
    environment:
      SEARXNG_SECRET: \${SEARXNG_SECRET}
    volumes:
      - ./searxng-settings.yml:/etc/searxng/settings.yml:ro,z
    cap_drop:
      - ALL
    cap_add:
      - CHOWN
      - SETGID
      - SETUID

EOF
    fi

    cat <<EOF
  frontend:
    image: ${IMAGE}
    restart: unless-stopped
EOF

    if [ "$MODE" = "fresh" ]; then
      cat <<'EOF'
    depends_on:
      - searxng
EOF
    fi

    cat <<EOF
    ports:
      - "${BIND_NORM}:${container_port}"
EOF

    if [ "$needs_host_gateway" = "true" ]; then
      cat <<'EOF'
    extra_hosts:
      - "host.docker.internal:host-gateway"
EOF
    fi

    cat <<'EOF'
    environment:
      SEARXNG_URL: ${SEARXNG_URL:-http://searxng:8080}
      SITE_NAME: ${SITE_NAME:-Search}
      PUBLIC_URL: ${PUBLIC_URL:-}
      OPENROUTER_API_KEY: ${OPENROUTER_API_KEY:-}
      AI_API_URL: ${AI_API_URL:-}
      AI_API_KEY: ${AI_API_KEY:-}
      AI_MODEL: ${AI_MODEL:-}
      AI_PROVIDER_NAME: ${AI_PROVIDER_NAME:-}
      AI_ZDR: ${AI_ZDR:-}
      AI_REASONING: ${AI_REASONING:-}
      SHOPPING_REGIONS: ${SHOPPING_REGIONS:-}
      CURRENCY_CONVERTER: ${CURRENCY_CONVERTER:-true}
EOF

    if [ "$ROOTLESS" = "true" ]; then
      cat <<EOF
      PORT: "8080"
    user: "${run_uid}:${run_gid}"
    read_only: true
    tmpfs:
      - "/data:uid=${run_uid},gid=${run_gid}"
      - "/config:uid=${run_uid},gid=${run_gid}"
    security_opt:
      - no-new-privileges:true
    cap_drop:
      - ALL
EOF
    else
      cat <<'EOF'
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
EOF
    fi

    if [ "$MODE" = "attach" ] && [ -n "$DOCKER_NETWORK" ]; then
      cat <<EOF
    networks:
      - searxng_net

networks:
  searxng_net:
    external: true
    name: ${DOCKER_NETWORK}
EOF
    fi
  } >"$target"
}

# -----------------------------------------------------------------------------
# Main wizard
# -----------------------------------------------------------------------------

main() {
  print_banner
  rail_start "Setup"

  detect_compose
  if [ -n "$COMPOSE_LABEL" ]; then
    rail_note ok "Found ${COMPOSE_LABEL}"
  else
    rail_note warn "Neither 'docker compose' nor 'podman compose' found — will generate config files only"
    NO_START=true
  fi
  printf '%s\n' "$RAIL"

  # 1. Deployment mode
  local mode_default=0
  if [ "$MODE" = "attach" ]; then mode_default=1; fi
  local mode_idx=0
  tui_select mode_idx \
    "How would you like to deploy?" \
    "Deployment mode" \
    "$mode_default" \
    "Fresh stack (SearXNG + frontend)|ready-to-run compose stack" \
    "Attach to existing SearXNG|frontend container only"

  if [ "$mode_idx" -eq 0 ]; then
    MODE="fresh"
    SEARXNG_URL="http://searxng:8080"
    DOCKER_NETWORK=""
  else
    MODE="attach"
    tui_input SEARXNG_URL \
      "Upstream SearXNG URL" \
      "SearXNG URL" \
      "$SEARXNG_URL" \
      "Docker service URL (http://searxng:8080) or remote instance URL" \
      "validate_required_url"

    if [[ "$SEARXNG_URL" == *"127.0.0.1"* ]] || [[ "$SEARXNG_URL" == *"localhost"* ]]; then
      rail_callout "$C_WARN" "Docker localhost note" \
        "Inside a container, localhost refers to the container itself." \
        "To reach SearXNG on the Docker host, use http://host.docker.internal:<port>" \
        "(host-gateway is added automatically when using host.docker.internal)."
    fi

    probe_searxng "$SEARXNG_URL"

    tui_input DOCKER_NETWORK \
      "Existing Docker network to join (optional)" \
      "Docker network" \
      "$DOCKER_NETWORK" \
      "Leave blank if using a remote URL or adding to an existing compose file" \
      "" \
      "none (default bridge)"
  fi

  # 2. Install directory
  tui_input INSTALL_DIR \
    "Where should configuration files be written?" \
    "Install directory" \
    "$INSTALL_DIR" \
    "Creates docker-compose.yml and .env (plus searxng-settings.yml in fresh mode)" \
    "validate_nonempty"
  INSTALL_DIR="$(expand_tilde "$INSTALL_DIR")"

  if [ -d "$INSTALL_DIR" ] && { [ -f "$INSTALL_DIR/docker-compose.yml" ] || [ -f "$INSTALL_DIR/.env" ]; }; then
    if [ "$FORCE_OVERWRITE" = "false" ]; then
      rail_note warn "Existing files found in ${INSTALL_DIR} (.env will be backed up)"
      local overwrite="true"
      tui_confirm overwrite \
        "Overwrite existing configuration in ${INSTALL_DIR}?" \
        "Overwrite existing" \
        "true"
      if [ "$overwrite" != "true" ]; then
        printf '%s  %sAborted without modifying files.%s\n\n' "${C_MUTED}└${C_RESET}" "$C_MUTED" "$C_RESET"
        exit 0
      fi
    fi
  fi

  # 3. Network & container runtime
  tui_input BIND_ADDR \
    "Host address and port to listen on" \
    "Listen address" \
    "$BIND_ADDR" \
    "Use 127.0.0.1:8080 behind a reverse proxy, or 0.0.0.0:8080 for LAN access" \
    "validate_bind_input"
  parse_bind "$BIND_ADDR"

  local runtime_default=0
  if [ "$ROOTLESS" = "true" ]; then runtime_default=1; fi
  local runtime_idx=0
  tui_select runtime_idx \
    "Container privilege mode" \
    "Container mode" \
    "$runtime_default" \
    "Standard|read-only rootfs, port 80 inside container" \
    "Rootless / non-root|unprivileged port 8080, zero Linux capabilities"
  if [ "$runtime_idx" -eq 1 ]; then
    ROOTLESS="true"
  else
    ROOTLESS="false"
  fi

  # 4. Branding
  tui_input SITE_NAME \
    "Site name" \
    "Site name" \
    "$SITE_NAME" \
    "Shown in the browser tab title and address-bar OpenSearch entry" \
    "validate_nonempty"

  tui_input PUBLIC_URL \
    "Public URL for /opensearch.xml (optional)" \
    "Public URL" \
    "$PUBLIC_URL" \
    "e.g. https://search.example.com — leave blank to auto-detect from reverse proxy" \
    "validate_optional_url" \
    "auto-detect from request"

  # 5. AI summaries
  local ai_default=0
  case "$AI_MODE" in
    openrouter) ai_default=1 ;;
    custom)     ai_default=2 ;;
    *)          ai_default=0 ;;
  esac

  local ai_idx=0
  tui_select ai_idx \
    "Enable AI search summaries?" \
    "AI summaries" \
    "$ai_default" \
    "Disabled|clean search only, AI controls hidden" \
    "OpenRouter|hosted models with zero-data-retention" \
    "OpenAI-compatible endpoint|Ollama, vLLM, llama.cpp, OpenAI, LiteLLM"

  case "$ai_idx" in
    0)
      AI_MODE="none"
      OPENROUTER_API_KEY=""
      AI_API_URL=""
      AI_API_KEY=""
      AI_PROVIDER_NAME=""
      ;;
    1)
      AI_MODE="openrouter"
      AI_API_URL=""
      AI_API_KEY=""
      AI_PROVIDER_NAME=""
      tui_secret OPENROUTER_API_KEY \
        "OpenRouter API key" \
        "OpenRouter API key" \
        "$OPENROUTER_API_KEY" \
        "Get a key at https://openrouter.ai/keys (stored only in chmod 600 .env)" \
        "true"

      tui_input AI_MODEL \
        "OpenRouter model ID" \
        "AI model" \
        "${AI_MODEL:-nvidia/nemotron-3.5-super-vl}" \
        "Press Enter for the default model" \
        "validate_nonempty"

      tui_confirm AI_ZDR \
        "Require zero-data-retention (ZDR) providers on OpenRouter?" \
        "Zero-data-retention" \
        "${AI_ZDR:-true}"
      ;;
    2)
      AI_MODE="custom"
      OPENROUTER_API_KEY=""
      local default_custom_url="${AI_API_URL:-http://ollama:11434/v1}"
      tui_input AI_API_URL \
        "OpenAI-compatible API base URL" \
        "AI endpoint" \
        "$default_custom_url" \
        "e.g. http://ollama:11434/v1 or http://host.docker.internal:11434/v1" \
        "validate_required_url"

      local default_custom_model="$AI_MODEL"
      if [ -z "$default_custom_model" ] || [ "$default_custom_model" = "nvidia/nemotron-3.5-super-vl" ]; then
        default_custom_model="qwen3:8b"
      fi
      tui_input AI_MODEL \
        "Model ID" \
        "AI model" \
        "$default_custom_model" \
        "Model name expected by your endpoint" \
        "validate_nonempty"

      local inferred_provider
      inferred_provider="${AI_PROVIDER_NAME:-$(infer_provider_name "$AI_API_URL")}"
      tui_input AI_PROVIDER_NAME \
        "Provider display name" \
        "Provider label" \
        "$inferred_provider" \
        "Shown in tooltips and error messages" \
        "validate_nonempty"

      tui_secret AI_API_KEY \
        "API key (optional)" \
        "AI API key" \
        "$AI_API_KEY" \
        "Leave blank for unauthenticated local servers like Ollama" \
        "false"
      ;;
  esac

  if [ "$AI_MODE" != "none" ]; then
    rail_callout "$C_WARN" "Authentication reminder" \
      "AI summaries have no built-in login or rate limit. Put this instance" \
      "behind auth (Tailscale, Authelia, Authentik, Cloudflare Access, or" \
      "basic auth) before exposing it outside localhost."
  fi

  # 6. Optional features (multi-select)
  local f_fx=1 f_eu=0 f_hu=0 f_ebay=0
  [ "$CURRENCY_CONVERTER" = "false" ] && f_fx=0
  [[ ",$SHOPPING_REGIONS," == *",eu,"* ]] && f_eu=1
  [[ ",$SHOPPING_REGIONS," == *",hu,"* ]] && f_hu=1
  [ "$ENABLE_EBAY" = "true" ] && f_ebay=1

  local feat_result=""
  if [ "$MODE" = "fresh" ]; then
    tui_multiselect feat_result \
      "Optional features" \
      "Optional features" \
      "${f_fx}|Currency converter|ECB rates via api.frankfurter.dev" \
      "${f_eu}|Shopping filter: The EU|regional 'Ships from' tab" \
      "${f_hu}|Shopping filter: Hungary|regional 'Ships from' tab" \
      "${f_ebay}|Enable eBay engine in SearXNG|populates Shopping tab"
  else
    tui_multiselect feat_result \
      "Optional features" \
      "Optional features" \
      "${f_fx}|Currency converter|ECB rates via api.frankfurter.dev" \
      "${f_eu}|Shopping filter: The EU|regional 'Ships from' tab" \
      "${f_hu}|Shopping filter: Hungary|regional 'Ships from' tab"
  fi

  local feat_arr=()
  read -r -a feat_arr <<<"$feat_result"

  if [ "${feat_arr[0]:-1}" = "1" ]; then CURRENCY_CONVERTER="true"; else CURRENCY_CONVERTER="false"; fi
  local regions=""
  [ "${feat_arr[1]:-0}" = "1" ] && regions="${regions:+${regions},}eu"
  [ "${feat_arr[2]:-0}" = "1" ] && regions="${regions:+${regions},}hu"
  SHOPPING_REGIONS="$regions"
  if [ "$MODE" = "fresh" ]; then
    if [ "${feat_arr[3]:-0}" = "1" ]; then ENABLE_EBAY="true"; else ENABLE_EBAY="false"; fi
  fi

  # 7. Summary card
  local ai_summary="Disabled"
  if [ "$AI_MODE" = "openrouter" ]; then
    ai_summary="OpenRouter (${AI_MODEL}, ZDR: ${AI_ZDR}, key: $(mask_secret "$OPENROUTER_API_KEY"))"
  elif [ "$AI_MODE" = "custom" ]; then
    ai_summary="${AI_PROVIDER_NAME} (${AI_MODEL} @ ${AI_API_URL})"
  fi

  local mode_summary="Fresh stack (SearXNG + frontend)"
  if [ "$MODE" = "attach" ]; then
    mode_summary="Attach to ${SEARXNG_URL}"
    [ -n "$DOCKER_NETWORK" ] && mode_summary="${mode_summary} (net: ${DOCKER_NETWORK})"
  fi

  local runtime_summary="Standard (read-only, port 80)"
  [ "$ROOTLESS" = "true" ] && runtime_summary="Rootless (non-root, port 8080, cap_drop ALL)"

  local extras_summary="Currency: ${CURRENCY_CONVERTER}"
  if [ -n "$SHOPPING_REGIONS" ]; then
    extras_summary="${extras_summary}, Shopping regions: ${SHOPPING_REGIONS}"
  fi
  if [ "$MODE" = "fresh" ] && [ "$ENABLE_EBAY" = "true" ]; then
    extras_summary="${extras_summary}, eBay engine: on"
  fi

  printf '%s  %s╭─ Summary ──────────────────────────────────────────%s\n' "$RAIL" "$C_ACCENT" "$C_RESET"
  printf '%s  %s│%s %-13s %s%s%s\n' "$RAIL" "$C_ACCENT" "$C_RESET" "Directory:" "$C_TEXT" "$INSTALL_DIR" "$C_RESET"
  printf '%s  %s│%s %-13s %s%s%s\n' "$RAIL" "$C_ACCENT" "$C_RESET" "Mode:" "$C_TEXT" "$mode_summary" "$C_RESET"
  printf '%s  %s│%s %-13s %s%s%s\n' "$RAIL" "$C_ACCENT" "$C_RESET" "Listen:" "$C_TEXT" "$BIND_NORM" "$C_RESET"
  printf '%s  %s│%s %-13s %s%s%s\n' "$RAIL" "$C_ACCENT" "$C_RESET" "Runtime:" "$C_TEXT" "$runtime_summary" "$C_RESET"
  printf '%s  %s│%s %-13s %s%s%s\n' "$RAIL" "$C_ACCENT" "$C_RESET" "Site name:" "$C_TEXT" "$SITE_NAME" "$C_RESET"
  if [ -n "$PUBLIC_URL" ]; then
    printf '%s  %s│%s %-13s %s%s%s\n' "$RAIL" "$C_ACCENT" "$C_RESET" "Public URL:" "$C_TEXT" "$PUBLIC_URL" "$C_RESET"
  fi
  printf '%s  %s│%s %-13s %s%s%s\n' "$RAIL" "$C_ACCENT" "$C_RESET" "AI:" "$C_TEXT" "$ai_summary" "$C_RESET"
  printf '%s  %s│%s %-13s %s%s%s\n' "$RAIL" "$C_ACCENT" "$C_RESET" "Features:" "$C_TEXT" "$extras_summary" "$C_RESET"
  printf '%s  %s╰────────────────────────────────────────────────────%s\n' "$RAIL" "$C_ACCENT" "$C_RESET"
  printf '%s\n' "$RAIL"

  local proceed="true"
  tui_confirm proceed \
    "Write configuration files to ${INSTALL_DIR}?" \
    "Confirm write" \
    "true"

  if [ "$proceed" != "true" ]; then
    printf '%s  %sCancelled before writing files.%s\n\n' "${C_MUTED}└${C_RESET}" "$C_MUTED" "$C_RESET"
    exit 0
  fi

  # 8. Write files
  mkdir -p "$INSTALL_DIR"
  local abs_dir
  abs_dir="$(cd "$INSTALL_DIR" && pwd)"

  if [ -f "${abs_dir}/.env" ]; then
    local backup="${abs_dir}/.env.bak.$(date +%Y%m%d-%H%M%S)"
    cp -p "${abs_dir}/.env" "$backup"
    chmod 600 "$backup"
    rail_note info "Backed up previous .env to $(basename "$backup")"
  fi

  local secret=""
  if [ "$MODE" = "fresh" ]; then
    secret="$(generate_secret)"
    write_searxng_settings "${abs_dir}/searxng-settings.yml"
    rail_note ok "Wrote ${abs_dir}/searxng-settings.yml"
  fi

  write_env_file "${abs_dir}/.env" "$secret"
  rail_note ok "Wrote ${abs_dir}/.env (chmod 600)"

  write_compose_file "${abs_dir}/docker-compose.yml"
  rail_note ok "Wrote ${abs_dir}/docker-compose.yml"
  printf '%s\n' "$RAIL"

  # 9. Optionally start containers
  local started=false
  local check_url
  check_url="$(bind_to_local_url "$BIND_NORM")"

  if [ "$NO_START" = "false" ] && [ "${#COMPOSE_CMD[@]}" -gt 0 ]; then
    local start_now="true"
    tui_confirm start_now \
      "Start stack now with '${COMPOSE_LABEL} up -d'?" \
      "Start containers" \
      "true"

    if [ "$start_now" = "true" ]; then
      if run_with_spinner "Starting containers" \
        "${COMPOSE_CMD[@]}" --project-directory "$abs_dir" -f "${abs_dir}/docker-compose.yml" up -d; then
        started=true

        if command -v curl >/dev/null 2>&1; then
          local check_api="false"
          [ "$MODE" = "fresh" ] && check_api="true"
          if ! run_with_spinner "Waiting for ${check_url}/healthz" wait_for_stack "$check_url" "$check_api"; then
            rail_note warn "Timed out waiting for readiness — inspect logs with: ${COMPOSE_LABEL} logs -f"
          fi
        fi
      else
        rail_note err "Failed to start containers. Output:"
        sed 's/^/  /' "$SPINNER_LOG" | tail -n 20
        printf '%s\n' "$RAIL"
      fi
    fi
  fi

  # 10. Done!
  local display_url="$check_url"
  [ -n "$PUBLIC_URL" ] && display_url="${PUBLIC_URL%/}  (local: ${check_url})"

  printf '%s  %sAll set!%s\n' "${C_SUCCESS}└${C_RESET}" "$C_BOLD$C_SUCCESS" "$C_RESET"
  printf '\n'
  printf '  %sOpen:%s     %s%s%s\n' "$C_MUTED" "$C_RESET" "$C_ACCENT_BOLD" "$display_url" "$C_RESET"
  printf '  %sFiles:%s    %s%s%s\n' "$C_MUTED" "$C_RESET" "$C_TEXT" "$abs_dir" "$C_RESET"
  if [ "$started" = "false" ]; then
    printf '  %sStart:%s    %scd %q && %s up -d%s\n' "$C_MUTED" "$C_RESET" "$C_TEXT" "$abs_dir" "${COMPOSE_LABEL:-docker compose}" "$C_RESET"
  else
    printf '  %sLogs:%s     %scd %q && %s logs -f%s\n' "$C_MUTED" "$C_RESET" "$C_TEXT" "$abs_dir" "$COMPOSE_LABEL" "$C_RESET"
  fi
  printf '  %sUpdate:%s   %scd %q && %s pull && %s up -d%s\n' \
    "$C_MUTED" "$C_RESET" "$C_TEXT" "$abs_dir" "${COMPOSE_LABEL:-docker compose}" "${COMPOSE_LABEL:-docker compose}" "$C_RESET"

  if [ "$MODE" = "attach" ]; then
    printf '\n  %sReminder:%s make sure your SearXNG settings.yml enables %ssearch.formats: [html, json]%s.\n' \
      "$C_WARN" "$C_RESET" "$C_BOLD$C_TEXT" "$C_RESET"
  fi

  if [ "$AI_MODE" != "none" ] && [ "$BIND_HOST" = "0.0.0.0" ]; then
    printf '  %sSecurity:%s bound to 0.0.0.0 with AI enabled — put auth in front before exposing publicly.\n' \
      "$C_WARN" "$C_RESET"
  fi

  printf '\n'
}

main
