---
phase: 03-shell-auth-ui-primitive-layer
plan: 03
subsystem: auth
tags: [vue3, router, pinia, boot, session, rollbar, tracer, cypress]
status: complete

requires:
  - phase: 03-shell-auth-ui-primitive-layer
    provides: "03-01 frozen core copies + resolver wiring; 03-02 env/hostnames/jwt primitives and the Cypress oracle wrapper"
provides:
  - "Vue 3 boot end to end: main.js order, hash router with verbatim guards and a single PUBLIC_PATHS, isReady-gated App.created"
  - "Pinia auth, profile and layout stores (mechanical Vuex port); $api injected by a Pinia plugin"
  - "PagePlaceholder route component (no API call, .page-title = route name)"
  - "Hand-written Rollbar plugin + pure config module (OBS-01) with the verbatim scrub contract"
  - "session.spec.js (19 tests) run through the Vue 3 oracle; boot-contract.mjs, stores.mjs, rollbar-config.mjs unit gates"
affects: [03-04, 03-05, 03-06, 03-07, 03-08, 03-09]

actuals:
  tokens: 15000
  tasks: 3
  commits: 5
plan_head_before: 022f8767c92194461e75f5e02bd9ee79f166b49e
plan_head_after: ec176d4b9fb0ba3a46548d06a0b312401f8b0782

tech-stack:
  added: []
  patterns:
    - "Pinia plugin injects the frozen Api as store.$api (markRaw); actions use this.$api and lazy cross-store calls"
    - "shared pinia instance module (src/pinia.js) so router.js and main.js avoid a circular import"
    - "plugin factory with an injected constructor so the Rollbar plugin is unit-testable in Node"
    - "oracle spec reaches stores through app.__vue_app__.config.globalProperties.$pinia._s (dev build)"

key-files:
  created:
    - vue/next/src/pinia.js
    - vue/next/src/stores/auth.js
    - vue/next/src/stores/profile.js
    - vue/next/src/stores/layout.js
    - vue/next/src/pages/_placeholder/PagePlaceholder.vue
    - vue/next/src/plugins/rollbar.js
    - vue/next/src/plugins/rollbar-config.js
    - vue/next/cypress/integration/session.spec.js
    - vue/next/tests/unit/boot-contract.mjs
    - vue/next/tests/unit/stores.mjs
    - vue/next/tests/unit/rollbar-config.mjs
  modified:
    - vue/next/src/main.js
    - vue/next/src/router.js
    - vue/next/src/App.vue
    - vue/next/cypress.config.js
    - vue/next/package.json

key-decisions:
  - "pinia lives in src/pinia.js (createPinia only); main.js adds the $api plugin and installs it, router.js passes the same instance to useAuthStore(pinia). Avoids a main.js <-> router.js cycle."
  - "Relative redirect in the history child route is absolute (/app/history/audit): vue-router 4 resolves a relative redirect against the CURRENT route, which is wrong on a cold load."
  - "main.js exposes a frozen $build global (hash, year, environment, mode) so the Phase-2 dist-contract literals survive now that the skeleton page no longer prints them."
  - "createRollbarPlugin(RollbarCtor) lives in rollbar-config.js (no imports); rollbar.js binds it to the package. The plugin logic is testable without the package."

requirements-completed: [AUTH-02, AUTH-03, OBS-01]

duration: ~1h45
completed: 2026-12-09
---

# Phase 3 Plan 03: Boot tracer (router + Pinia session + Rollbar) Summary

**The Vue 3 shell boots end to end through the verbatim hash-router guard and a Pinia auth store to a placeholder dashboard, preserving the two-`/session/token`-post boot contract (proven by a 19-test Cypress oracle spec), with memory-only tokens, a fail-closed admin guard and a hand-written Rollbar plugin carrying the verbatim scrub contract.**

## What was built

- **main.js** boot order: `new Api(apiHostname)` (raw hostname; the frozen core appends `/api/v2`), `pinia.use` $api plugin, `$hostnames` global via `computeHostnames`/`installHostnames`, `app.use(pinia)`, `createBootstrap()`, `rollbarPlugin`, `app.use(router)` last, `app.mount('#app')`. The mount is never gated on `isReady()`.
- **router.js**: `createWebHashHistory()`, the full Vue 2 route table on `PagePlaceholder` (parents render `RouterView`), the `/:pathMatch(.*)*` catch-all `RootError`, `export const PUBLIC_PATHS` (the only definition under `src/`), `ADMIN_PATHS`, the guard ported verbatim, `isAdminSession()` failing closed. Stores are called inside the guard with the pinia instance.
- **App.vue**: Options API, `<BApp><router-view/></BApp>`, `created()` awaits `router.isReady()`, reads the confirmed path, hydrates (`forcePrime` on `/oauth-return`), redirects to `/login` or `/app/dashboard`. Imports `PUBLIC_PATHS` from `router.js`.
- **stores**: `auth` (mutations folded into actions, module-private `expiryTimerId`/`hydratePromise`, profile reset only in `logout`), `profile` (`{}` sentinel, network-error-only throw, `refreshed:false` follow-up), `layout` (`sidebarClose: true`, `sidebarActiveElement: null`, `sidebarStatic` left undefined).
- **Rollbar**: `rollbar-config.js` holds `TOKEN_GUARD = /^[0-9a-f]{32,}$/i`, the 8 `SCRUB_FIELDS`, `buildRollbarConfig`, and `createRollbarPlugin`. Disabled path warns, sets `$rollbar = null`, installs no handler. Enabled path sets `$rollbar`, `provide('rollbar')` and `app.config.errorHandler`.

## Task ledger

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | End-to-end boot tracer (router, auth store, App, placeholder, session spec, boot-contract) | 9e3c9d3 |
| 2 | Profile and layout stores: RED spec | 8f0da83 |
| 2 | Profile and layout stores: GREEN (layout store, spec wired) | 51168ab |
| 3 | Rollbar config + plugin: RED spec | f0cdbfe |
| 3 | Rollbar config + plugin: GREEN (plugin, main.js wiring) | ec176d4 |

## Verification evidence

**Boot contract (the tracer gate), Cypress 16.3.0 through `scripts/run-oracle.sh` in the CI image (`thinxcloud/console-build-env:vue`, Node 24):** `session.spec.js` 19/19 passing, run after Task 1 and again after Task 3 (rollbar wired in), with the fail-on-`[Vue warn]` hook active.

- logged-out cold load of `/#/app/history`: lands on `#/login`, `/session/token` posted exactly twice (asserted `@sessionTokenPost.all` length 2 after a settle);
- logged-out `/#/login`: exactly 1 post, stays; `/#/oauth-return` is not bounced to `/login`;
- authed `/#/app/dashboard`: one token exchange, `.page-title` "Dashboard"; authed `/#/` redirects to `#/app/dashboard`; `/app/history` redirects to `/app/history/audit`; unknown authed path renders `RootError`; reload re-hydrates (2 exchanges across load + reload);
- memory-only: no token key and no token value in `localStorage`, `sessionStorage` or `document.cookie`; the token is in the auth store; stale legacy keys are scrubbed;
- logout resets the profile to `{}` and drops the token; token expiry tears down the session and does NOT blank the admin profile; an identity switch forces a second profile read for the admin guard;
- admin guard fails closed on a 500, on `{}`, on a network error and for a non-admin (all land on `#/app/dashboard`); an admin passes after one read; a logged-out admin deep link reaches `/login` without a profile read.

Frozen shared specs run through the same wrapper: `deep-link.spec.js` "logged-out" tests (history and admin/users) pass on Vue 3, and `auth-extras.spec.js` "access token expires (AUTH-03)" passes. Their other tests need the real pages (later plans) and fail as expected; they are not part of this plan's gate.

**Rollbar redaction (OBS-01):** `node tests/unit/rollbar-config.mjs` passes: guard matches 32-hex and 96-hex, rejects 31-hex; exactly 8 fields; no `overwriteScrubFields`; flags, `environment`/`code_version`, `source_map_enabled:false`; disabled path `$rollbar = null`, no handler, no constructor call; enabled path reports `{ vueInfo, component }`. It also runs Rollbar 4.2.1's own `scrub()` over the library's browser defaults plus our 8 fields on a payload carrying `jwt`, `api_key`, `apikey`, `owner_api_key`, `authorization`, `refresh_token`, `session_key`, `token` (including a nested one and `?token=`/`jwt=` query strings): every value is redacted, near-misses (`harmless`, `page=2`, `keep=1`, `username`) survive, and the negative control (no relevant fields) leaks. Secrets are runtime-built; no 32-hex literal exists in the test. The browser-level SPIKE-02 oracle rebuild stays in 03-05.

**Gates (all green after the final task):** `yarn test:unit` (build-env, source-contract selftest, pins, vite-config, hostnames, jwt, boot-contract, stores, rollbar-config, ignore-amcharts, dockerfile, csp, drift-guard 13/13 byte-identical), `NODE_ENV=production yarn build`, `yarn test:contract` (source-contract 0 violations, dist-contract OK, csp dist), `vue/scripts/check-vue2-constructs.cjs` (0 constructs, enforcing). Plan greps: one `PUBLIC_PATHS =` in `src/`, one `createWebHashHistory`, `overwriteScrubFields` 0, token guard 1.

## must_haves outcomes

- Two session-token posts on a logged-out cold load, then `/login`; authed load reaches `/app/dashboard`: PASS (oracle).
- Mount first, `await router.isReady()` in `App.created`: PASS (boot-contract + oracle).
- `PUBLIC_PATHS` exported once, imported by `App.vue`; hash history, verbatim guards, catch-all: PASS.
- Session parity (memory-only, reload re-hydrate, `clearSession` chokepoint, profile reset in `logout` not `clearSession`, admin fail-closed): PASS (oracle + boot-contract assertion that `clearSession` has no `saveProfile`).
- Rollbar plugin with verbatim guard/fields/flags, `$rollbar = null` when disabled: PASS (unit).

## Deviations from Plan

**1. [Rule 3 - Blocking] Oracle wrapper had no `fixturesFolder`.** `cy.stubThinxApi` names fixtures like `api/profile.json`; they live in `vue/cypress/fixtures`, not `vue/next/cypress/fixtures`. Added `fixturesFolder: '../cypress/fixtures'` to `vue/next/cypress.config.js` (03-02 file). Commit 9e3c9d3.

**2. [Rule 3 - Blocking] Dist contract went red after the skeleton page was replaced.** The Phase-2 gate requires `thx-mode:prod` and the build hash/year/environment literals in the bundle; the old `App.vue` was their only consumer. `main.js` now sets a frozen `$build` global (hash, year, environment, mode). Rollbar's `environment`/`codeVersion` also reference two of them. Commit 9e3c9d3.

**3. [Rule 1 - Bug avoided] Relative history redirect.** Vue 2's `{ path: '', redirect: 'audit' }` resolves against the current route in vue-router 4, so a cold load would redirect to `/audit`. Used the absolute `/app/history/audit`.

**4. Structure: `src/pinia.js` added** (plan did not list it) so `router.js` can pass the pinia instance without importing `main.js`. `main.js` therefore imports the instance instead of calling `createPinia()` itself; the plugin and `app.use(pinia)` are still in `main.js` in the planned order.

**5. Task order and files.** To keep every commit buildable, `profile.js` (needed by the auth store's `logout` and the admin guard) was committed with Task 1 rather than Task 2. Task 2 then added `layout.js` and the store spec, with a RED spec commit first; Task 3 likewise had a RED spec commit. The tracer gate (session oracle) ran after Task 1 and passed before Tasks 2 and 3 expanded. `createRollbarPlugin` is in `rollbar-config.js` rather than only `rollbar.js` (key decision above).

**6. Plan verify command.** `bash scripts/run-oracle.sh session` is not a valid Cypress invocation; the gate was run as `bash scripts/run-oracle.sh --spec cypress/integration/session.spec.js --config video=false`.

**7. Test-only fix.** My first two logout/expiry tests read the profile store before anything had created it (stores are created on first use); they now enter through the admin route so the guard creates and fills it.

## Environment notes

- Cypress 16.3.0 is not in the workstation cache, so the oracle ran inside the CI image with the repo mounted read-only, a container-local copy, `yarn install --frozen-lockfile --ignore-scripts` and `cypress install` (the same steps as the `oracle_vue_next` CI job). The helper script is in the session scratchpad only, not committed. This also closes 03-02's "Verification not possible locally" item: the wrapper config, the frozen support bundle (shared commands and Vue-warn hook) and `@cypress/grep` registration all load and run.
- `@cypress/grep` filtering did not take effect through `--env grep=` or an exported `CYPRESS_grep` in the container, so the frozen specs ran whole; only their relevant tests are cited above. Not investigated further.
- No environment was dumped; no real token was used (the build has an empty Rollbar token, so the plugin ran its disabled path in the oracle).

## Known Stubs

All route components are `PagePlaceholder` by plan (real pages and the Layout shell land in 03-04..03-09 and Phases 5-7). `/app` and `/app/history` render a bare `RouterView` until the Layout replaces them. No data flows to any UI.

## Threat Flags

None. T-03-04 (memory-only token, asserted by the oracle), T-03-05 (the frozen CSRF prime/retry path is unchanged), T-03-06 (admin guard fails closed, logout resets the profile) and T-03-07 (scrub contract unit-tested incl. the library's own `scrub()`) mitigations are in place.

## Notes for wave 4 (03-04, BS5.3 theme port)

- 03-04 still owns the SCSS silence list in `vite.config.js` (`css.preprocessorOptions.scss.silenceDeprecations`) that 03-02 deferred, plus its `vite-config.mjs` assertion.
- `main.js` has no theme import yet; add it above `app.use(...)`. `installUi` (03-05) goes after the Rollbar plugin and before the router (research diagram step 6).
- `App.vue` currently has no `<style>`; Vue 2's `<style src="./styles/theme.scss">` layering (Pitfall 15) is yours to reinstate.
- The oracle runs fine in the CI image: `bash scripts/run-oracle.sh --spec cypress/integration/<name>.spec.js --config video=false`; the placeholder `.page-title` is an `h1`.
- `$build` on `globalProperties` is a stopgap for the dist contract; once AppFooter (03-08) reads `buildHash`/`buildYear` and something references `MODE_MARKER`, it can go (do not remove it before then, the dist contract fails).

## Self-Check: PASSED

- Files present: pinia.js, stores/{auth,profile,layout}.js, PagePlaceholder.vue, plugins/{rollbar,rollbar-config}.js, session.spec.js, boot-contract.mjs, stores.mjs, rollbar-config.mjs; `router.js`, `App.vue`, `main.js` rewritten.
- Commits 9e3c9d3, 8f0da83, 51168ab, f0cdbfe, ec176d4 are ancestors of HEAD; `git rev-list --count 022f876..HEAD` = 5 before this summary commit.
