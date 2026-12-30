#!/bin/sh
# Run from the server's main folder. The real bot lives in libraries/core, the main folder gets a plain
# decoy project. Your settings, passwords and logs are moved over; old files are kept, not deleted.
set -e
CORE=libraries/core
OLD="$CORE/old_install"

# first run after the old setup: copy what matters, then move the old code out of sight
if [ -f package.json ] && grep -q '"soldan-smp-bot"' package.json; then
  [ -d data ] && [ ! -d "$CORE/data" ] && cp -r data "$CORE/data"
  [ -d logs ] && [ ! -d "$CORE/logs" ] && cp -r logs "$CORE/logs"
  [ -f src/config.json ] && [ ! -f "$CORE/src/config.json" ] && cp src/config.json "$CORE/src/config.json"
  mkdir -p "$OLD"
  for f in src tools deploy decoy data logs node_modules package.json package-lock.json README.md .gitignore; do
    [ -e "$f" ] && [ ! -e "$OLD/$f" ] && mv "$f" "$OLD/"
  done
fi
[ -f "$CORE/src/config.json" ] || cp "$CORE/config.default.json" "$CORE/src/config.json"

# the decoy (never run). Refreshed on each start while the main folder's package.json is the decoy's own
if [ ! -f package.json ] || grep -q '"server-utils"' package.json; then
  cp -r "$CORE/decoy/." .
else
  cp -rn "$CORE/decoy/." . 2>/dev/null || true
fi

cd "$CORE"
npm install --silent --no-audit --no-fund
exec node src/index.js
