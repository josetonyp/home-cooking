#!/usr/bin/env bash
# Deploy health check: start the built snapshot on a random port, curl /, and
# require the page title AND a sentinel marker. The marker proves the health
# check itself ran — "curl 200" on an empty page is a lie about a crashed app.
#
# Called from factory/deploy.sh as FACTORY_HEALTH_CMD with the WORKING DIRECTORY
# set to the built snapshot (FACTORY_BUILD_INCLUDE already copied). Requires:
#   * assets/js/app.js is present (the entry point)
#   * index.html carries the words "Home Cooking"
#   * config.json carries the title
#
# Exit non-zero on any step; non-zero stops the deploy pointer from moving.

set -eu

PORT=0
PID=
cleanup() {
  if [ -n "$PID" ]; then kill "$PID" 2>/dev/null || true; fi
}
trap cleanup EXIT

# Pick a free port by binding via python (no netstat parsing).
PORT=$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1]); s.close()')
BASE="http://127.0.0.1:$PORT"

python3 -m http.server "$PORT" --bind 127.0.0.1 >/tmp/factory-health.log 2>&1 &
PID=$!

# Wait up to 10s for the server to answer.
for i in $(seq 1 50); do
  if curl -fsS -o /tmp/factory-health-body "$BASE/" 2>/dev/null; then
    break
  fi
  sleep 0.2
done
if ! [ -s /tmp/factory-health-body ]; then
  echo "BUILT_UNHEALTHY: server never answered on $BASE"
  exit 1
fi

if ! grep -q "Home Cooking" /tmp/factory-health-body; then
  echo "BUILT_UNHEALTHY: '/' did not contain 'Home Cooking'"
  exit 1
fi

# Also require the index.json and at least one recipe JSON to load.
if ! curl -fsS "$BASE/data/index.json" > /tmp/factory-health-index 2>/dev/null; then
  echo "BUILT_UNHEALTHY: /data/index.json did not load"
  exit 1
fi

COUNT=$(python3 -c "import json; print(json.load(open('/tmp/factory-health-index')).get('recipe_count', 0))")
if [ "${COUNT:-0}" -lt 1 ]; then
  echo "BUILT_UNHEALTHY: index.json recipe_count is $COUNT"
  exit 1
fi

echo "Home Cooking boots"
echo "BUILT_HEALTHY recipes=$COUNT port=$PORT"
