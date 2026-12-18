#!/usr/bin/env bash
# SEC-01 / D-02: build the Vue 3 dist, serve it under the EXACT production CSP and run the
# securitypolicyviolation browser smoke (cypress/integration/csp-smoke.spec.js) against it.
#
# usage: bash vue/scripts/run-csp-smoke.sh [cypress run args...]
#   e.g. bash vue/scripts/run-csp-smoke.sh --spec cypress/integration/csp-smoke.spec.js --config video=false
#
#   CSP_SMOKE_SKIP_BUILD=1  reuse the existing vue/dist instead of building (say so when you do)
#   CSP_SMOKE_PORT          server port (default 4173)
#   CSP_CONF                nginx conf the policy is read from (default vue/default.conf)
#
# Differences from run-oracle.sh (which serves the Vite DEV server with no CSP header):
#   - the dist is built with NODE_ENV=production, VUE_APP_API_HOSTNAME=https://rtm.thinx.cloud and a
#     dummy 32-hex VUE_APP_ROLLBAR_ACCESS_TOKEN so the configured Rollbar integration is in the
#     bundle too (the token is a fixed dummy, never a real one, and is never printed);
#   - serve-dist-csp.mjs sends vue/default.conf's Content-Security-Policy as a response header;
#   - Cypress is started with experimentalCspAllowList so it does not strip that header (it strips
#     every CSP header by default, which would make the whole smoke vacuous), and with
#     --expose CSP_SMOKE=1, the switch that un-skips the spec (it self-skips under run-oracle.sh).
# Any --config the caller passes is merged with ours into ONE --config (Cypress keeps only the last).
# It never prints the environment. Wiring this into CI is the operator-gated oracle_vue_next step.
set -uo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
HOST=127.0.0.1
PORT="${CSP_SMOKE_PORT:-4173}"
BASE_URL="http://${HOST}:${PORT}"
LOG="${CSP_SMOKE_SERVER_LOG:-${TMPDIR:-/tmp}/thinx-csp-smoke-server.log}"
DUMMY_ROLLBAR_TOKEN=00000000000000000000000000000000

cd "${APP_DIR}"

if [ "${CSP_SMOKE_SKIP_BUILD:-0}" = "1" ]; then
  echo "run-csp-smoke: CSP_SMOKE_SKIP_BUILD=1, reusing the existing dist (not a fresh build)" >&2
else
  NODE_ENV=production VUE_APP_API_HOSTNAME=https://rtm.thinx.cloud VUE_APP_ROLLBAR_ACCESS_TOKEN="${DUMMY_ROLLBAR_TOKEN}" \
    yarn build >/dev/null || { echo "run-csp-smoke: yarn build failed" >&2; exit 1; }
fi

# Merge every caller --config into ours; pass everything else through untouched.
config="baseUrl=${BASE_URL}"
args=()
while [ "$#" -gt 0 ]; do
  if [ "$1" = "--config" ] && [ "$#" -ge 2 ]; then
    config="${config},$2"
    shift 2
  else
    args+=("$1")
    shift
  fi
done

CSP_SMOKE_PORT="${PORT}" node scripts/serve-dist-csp.mjs >"${LOG}" 2>&1 &
SERVER_PID=$!
cleanup() {
  kill "${SERVER_PID}" 2>/dev/null || true
  wait "${SERVER_PID}" 2>/dev/null || true
  rm -rf "${APP_DIR}/cypress/screenshots"
}
trap cleanup EXIT

ready=0
for _ in $(seq 1 30); do
  if ! kill -0 "${SERVER_PID}" 2>/dev/null; then
    echo "run-csp-smoke: server exited early; last log lines:" >&2
    tail -n 20 "${LOG}" >&2
    exit 1
  fi
  if (exec 3<>"/dev/tcp/${HOST}/${PORT}") 2>/dev/null; then
    ready=1
    break
  fi
  sleep 1
done
if [ "${ready}" -ne 1 ]; then
  echo "run-csp-smoke: server did not open ${HOST}:${PORT} within 30s" >&2
  tail -n 20 "${LOG}" >&2
  exit 1
fi

./node_modules/.bin/cypress run --config-file cypress.csp-smoke.config.js --config "${config}" --expose CSP_SMOKE=1 ${args[@]+"${args[@]}"}
