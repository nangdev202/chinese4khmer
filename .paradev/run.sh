#!/usr/bin/env bash
# Paradev run — starts the storefront (Vite) and the API (tsx watch) together.
# concurrently -k means closing the pane stops both processes.
set -euo pipefail

log()  { printf '[run] %s\n' "$*"; }
warn() { printf '[run] WARNING: %s\n' "$*" >&2; }

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORKSPACE="${SUPERSET_WORKSPACE_PATH:-$(cd "$SCRIPT_DIR/.." && pwd)}"

project_dir() {
  if   [ -f "$1/gem-eshop/package.json" ]; then printf '%s' "$1/gem-eshop"
  elif [ -f "$1/package.json" ];          then printf '%s' "$1"
  else return 1; fi
}

if ! PROJECT="$(project_dir "$WORKSPACE")"; then
  warn "no package.json found — run ./setup.sh first"
  exit 1
fi
cd "$PROJECT"

[ -d node_modules ] || { warn "node_modules missing — run ./setup.sh first"; exit 1; }
[ -f .env ] || warn ".env missing — the API will exit immediately; run ./setup.sh"

# Fail fast with a readable message instead of two crash-looping processes.
HOST="$(sed -n 's/^MYSQL_HOST=//p' .env 2>/dev/null | head -1)"; HOST="${HOST:-localhost}"
PORT="$(sed -n 's/^MYSQL_PORT=//p' .env 2>/dev/null | head -1)"; PORT="${PORT:-3306}"
if command -v nc >/dev/null 2>&1 && ! nc -z -G 1 "$HOST" "$PORT" 2>/dev/null; then
  warn "no MySQL listening on $HOST:$PORT — start XAMPP MySQL, then reload this pane:"
  warn "    sudo /Applications/XAMPP/xamppfiles/xampp startmysql"
fi

# vite.config.ts hard-wires the /api proxy to localhost:3001, so a second
# instance cannot coexist with one already on that port: the API would die with
# EADDRINUSE, concurrently -k would take Vite down, and Vite would otherwise
# proxy this workspace's traffic to the *other* API. Refuse and say who owns it.
API_PORT_VAL="$(sed -n 's/^API_PORT=//p' .env 2>/dev/null | head -1)"; API_PORT_VAL="${API_PORT_VAL:-3001}"
if command -v lsof >/dev/null 2>&1; then
  OWNER="$(lsof -nP -iTCP:"$API_PORT_VAL" -sTCP:LISTEN 2>/dev/null | awk 'NR>1 {print $1" (pid "$2")"}' | paste -sd', ' -)"
  if [ -n "$OWNER" ]; then
    warn "port $API_PORT_VAL is already in use by: $OWNER"
    warn "That is another gem-eshop API (your main checkout or a second workspace)."
    warn "Stop it before running this workspace — the /api proxy is fixed to :$API_PORT_VAL."
    exit 1
  fi
fi

log "frontend http://localhost:5173 · api http://localhost:3001"
exec npm run dev:full
