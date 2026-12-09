---
phase: 03-shell-auth-ui-primitive-layer
plan: 02
subsystem: infra
tags: [vue3, env, hostnames, jwt, cypress, oracle, assets]
status: complete

requires:
  - phase: 03-shell-auth-ui-primitive-layer
    provides: "03-01 frozen core copies, resolver wiring, exact deps incl. @cypress/grep and cypress 16.3.0"
provides:
  - "src/env.js four more named reads (apiHostname, consoleHostname, landingHostname, rollbarAccessToken)"
  - "src/hostnames.js: pure computeHostnames, fixUrlProtocol, installHostnames (replaces the Vue 2 mixin)"
  - "src/lib/jwt.js: decode-only atob helper replacing vue-jwt-decode (F9)"
  - "Vue 3 Cypress oracle wrapper (cypress.config.js, support/e2e.js, scripts/run-oracle.sh) and dedicated CI job oracle_vue_next"
  - "Login logo, default avatar and flaticon/icomoon/font-awesome copied byte-identical; glyphicons dropped"
affects: [03-03, 03-04, 03-05, 03-06, 03-07, 03-08, 03-09]

actuals:
  tokens: 2900
  tasks: 3
  commits: 3
plan_head_before: c2754e684f41905e42d2326928f96c207ad644d1
plan_head_after: 611faa7ee5802e2d882ed2724ad971b14a568fd5

tech-stack:
  added: []
  patterns:
    - "pure function + Node assert unit test for boot primitives (no env import)"
    - "$hostnames as a frozen app.config.globalProperties entry, not a per-instance write"
    - "ESM Cypress wrapper that imports the frozen shared support and specs"

key-files:
  created:
    - vue/next/src/hostnames.js
    - vue/next/src/lib/jwt.js
    - vue/next/tests/unit/hostnames.mjs
    - vue/next/tests/unit/jwt.mjs
    - vue/next/cypress.config.js
    - vue/next/cypress/support/e2e.js
    - vue/next/scripts/run-oracle.sh
    - vue/next/public/assets/thinx/img/logo_white_200.png
    - vue/next/src/assets/thinx/default_avatar_sm.png
    - vue/next/src/fonts/ (flaticon, icomoon, font-awesome; 14 files)
  modified:
    - vue/next/src/env.js
    - vue/next/package.json
    - .circleci/config.yml

key-decisions:
  - "CI job is named oracle_vue_next (not test_vue_next_*) so the test_vue_next reference count stays at 2, as the acceptance criterion requires."
  - "The CI stage passes with a notice while cypress/integration has no Vue 3 specs, so it cannot go red before 03-03 adds the first one."
  - "The wrapper config duplicates the frozen config's setupNodeEvents expose block (10 lines) instead of importing the CJS frozen config, avoiding a cross-tree require('cypress') resolution."

requirements-completed: [AUTH-01, AUTH-03]

duration: ~25min
completed: 2026-12-09
---

# Phase 3 Plan 02: env/hostnames/JWT primitives and Cypress oracle harness Summary

**Four named env reads, a pure `computeHostnames`, a 10-line plain-`atob` JWT helper replacing `vue-jwt-decode`, an ESM Cypress wrapper reusing the frozen warn hook and shared specs, and the static assets/fonts, all behind Node unit gates with `env.js` still the only `import.meta.env` reader.**

## What was built

- **env.js** gains `apiHostname`, `consoleHostname`, `landingHostname`, `rollbarAccessToken`, each a `String(import.meta.env.VUE_APP_X || '')` on its own line. A repo-wide grep confirms no other `src` file contains `import.meta.env` (the `hostnames.js` header comment was reworded to avoid even the literal text, since the test asserts that).
- **hostnames.js**: `computeHostnames({api, console, landing}, origin)` returns a frozen `{API, CONSOLE, LANDING}`. `API` is `(api || origin)` minus one trailing slash plus `/api/v2` and is never protocol-fixed; `CONSOLE`/`LANDING` go through the verbatim-ported `fixUrlProtocol`. `installHostnames(app, h)` sets `app.config.globalProperties.$hostnames`. It has no imports.
- **jwt.js**: `decode()` returns `null` for non-string or fewer-than-two-segment input, otherwise merges `JSON.parse(atob(seg0))` and `JSON.parse(atob(seg1))`. Plain `atob`, throws only inside `JSON.parse`, no logging.
- **Cypress oracle**: `vue/next/cypress.config.js` (ESM; baseUrl `http://127.0.0.1:3000`, specPattern for Vue 3 specs plus `../cypress/integration`, `@cypress/grep` plugin, same `expose` booleans as the frozen config). `cypress/support/e2e.js` imports the frozen `vue/cypress/support/e2e` (commands, session, api-stubs, fail-on-`[Vue warn]` hook) and registers grep. `scripts/run-oracle.sh` starts Vite with an empty `VUE_APP_API_HOSTNAME`, waits on the port, runs `cypress run --config baseUrl=...`, and always tears Vite down.
- **CI**: new job `oracle_vue_next` + workflow entry "Vue 3 Cypress oracle". It installs with `--ignore-scripts`, then fetches only the Cypress binary via `cypress install`. `test_vue` and `test_vue_next` are unchanged.
- **Assets**: logo, default avatar, and three icon-font families copied (`cmp`/`diff -r` identical); `glyphicons` absent.

## Task ledger

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | env.js named reads + pure hostnames.js (tdd) | d7b0d18 |
| 2 | JWT decode helper + asset/font copy (tdd) | 1b29840 |
| 3 | Cypress wrapper, support, run-oracle.sh, dedicated CI stage | 611faa7 |

## must_haves outcomes

- env.js four named reads, sole reader: PASS (`grep -rln 'import.meta.env' vue/next/src` lists only env.js).
- hostnames pure + parity (API unfixed, CONSOLE/LANDING fixed, origin fallback, trailing slash, `/api/v2`): PASS, `node tests/unit/hostnames.mjs`.
- jwt semantics (null cases, JSON.parse throw, btoa-forged token, no `console.`): PASS, `node tests/unit/jwt.mjs`; `grep -ci 'console\.' src/lib/jwt.js` = 0.
- Cypress wrapper loads and exports a default (`node --input-type=module -e import(...)` exit 0); `127.0.0.1:3000` present; `grep -c grep` on support = 1; `run-oracle.sh` executable.
- Assets/fonts copied, glyphicons absent: PASS.
- Vue 3 oracle not added to `test_vue_next`: PASS; `grep -c test_vue_next .circleci/config.yml` is 2 before and after.
- Full gate set after the plan: `yarn test:unit` green (hostnames and jwt wired in; drift-guard 13/13 byte-identical, source-contract 0 violations, csp, pins, vite-config, dockerfile); `NODE_ENV=production yarn build` + `yarn test:contract` (dist-contract OK); `vue/scripts/check-vue2-freeze.cjs` OK.

## Deviations from Plan

### Items not done (handed to their owning plan)

**1. SCSS silence list not added in this plan.** The orchestrator handoff listed it for 03-02, but the 03-02 plan neither lists `vite.config.js` in `files_modified` nor has a task for it, and 03-01 states it "lands with the theme in a later plan". 03-04 Task 2 owns it (`css.preprocessorOptions.scss.silenceDeprecations`, the five categories, plus the `vite-config.mjs` assertion and `theme-compile.mjs` zero-other-warnings gate). Adding it here, with no theme to exercise it, would have been unverifiable and would collide with 03-04's edit. 03-04 must still add it.

### Auto-fixed Issues

**2. [Rule 3 - Blocking] Commitlint rejected two commit messages** (body line over 100 characters; "Vue 3" at the start of a subject read as start-case). Reworded and recommitted; no code change.

**3. [Rule 1 - Bug, test only] My first hostnames.mjs draft had a malformed trailing-slash assertion.** Fixed before the first commit.

### Environment note

My one local oracle smoke call included a forbidden `export -n`; the auto-mode classifier denied it and nothing ran. I removed it and re-ran without it. No environment was dumped.

## Verification not possible locally

- The Cypress 16.3.0 binary is not in the workstation cache (`~/Library/Caches/Cypress` has only 9.7.0), so no spec was executed through the wrapper. What was proven locally: the ESM config imports, `run-oracle.sh` passes `bash -n`, and a live run started Vite on 127.0.0.1:3000, got past the port wait, reached the `cypress run` step (failed only on the missing binary) and closed the port on exit. The bundling of the frozen support through `vue/next/cypress/support/e2e.js` and `@cypress/grep` registration are first proven by 03-03's session spec in the CI stage or via `bash vue/scripts/ci-image-run.sh`.

## Known Stubs

None.

## Threat Flags

None. T-03-02 (env named reads, sole-reader grep gate, dist-contract) and T-03-03 (jwt never logs, decode-only) mitigations are in place and asserted.

## Notes for wave 3 (03-03 boot tracer)

- Call `computeHostnames({ api: apiHostname, console: consoleHostname, landing: landingHostname }, window.location.origin)` and `installHostnames(app, result)`; `core/api.js` is frozen and appends `/api/v2` itself, so pass it the raw `apiHostname`.
- Import `decode` from `src/lib/jwt.js`; wrap in try/catch.
- Login logo is served from `public` at `/assets/thinx/img/logo_white_200.png`; load the avatar with `new URL('../assets/thinx/default_avatar_sm.png', import.meta.url).href`.
- Put the first Vue 3 spec in `vue/next/cypress/integration/*.spec.js`; the CI stage starts running automatically once one exists. The frozen shared specs run with `--spec '../cypress/integration/<name>.spec.js'`.
- The icon fonts are copied but not yet imported by any stylesheet; 03-04's theme wires them.

## Self-Check: PASSED

- Files present: hostnames.js, jwt.js, both unit tests, cypress.config.js, cypress/support/e2e.js, run-oracle.sh (executable), logo, avatar, three font dirs; `glyphicons` absent.
- Commits d7b0d18, 1b29840, 611faa7 are ancestors of HEAD; `git rev-list --count c2754e6..HEAD` = 3 before this summary commit.
