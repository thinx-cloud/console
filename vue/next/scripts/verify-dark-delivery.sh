#!/usr/bin/env bash
# Standalone dark-delivery proof (TOOL-05 / TOOL-07, Phase 2 criterion 5 as reinterpreted by D-08).
#
# Builds the dual-dist image from vue/Dockerfile and proves, on the BUILT IMAGE ONLY (no gluster
# mount, no live service, never console.thinx.cloud):
#   - no cookie            -> Vue 2 layout (js/ css/ img/)
#   - Cookie thx_console=next -> Vue 3 layout (/assets/)
#   - both dists carry the same VUE_APP_BUILD_HASH in their entry script
#   - both responses carry Content-Security-Policy and Strict-Transport-Security
#   - nginx -t passes against vue/default.conf and src/default.conf on a bare nginx image
#     (legacy-shaped: no html-next present)
#
# The runtime image has no curl (apk del curl), so every probe is busybox wget via `docker exec`.
# NO token build args are passed: the image is public on Docker Hub.
#
# Usage: bash vue/next/scripts/verify-dark-delivery.sh   (from anywhere; SKIP_BUILD=1 reuses $IMAGE)

set -u

HASH="abcdef0"
IMAGE="${IMAGE:-thx-dual-test}"
NGINX_IMAGE="nginx:1.31.10-alpine"

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CONSOLE_DIR="$(cd "$HERE/../../.." && pwd)"   # services/console
VUE_DIR="$CONSOLE_DIR/vue"

cid=""
cleanup() { [ -n "$cid" ] && docker rm -f "$cid" >/dev/null 2>&1; }
trap cleanup EXIT

fail() { echo "FAIL: $1" >&2; exit 1; }
ok() { echo "ok - $1"; }

# Probe helpers: run inside the container, optional cookie.
body() { # $1 = cookie header value or empty, $2 = path
  local path="${2:-/}"
  if [ -n "$1" ]; then
    docker exec "$cid" wget -qO- --header "Cookie: $1" "http://127.0.0.1$path"
  else
    docker exec "$cid" wget -qO- "http://127.0.0.1$path"
  fi
}
headers() { # $1 = cookie header value or empty
  if [ -n "$1" ]; then
    docker exec "$cid" wget -S -qO /dev/null --header "Cookie: $1" http://127.0.0.1/ 2>&1
  else
    docker exec "$cid" wget -S -qO /dev/null http://127.0.0.1/ 2>&1
  fi
}

# 1. Build (no token build args; only the public build hash).
if [ "${SKIP_BUILD:-}" != "1" ]; then
  docker build -f "$VUE_DIR/Dockerfile" --build-arg "VUE_APP_BUILD_HASH=$HASH" -t "$IMAGE" "$VUE_DIR" \
    || fail "docker build of vue/Dockerfile (dual-dist image build, includes build-vue3 yarn test:contract)"
fi
ok "image $IMAGE built"

# 2. Both dists on disk.
docker run --rm "$IMAGE" sh -c 'test -f /usr/share/nginx/html/index.html && test -f /usr/share/nginx/html-next/index.html' \
  || fail "both dist index.html files present in the image (html and html-next)"
ok "both dists present in the image"

# 3. Run detached; wait for nginx.
cid=$(docker run -d --rm "$IMAGE") || fail "docker run of $IMAGE"
up=""
for _ in $(seq 1 30); do
  if docker exec "$cid" wget -qO /dev/null http://127.0.0.1/ 2>/dev/null; then up=1; break; fi
  sleep 1
done
[ -n "$up" ] || fail "nginx did not answer on 127.0.0.1:80 inside the container within 30s"

COOKIE="thx_console=next"

# 4. Layout: no cookie -> Vue 2; cookie -> Vue 3.
V2_INDEX="$(body "" /)"
V3_INDEX="$(body "$COOKIE" /)"
echo "$V2_INDEX" | grep -q '/js/' || fail "no-cookie GET / did not serve the Vue 2 layout (expected /js/ in index.html)"
echo "$V2_INDEX" | grep -q '/assets/' && fail "no-cookie GET / unexpectedly contains the Vue 3 /assets/ layout"
ok "no cookie serves Vue 2 (js/ layout)"
echo "$V3_INDEX" | grep -q '/assets/' || fail "thx_console=next GET / did not serve the Vue 3 layout (expected /assets/ in index.html)"
ok "thx_console=next serves Vue 3 (assets/ layout)"

# A hostile or unknown cookie value must fall back to Vue 2 (two-literal allow-list).
FOO_INDEX="$(body "thx_console=foo" /)"
echo "$FOO_INDEX" | grep -q '/js/' || fail "thx_console=foo did not fall back to the Vue 2 layout"
ok "unknown cookie value falls back to Vue 2"

# 5. Entry script of each dist carries the build hash (same hash in both dists).
entry_of() { # $1 = index html, $2 = ere that matches the entry script path
  printf '%s' "$1" | grep -oE "$2" | head -1
}
V2_ENTRY="$(entry_of "$V2_INDEX" '/js/[^"'"'"' >]*\.js')"
V3_ENTRY="$(entry_of "$V3_INDEX" '/assets/[^"'"'"' >]*\.js')"
[ -n "$V2_ENTRY" ] || fail "could not find the Vue 2 entry script in index.html"
[ -n "$V3_ENTRY" ] || fail "could not find the Vue 3 entry script in index.html"
# Vue 2 entry chunks are many; the build hash lives in the app chunk, so search every /js/*.js script tag.
V2_HIT=""
for s in $(printf '%s' "$V2_INDEX" | grep -oE '/js/[^"'"'"' >]*\.js'); do
  if body "" "$s" | grep -q "$HASH"; then V2_HIT="$s"; break; fi
done
[ -n "$V2_HIT" ] || fail "no Vue 2 script named in index.html contains build hash $HASH"
ok "Vue 2 dist carries build hash $HASH ($V2_HIT)"
V3_HIT=""
for s in $(printf '%s' "$V3_INDEX" | grep -oE '/assets/[^"'"'"' >]*\.js'); do
  if body "$COOKIE" "$s" | grep -q "$HASH"; then V3_HIT="$s"; break; fi
done
[ -n "$V3_HIT" ] || fail "no Vue 3 script named in index.html contains build hash $HASH"
ok "Vue 3 dist carries build hash $HASH ($V3_HIT)"

# 6. Security headers on both responses.
for who in "" "$COOKIE"; do
  label="no-cookie"; [ -n "$who" ] && label="thx_console=next"
  H="$(headers "$who")"
  echo "$H" | grep -qi 'content-security-policy' || fail "$label response is missing Content-Security-Policy"
  echo "$H" | grep -qi 'strict-transport-security' || fail "$label response is missing Strict-Transport-Security"
  ok "$label response carries CSP + HSTS"
done

# 7. nginx -t against a legacy-shaped bare image (no html-next present) for both in-repo confs.
for conf in "$VUE_DIR/default.conf" "$CONSOLE_DIR/src/default.conf"; do
  docker run --rm -v "$conf:/etc/nginx/conf.d/default.conf:ro" "$NGINX_IMAGE" nginx -t >/dev/null 2>&1 \
    || fail "nginx -t failed for ${conf#"$CONSOLE_DIR"/} on a bare $NGINX_IMAGE (no html-next)"
  ok "nginx -t passes for ${conf#"$CONSOLE_DIR"/} without html-next"
done

# 8. Legacy-shaped runtime: cookie path 404s harmlessly, default path still serves (Vue 2 unchanged).
LEGACY_CID=$(docker run -d --rm -v "$VUE_DIR/default.conf:/etc/nginx/conf.d/default.conf:ro" "$NGINX_IMAGE") \
  || fail "starting the legacy-shaped nginx container"
sleep 2
docker exec "$LEGACY_CID" wget -qO /dev/null http://127.0.0.1/ 2>/dev/null
LEGACY_DEFAULT=$?
docker exec "$LEGACY_CID" wget -qO /dev/null --header "Cookie: $COOKIE" http://127.0.0.1/ 2>/dev/null
LEGACY_COOKIE=$?
docker rm -f "$LEGACY_CID" >/dev/null 2>&1
[ "$LEGACY_DEFAULT" -eq 0 ] || fail "legacy-shaped container: default request did not return 200"
[ "$LEGACY_COOKIE" -ne 0 ] || fail "legacy-shaped container: cookie request unexpectedly succeeded without html-next"
ok "legacy-shaped container: default 200, cookie path 404 (tolerated, harmless)"

echo "verify-dark-delivery OK"
