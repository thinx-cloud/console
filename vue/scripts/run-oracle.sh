#!/usr/bin/env bash
# Run shared/Vue-3 Cypress specs against the Vite dev server (D3-09, D3-14).
#
# usage: bash vue/scripts/run-oracle.sh [cypress run args...]
#   e.g. bash vue/scripts/run-oracle.sh --spec cypress/integration/login.spec.js
#        bash vue/scripts/run-oracle.sh --expose grep='sign in'
#   (Cypress 16 + @cypress/grep 7: pass --expose grep=... through "$@" to `cypress run`;
#    the old CYPRESS_grep env-variable form no longer reaches the plugin.)
#
# Starts `vite` on 127.0.0.1:3000 with VUE_APP_API_HOSTNAME empty (the specs stub the API
# through cy.intercept, so nothing must reach a real host), waits for the port, runs Cypress
# with an explicit baseUrl (the frozen config says localhost) and always stops the server.
# It never prints the environment. Runs locally and inside `bash vue/scripts/ci-image-run.sh`.
set -uo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
HOST=127.0.0.1
PORT=3000
BASE_URL="http://${HOST}:${PORT}"
LOG="${ORACLE_VITE_LOG:-${TMPDIR:-/tmp}/thinx-oracle-vite.log}"

cd "${APP_DIR}"

VUE_APP_API_HOSTNAME= ./node_modules/.bin/vite --host "${HOST}" --port "${PORT}" --strictPort >"${LOG}" 2>&1 &
VITE_PID=$!
cleanup() {
  kill "${VITE_PID}" 2>/dev/null || true
  wait "${VITE_PID}" 2>/dev/null || true
}
trap cleanup EXIT

ready=0
for _ in $(seq 1 60); do
  if ! kill -0 "${VITE_PID}" 2>/dev/null; then
    echo "run-oracle: vite exited early; last log lines:" >&2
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
  echo "run-oracle: vite did not open ${HOST}:${PORT} within 60s" >&2
  tail -n 20 "${LOG}" >&2
  exit 1
fi

./node_modules/.bin/cypress run --config "baseUrl=${BASE_URL}" "$@"
