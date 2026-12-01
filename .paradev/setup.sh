#!/usr/bin/env bash
# Paradev setup — gem-eshop (React/Vite + Express + MariaDB)
# Runs once per new workspace, from the workspace root.
# Idempotent: safe to re-run by hand.
set -euo pipefail

log()  { printf '[setup] %s\n' "$*"; }
warn() { printf '[setup] WARNING: %s\n' "$*" >&2; }

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORKSPACE="${SUPERSET_WORKSPACE_PATH:-$(cd "$SCRIPT_DIR/.." && pwd)}"
ROOT="${SUPERSET_ROOT_PATH:-$(git -C "$WORKSPACE" rev-parse --show-toplevel 2>/dev/null || printf '%s' "$WORKSPACE")}"

# The upstream repo keeps the app in a gem-eshop/ subfolder; a checkout that
# contains the project itself works too. Resolve either layout.
project_dir() {
  if   [ -f "$1/gem-eshop/package.json" ]; then printf '%s' "$1/gem-eshop"
  elif [ -f "$1/package.json" ];          then printf '%s' "$1"
  else return 1; fi
}

if ! PROJECT="$(project_dir "$WORKSPACE")"; then
  warn "no package.json found in $WORKSPACE or $WORKSPACE/gem-eshop — aborting"
  exit 1
fi
cd "$PROJECT"
log "project dir: $PROJECT"

command -v npm >/dev/null 2>&1 || { warn "npm not found — install Node.js 20+ first"; exit 1; }

# 1) .env — gitignored, so every fresh worktree needs its own copy.
#    Prefer the main repo's .env: it holds JWT_SECRET and the Bakong/Telegram keys.
if [ ! -f .env ]; then
  ROOT_PROJECT="$(project_dir "$ROOT" 2>/dev/null || true)"
  if [ -n "$ROOT_PROJECT" ] && [ -f "$ROOT_PROJECT/.env" ]; then
    cp "$ROOT_PROJECT/.env" .env
    log ".env copied from $ROOT_PROJECT/.env"
  elif [ -f .env.example ]; then
    JWT="$(openssl rand -hex 24 2>/dev/null || node -e 'console.log(require("crypto").randomBytes(24).toString("hex"))')"
    sed "s|^JWT_SECRET=.*|JWT_SECRET=$JWT|" .env.example > .env
    grep -q '^JWT_SECRET=' .env || printf '\nJWT_SECRET=%s\n' "$JWT" >> .env
    warn ".env built from .env.example with a random JWT_SECRET — add Bakong/Telegram keys if needed"
  else
    warn "no .env and no .env.example — the API cannot start until .env exists"
  fi
else
  log ".env already present, leaving it untouched"
fi

# 2) Dependencies. npm ci is faster and honours package-lock.json; fall back to
#    npm install when the lockfile is out of sync (common while iterating).
if [ -f package-lock.json ]; then
  log "installing dependencies (npm ci)…"
  if ! npm ci --prefer-offline --no-audit --no-fund; then
    warn "npm ci failed — retrying with npm install"
    npm install --no-audit --no-fund
  fi
else
  log "installing dependencies (npm install)…"
  npm install --no-audit --no-fund
fi

# 3) Database. server/db.ts provisions everything itself: CREATE DATABASE IF NOT
#    EXISTS, every table, plus the 33 catalog products. One idempotent migrate
#    is therefore all a new workspace needs.
log "syncing MySQL schema (npm run migrate)…"
if MIGRATE_OUT="$(npm run migrate 2>&1)"; then
  printf '%s\n' "$MIGRATE_OUT" | sed 's/^/        /'
else
  printf '%s\n' "$MIGRATE_OUT" | sed 's/^/        /'
  if printf '%s' "$MIGRATE_OUT" | grep -Eq 'ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|ENOTFOUND'; then
    warn "MySQL/MariaDB is not running — workspace is ready, but the API needs it."
    warn "Start it with:"
    warn "    sudo /Applications/XAMPP/xamppfiles/xampp startmysql"
    warn "  or open the XAMPP Manager app and press Start next to MySQL."
    warn "Then re-run inside the project folder: npm run migrate"
  else
    warn "migrate failed for a non-connection reason — check MYSQL_* in .env"
    exit 1
  fi
fi

log "done — 'npm run dev:full' serves the storefront on :5173 and the API on :3001"
