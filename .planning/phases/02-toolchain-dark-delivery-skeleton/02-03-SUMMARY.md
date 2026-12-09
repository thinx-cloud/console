---
phase: 02-toolchain-dark-delivery-skeleton
plan: 03
subsystem: delivery
tags: [docker, nginx, dark-delivery, dual-dist, csp]
requires:
  - phase: 02-toolchain-dark-delivery-skeleton
    provides: "02-01 vue/next scaffold + 02-02 gate suite (yarn test:contract runs inside build-vue3)"
provides:
  - "vue/Dockerfile: stages env / build-vue2 / build-vue3 / runtime; both dists in one image"
  - "cookie map + root $console_root in vue/default.conf, src/default.conf and the parent snapshot"
  - "vue/next/tests/unit/dockerfile.cjs static shape gate"
  - "vue/next/scripts/verify-dark-delivery.sh standalone proof on the built image"
affects: [02-04 CI job (test_vue_next; image build is ~12 min cold), Phase 8 live gluster write]
tech-stack:
  added: []
  patterns:
    - "Named multi-stage build; NODE_ENV=production only on one RUN command line"
    - "Dark delivery via nginx map on a cookie, two-literal allow-list, above server {"
key-files:
  created:
    - vue/next/tests/unit/dockerfile.cjs
    - vue/next/scripts/verify-dark-delivery.sh
  modified:
    - vue/Dockerfile
    - vue/.dockerignore
    - vue/default.conf
    - src/default.conf
    - vue/next/package.json
    - ../../.planning/runbooks/swarm-configs/console-default.conf.prod (parent repo, NOT committed here)
key-decisions:
  - "Removed /tmp/nginx.pid after the in-image nginx -t: nginx -t creates the pid file as root and the unprivileged master then cannot reopen it (container exited 1 with 'open() /tmp/nginx.pid failed (13: Permission denied)')."
  - "dockerfile.cjs also forbids a leftover COPY --from=0 and requires RUN nginx -t before USER nginx, beyond the plan's list."
requirements-completed: [TOOL-05, TOOL-07]
status: complete
commits: 3
plan_head_before: a01f3fbd2da653751ace252ae977ae1a5830aaf0
plan_head_after: 3130d9b8658292a073fd1ceab1555c696f089dfe
actuals:
  tokens: 4500
  tasks: 3
  commits: 3
completed: 2026-12-09
---

# Phase 2 Plan 03: Dual-dist image and dark delivery Summary

**One multi-stage image now carries Vue 2 at `/usr/share/nginx/html` and Vue 3 at `/usr/share/nginx/html-next`; a `thx_console=next` cookie selects the Vue 3 root through an nginx `map`, proven on the built image standalone.**

## What was built

- `vue/Dockerfile`: shared `env` stage (ARG/ENV block byte-identical, `ENV NODE_ENV=development`), `build-vue2` (today's nvm build with `NODE_OPTIONS=--openssl-legacy-provider` moved in), `build-vue3` (no nvm, no legacy provider, `yarn install --frozen-lockfile --ignore-scripts`, `NODE_ENV=production yarn build && yarn test:contract`), and the nginx runtime with `COPY --from=build-vue2` / `--from=build-vue3`, plus `RUN nginx -t && test -f ... html/index.html && test -f ... html-next/index.html` before `USER nginx`.
- `vue/.dockerignore`: `**/node_modules`, `**/dist`.
- `map $cookie_thx_console $console_root { default /usr/share/nginx/html; "next" /usr/share/nginx/html-next; }` above the first `server {` in `vue/default.conf`, `src/default.conf` and the parent snapshot; `location /` root is `$console_root`; `location = /50x.html` keeps its fixed root; no per-location `add_header`.
- `tests/unit/dockerfile.cjs` (wired into `test:unit`, plus `test:dockerfile`) and `scripts/verify-dark-delivery.sh`.

## Task commits

| Task | Commit | Scope |
| ---- | ------ | ----- |
| 1+2 (freeze scope) | `31dfb27` | `vue/Dockerfile`, `vue/default.conf`, `vue/.dockerignore`; carries `Vue2-Freeze: parity-fix dual-dist delivery skeleton, Vue 2 output unchanged` |
| 2 (non-freeze) | `14300f4` | `src/default.conf` |
| 1+3 (non-freeze) | `3130d9b` | `vue/next/tests/unit/dockerfile.cjs`, `vue/next/package.json`, `vue/next/scripts/verify-dark-delivery.sh` |
| parent snapshot | not committed | `../../.planning/runbooks/swarm-configs/console-default.conf.prod` lives in the parent repo; orchestrator commits it there |

## Verification (built image, standalone, no live service)

- `docker build -f vue/Dockerfile --build-arg VUE_APP_BUILD_HASH=abcdef0 -t thx-dual-test vue`: success (about 11m45s cold, no token build args). Inside `build-vue3`: `OK: 0 source-contract violations`, `dist-contract OK: 1 js files, hash=abcdef0 env=development year=2026`, CSP dist gate green.
- `bash vue/next/scripts/verify-dark-delivery.sh` exit 0:
  - both `index.html` present in the image
  - no cookie serves Vue 2 (`/js/` layout); `thx_console=next` serves Vue 3 (`/assets/` layout); `thx_console=foo` falls back to Vue 2
  - build hash `abcdef0` found in Vue 2 `/js/chunk-vendors.js` and Vue 3 `/assets/index-Bq5ljyim.js`
  - CSP and HSTS present on both responses
  - `nginx -t` passes for `vue/default.conf` and `src/default.conf` on a bare `nginx:1.31.10-alpine` (no `html-next`)
  - legacy-shaped container: default 200, cookie path 404 (tolerated)
- `node vue/next/tests/unit/dockerfile.cjs` and `yarn test:unit` in `vue/next`: green.
- Parent `node scripts/check-console-headers.js`: `HEADER-PARITY OK files=4`; `node --test spec/node/ConsoleHeaderParity.test.js`: 16/16 pass.
- Freeze guard `check-vue2-freeze.cjs --strict`: the only failing commit is the pre-existing `3e14242`; the Phase 2 commit `31dfb27` carries its trailer.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] In-image `nginx -t` broke container start**
- **Found during:** Task 3 (first run of verify-dark-delivery.sh)
- **Issue:** `nginx -t` run as root creates `/tmp/nginx.pid` root-owned; the master running as `nginx` then failed with `open() "/tmp/nginx.pid" failed (13: Permission denied)` and the container exited 1.
- **Fix:** append `&& rm -f /tmp/nginx.pid` to the in-image `nginx -t` RUN (no other root-owned leftovers found under `/tmp`, `/var/cache/nginx`, `/var/log/nginx`, `/run`).
- **Files modified:** `vue/Dockerfile`
- **Commit:** `31dfb27`

**2. [Process] Dockerfile edits bust the Vue 2 layer cache**
- `COPY . .` in `build-vue2` includes the Dockerfile itself, so any Dockerfile edit re-runs the 11 minute Vue 2 build. Not a defect; relevant to the 02-04 CI time budget.

## Known Stubs

None.

## Threat Flags

None. The map output is a fixed two-literal allow-list (T-02-06); no per-location `add_header` (T-02-05); `--ignore-scripts` on the Vue 3 install (T-02-SC).

## Operator items (surfaced, not actioned)

- **D-08 / ROADMAP wording mismatch:** ROADMAP criterion 5 says "gluster edit #1 happens here" and "on the real URL"; the operator deferred the live write to Phase 8 and reinterpreted criterion 5 as "proven on the built image, standalone". This plan followed CONTEXT; `.planning/ROADMAP.md` was NOT edited.
- **Unpushed `3e14242`** (`fix(nginx2root): bump nginx 1.31.9 -> 1.31.10-alpine`, touches `vue/Dockerfile`, no trailer): history untouched. `.husky/pre-push` runs `check-vue2-freeze.cjs --strict`, which stays red until the operator rewords it or extends the guard pathspec, so 02-04's push is blocked until then.
- **Parent snapshot** `console-default.conf.prod` is edited in the working tree of the parent repo and still needs a parent-repo commit.
- Pre-existing Docker build lint warnings (`SecretsUsedInArgOrEnv` for the Rollbar token ARG/ENV names, `ExposeInvalidFormat` for `7440:80`) are unchanged; the ARG/ENV name list was not touched.

## Self-Check: PASSED

Files present: `vue/Dockerfile`, `vue/.dockerignore`, `vue/default.conf`, `src/default.conf`, `vue/next/tests/unit/dockerfile.cjs`, `vue/next/scripts/verify-dark-delivery.sh`, parent snapshot. Commits `31dfb27`, `14300f4`, `3130d9b` are ancestors of HEAD.
