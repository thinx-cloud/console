#!/usr/bin/env bash
# Run one command inside the CI image (thinxcloud/console-build-env:vue: Node 24, yarn 1,
# Cypress-capable) on a container-local copy of the console tree.
#
# usage: bash vue/scripts/ci-image-run.sh '<command run from the vue/ directory>'
#   e.g. bash vue/scripts/ci-image-run.sh 'yarn test:unit'
#
# What it does:
#   - mounts the repo root read-only and copies it (minus node_modules, dist, .git and stale
#     Cypress output) into a container-local work directory, so the host's darwin
#     node_modules and working tree are never touched;
#   - caches the Cypress binary and the yarn cache in two named docker volumes;
#   - exports NODE_OPTIONS=--openssl-legacy-provider (as the parent test-vue-console job does),
#     LC_ALL=C and HUSKY=0 (the prepare script runs husky install, which needs a .git);
#   - runs yarn install --frozen-lockfile, then your command, from vue/;
#   - copies vue/dist, vue/cypress/results and vue/cypress/screenshots back into the host
#     vue/ tree (all gitignored; the host vue/dist is replaced entirely);
#   - exits with the command's exit code.
#
# It never prints or forwards the environment and passes no build args or secrets
# (the console image is public).
set -euo pipefail

IMAGE="thinxcloud/console-build-env:vue"
CYPRESS_VOLUME="thinx-console-ci-cypress-cache"
YARN_VOLUME="thinx-console-ci-yarn-cache"

if [ "$#" -lt 1 ] || [ -z "${1:-}" ]; then
  echo "usage: bash vue/scripts/ci-image-run.sh '<command run from the vue/ directory>'" >&2
  exit 2
fi
export CI_RUN_CMD="$1"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

if ! docker image inspect "${IMAGE}" >/dev/null 2>&1; then
  docker pull "${IMAGE}"
fi
echo "ci-image: ${IMAGE} id=$(docker image inspect -f '{{.Id}}' "${IMAGE}")"

OUT_DIR="$(mktemp -d)"
cleanup() {
  rm -rf "${OUT_DIR}"
}
trap cleanup EXIT

# Executed inside the container. CI_RUN_CMD arrives as an environment variable; the rest of
# the environment is never listed.
INNER='
set -uo pipefail
export NODE_OPTIONS=--openssl-legacy-provider LC_ALL=C HUSKY=0
export CYPRESS_CACHE_FOLDER=/cache/cypress YARN_CACHE_FOLDER=/cache/yarn
echo "ci-image: node $(node --version) yarn $(yarn --version)"
mkdir -p /work
(cd /src && tar -cf - \
  --exclude=node_modules --exclude=dist --exclude=.git \
  --exclude=./vue/cypress/results --exclude=./vue/cypress/screenshots --exclude=./vue/cypress/videos \
  .) | tar -xf - -C /work
cd /work/vue
yarn install --frozen-lockfile
rc=$?
if [ "$rc" -eq 0 ]; then
  bash -c "$CI_RUN_CMD"
  rc=$?
fi
echo "ci-image: command exit=$rc"
for d in dist cypress/results cypress/screenshots; do
  if [ -d "/work/vue/$d" ]; then
    mkdir -p "/out/$(dirname "$d")"
    cp -R "/work/vue/$d" "/out/$d"
  fi
done
exit "$rc"
'

set +e
docker run --rm \
  --shm-size=2g \
  -v "${REPO_ROOT}:/src:ro" \
  -v "${OUT_DIR}:/out" \
  -v "${CYPRESS_VOLUME}:/cache/cypress" \
  -v "${YARN_VOLUME}:/cache/yarn" \
  -e CI_RUN_CMD \
  "${IMAGE}" bash -c "${INNER}"
RC=$?
set -e

# copy the gitignored outputs back into the host vue/ tree
if [ -d "${OUT_DIR}/dist" ]; then
  rm -rf "${REPO_ROOT}/vue/dist"
  cp -R "${OUT_DIR}/dist" "${REPO_ROOT}/vue/dist"
fi
for d in cypress/results cypress/screenshots; do
  if [ -d "${OUT_DIR}/${d}" ]; then
    rm -rf "${REPO_ROOT}/vue/${d}"
    mkdir -p "${REPO_ROOT}/vue/$(dirname "${d}")"
    cp -R "${OUT_DIR}/${d}" "${REPO_ROOT}/vue/${d}"
  fi
done

exit "${RC}"
