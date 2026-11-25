# Project Research Summary

**Project:** THiNX console, milestone v2.0 (Vue 2.6 to Vue 3.5 migration at functional parity)
**Domain:** Operational IoT device-management SPA; strangler rebuild (Approach C) on Vite, Bootstrap 5.3 and Pinia
**Researched:** 2026-11-25
**Confidence:** HIGH for versions, repo facts and the cutover mechanism. MEDIUM for bootstrap-vue-next runtime behaviour and Rollbar 2.x to 4.x scrub parity. Both are spike items.

Detail lives in `STACK.md`, `FEATURES.md`, `ARCHITECTURE.md` and `PITFALLS.md` in this directory.

## Executive Summary

This is a rewrite-at-parity of an 8.4k-LOC Options-API SPA (about 41 SFCs, 17 Vuex modules, about 400 `b-*` usages). It is not a feature milestone. The decided shape is a clean Vue 3.5 app built beside the frozen Vue 2 app, with no `@vue/compat`. The stack is Vite 8, Pinia, vue-router 4 in hash mode, Bootstrap 5.3 and bootstrap-vue-next. Framework-agnostic code (`core/api.js`, `utils/*`, `config.js`, store logic) is copied verbatim. Pages are ported, not redesigned. The Vue 2 tests and Cypress suite are the parity oracle.

All four research agents reached three conclusions independently, and each corrects the approved design doc:

1. **Scope is smaller than the design doc says.** Map (amCharts 4), Calendar (v-calendar), Sparklines (apexcharts), AreaChart and animated-number-vue are imported nowhere. `layoutMixin` has zero consumers. The only live chart is `CheckinsTimeline` (chart.js 2 to 4). The only live editor is `TransformerEditor` (CodeMirror). Delete the dead code. Do not port it.
2. **Three libraries named in the design doc are wrong.** `@rollbar/vue` does not exist. `vue-toastification` v3 does not exist. `vue-codemirror` 6 is stale (2022).
3. **Route-group strangling in nginx is impossible.** The router is hash-based, so nginx only ever sees `GET /`. OAuth return and password-reset links are hard-coded as `/#/...`. The only viable cutover is a whole-app swap: a cookie-gated nginx `map` over a dual-dist image.

The main risks, in order, are:

- The modal/confirm adapter (`$bvModal`, `msgBoxConfirm`, confirm-on-leave outside `setup()`).
- Silent Vue 2 to Vue 3 constructs that compile cleanly and misbehave at runtime.
- The build-env contract (`NODE_ENV=development` is pinned in the Dockerfile and Vite honours it).
- The Vue-2-shaped test harness.
- Rollbar scrub parity across two majors.
- CSP lockstep across four files, where production reads a gluster bind-mount and not the image copy.

Mitigation is front-loaded: spikes and dead-code deletion first, the delivery skeleton shipped dark second, and one wrapper layer (`useConfirm`, `AppModal`, `notify`, alert/tabs/checkbox contracts) before any page port.

## Key Findings

### Recommended Stack

Pins are exact versions published on or before 2026-11-11 (at least 14 days old), read from the npm registry on 2026-11-25. The Node floor is **22.13** (ESLint 10). Prod nvm Node 22.15 and base-image Node 24 both satisfy every pin. Do not use Node 20. `NODE_OPTIONS=--openssl-legacy-provider` and the global `@vue/cli-service` install can go in the Vue 3 stage.

| Package | Pin | Replaces |
|---|---|---|
| vue | 3.5.45 | vue 2.6.14, vue-template-compiler (3.5.46 and 3.6 skipped) |
| vite | 8.3.7 | @vue/cli-service 5, webpack, babel, sass-loader 7 (fallback: 7.3.8) |
| @vitejs/plugin-vue | 6.0.10 | vue-loader |
| pinia | 4.1.0 | vuex 3.6.2 |
| @vue/devtools-api | 8.2.1 | n/a; Pinia 4 hard peer, install explicitly under yarn classic |
| vue-router | 4.6.4 | vue-router 3.5.1 (5.x is a later drop-in) |
| bootstrap-vue-next | 1.2.4 | bootstrap-vue 2.21.2 |
| bootstrap | 5.3.8 | bootstrap 4.6 (CSS/SCSS only; no Bootstrap JS, no Popper) |
| unplugin-vue-components | 32.1.0 | `Vue.use(BootstrapVue)` (BootstrapVueNextResolver) |
| chart.js / vue-chartjs | 4.6.1 / 5.3.4 | chart.js 2.9.4 / vue-chartjs 3.5.1 |
| codemirror, @codemirror/lang-javascript, theme-one-dark | 6.0.2, 6.2.5, 6.1.3 | codemirror 5 |
| @codemirror/state / @codemirror/view | 6.7.6 / 6.43.15 | pin explicitly and `resolve.dedupe` |
| dayjs (relativeTime plugin) | 1.11.23 | moment 2.31, vue-moment |
| rollbar | 4.2.0 | vue-rollbar 1.0.0 (wraps rollbar 2.x) |
| jwt-decode | 4.0.0 | vue-jwt-decode |
| sass | 1.107.1 | sass 1.49 (set `silenceDeprecations` and `quietDeps`) |
| cypress | 16.2.1 | cypress 9.5.4 |
| eslint / eslint-plugin-vue / vue-eslint-parser | 10.14.0 / 10.12.0 / 10.4.1 | eslint 8 with the flat-config hack |
| prettier | 3.9.10 | prettier 2.5 |
| vitest + @vue/test-utils | 5.1.0 + 2.5.1 | new; port logic tests here |

**Design-doc corrections (agreed by all agents):**

- **(a) `@rollbar/vue` does not exist** (npm 404). Use plain `rollbar` 4.x plus a hand-written Vue 3 plugin. It sets `app.config.errorHandler`, calls `app.provide('rollbar', ...)` and sets `globalProperties.$rollbar`. It carries over verbatim:
  - the `/^[0-9a-f]{32,}$/i` token guard (never pin the length)
  - the 8-entry `scrubFields`
  - `scrubTelemetryInputs: true`
  - `captureUncaught`, `captureUnhandledRejections`
  - `payload.environment`, `code_version`
  - `source_map_enabled: false`
- **(b) `vue-toastification` v3 does not exist** (latest 1.7.14 is Vue 2; the Vue 3 line is stuck at `2.0.0-rc.5`). Use bootstrap-vue-next `useToast()` behind one `notify()` helper. There are about 5 to 6 `$toasted` call sites, with a 10 s default and 2 s for copy confirmations.
- **(c) `vue-codemirror` 6.1.1 is stale** (2022). Write a hand-rolled `CodeEditor.vue` of about 40 lines wrapping `EditorView`:
  - `v-model` through an update listener
  - dirty only on user transactions (`tr.isUserEvent`), not on the programmatic load
  - `indentWithTab`, `indentUnit` of 2 spaces
  - a small `EditorView.theme` (there is no first-party material theme)
  - note `EditorView.cspNonce` for any future SEC-CSP-05

**Other stack facts that change decisions:**

- Dropped on licence grounds: apexcharts 5.3 and later is not MIT, and `vue3-apexcharts` needs 5.10 or later. amCharts 5 is attribution/commercial. v-calendar `latest` is still 2.x. All of this is dead code anyway.
- Crisp chat stays `disabled: true`. Delete the plugin and dependency, and keep `*.crisp.chat` in the CSP. Revisit with `crisp-sdk-web` 1.2.1 only if the product decision changes.
- `bootstrap-vue-next` 1.x has no global registration. Use the resolver, and spike whether it maps kebab-case `<b-*>` tags. If not, run a PascalCase codemod. `<BApp>` or `createBootstrap()` is mandatory, and `useToast`/`useModal` cannot be called in the component that renders `<BApp>`.
- Version-skew flag: STACK pins 1.2.4 under the 14-day rule. PITFALLS inspected the 1.3.0 tarball (published 2026-11-24). The roadmap should pin **1.2.4** and let spike 1 confirm component completeness. Bump to 1.3.0 or later only after the 14-day age passes and the parity suite is green. Pin exact, never a caret. 1.2.3, 1.2.4 and 1.2.5 changed show/hide, orchestrator and build behaviour.
- Pinia flag: Pinia 4 is ESM-only with a hard `@vue/devtools-api` peer, and the build uses yarn classic. Pin `pinia@4.1.0` plus the explicit peer, verified in the real Docker install. Fallback is `pinia@3.0.4`.
- Repo layout flag: STACK suggests a `vue3/` sibling. ARCHITECTURE argues for nested `vue/next/`. **Choose `vue/next/`.** The CI Docker context is `services/console/vue`, so nesting keeps the parent-repo CI paths unchanged and lets one image carry both dists. It needs its own `package.json` and a tracked `yarn.lock`.

### Expected Features

This milestone has no new features. "Features" means the capability areas that must be re-verified at parity.

**Must have (table stakes, all re-verified):**
- **LOAD-BEARING**
  - Session, auth and CSRF core (memory-only tokens, cookie hydrate, XSRF prime and retry, `clearSession` chokepoint, profile reset on identity switch).
  - App bootstrap, router and guards (hash routing, admin gate that fails closed, deep links).
  - Devices list (bulk revoke/transfer).
  - Device detail (937 LOC, densest `b-*` usage).
  - Transformers and editor.
  - History (state in the URL).
  - Build-log dialog.
  - Admin and impersonation.
- **MECHANICAL**
  - Shell and navigation.
  - Simple CRUD pages (Apikeys, Repositories, Rsakeys, Enviros, Channels).
  - Profile.
  - Dashboard (apart from the chart).
  - Feedback primitives (toasts, alerts, tooltips, breadcrumbs).
- **LOAD-BEARING cross-cutting surfaces**
  - nginx CSP, security headers and proxies.
  - Rollbar scrubbing and the error hook.
  - The build-env contract.
  - The Cypress suite, the unit suite and the CSP tests (the parity oracle).
  - The Sass theme.

**Permitted non-parity changes (forced by the swap only):** Bootstrap 5 visual deltas, toast look, CM6 chrome, Chart.js 4 rendering, dayjs wording (same buckets as moment). Dead-code deletion is permitted.

**Anti-features (do not build):**
- Porting amCharts 5, apexcharts or v-calendar.
- A `useLayout` composable.
- `@vue/compat`.
- Switching plain `<table>` to `BTable`.
- Persisting tokens.
- Enabling `unsafe-eval` or the full compiler build.
- Renaming `VUE_APP_*` or the Docker ARGs.
- Re-enabling Crisp, adding a map, or any v1.x backlog item.
- Rewriting stores while porting them.
- Adding `:state` validation UI.
- Converting to `<script setup>` or Composition API before cutover (stay on Options API).

**Defer (post-cutover):** rename `VUE_APP_*` to `VITE_*` (together with CircleCI and the Dockerfile), TypeScript, `@use` Sass conversion, tightening the in-image CSP (SEC-CSP-05), the v1.x backlog, the device map, and Composition API conversion.

### Architecture Approach

One image carries two static roots. nginx `map $cookie_thx_console $console_root` picks `/usr/share/nginx/html` (Vue 2) or `/usr/share/nginx/html-next` (Vue 3). The Vue 3 app ships dark from the first phase. Flip is a swap of the map default, rollback is the reverse, and neither needs an image rebuild. The API contract, CORS, CSRF, OAuth return and reset links are unchanged, because the origin and URL never change.

**Key architectural facts:**
- `default.conf` in the image is inert in production. Prod bind-mounts the gluster file over it, shared with the legacy console (`thinx_console`). Test that the `map` is safe on the legacy image, which has no `html-next`. Every CSP change touches **4 files in lockstep**:
  1. the gluster file
  2. the `console-default.conf.prod` snapshot
  3. `vue/default.conf`
  4. `src/default.conf` (legacy)
  - The parent CI gate `check-console-headers.js` enforces parity.
- Use one `default.conf` for both dists so that gate keeps working.
- Do not add a helper `location` with its own `add_header`. nginx replaces inherited headers and would drop HSTS and CSP.
- The env contract is preserved at the boundary: Dockerfile ARG/ENV names and the parent CI `--build-arg` list stay byte-identical.

**Major components:**
1. `vite.config.js` plus `build-env.cjs` — `envPrefix` includes `VUE_APP_`, derived build hash, environment and year, dev proxy, output layout. Unit-tested directly.
2. `src/env.js` — the only reader of `import.meta.env`.
3. Copied framework-agnostic core — `core/api.js`, `utils/cookies.js`, `utils/*`, `config.js`. A drift-guard script fails CI if they diverge from the Vue 2 copies.
4. Pinia options-style stores — one mechanical pass, `$api` injected via a plugin or singleton, cross-store calls made lazily inside actions.
5. `router.js` — `createWebHashHistory()`, guards ported verbatim, a single exported `PUBLIC_PATHS`, catch-all `/:pathMatch(.*)*`, `isReady()`.
6. Rollbar plugin.
7. UI primitive layer — `useConfirm()`, `AppModal` (defaults `lazy unmount-lazy` and renamed props), `notify()`, alert/tabs/checkbox contract wrappers.
8. Dual-dist Dockerfile — named stages, `NODE_ENV=production` on the build command only.

**Keep `hostnames` as `useHostnames()`** computed once at module load. Delete `layoutMixin`.

### Critical Pitfalls

1. **The `$bvModal` / `msgBoxConfirm` adapter (keystone UI risk).**
   - Scope: 41 `$bvModal` refs (31 `show`/`hide`), 10 `msgBoxConfirm`, 16 `@ok` plus `preventDefault`, 15 `<b-modal>`.
   - bootstrap-vue-next ships every needed component, so nothing is hand-built. The adapter is the work.
   - `useModal()` throws outside `setup()`, and `create()` needs `<BApp>` mounted. `utils/confirmLeave.js` runs from `beforeRouteLeave` (DeviceDetail, TransformerEditor) with no setup context.
   - Avoidance: build `useConfirm()` once. Call `useModal()` in the root's `setup()` and `provide` it, or capture it with `app.runWithContext`.
     - It resolves true only on explicit OK.
     - Treat Esc, backdrop and a throw as cancel.
     - Keep the "Keep editing is focused" contract (`focus="cancel"`).
   - `AppModal` defaults `lazy unmount-lazy`, because the non-lazy default mounts hidden bodies and duplicates ids.
2. **Silent Vue 2 constructs and prop/event drift.**
   - Filters compile to a bitwise OR (verified), so "Last seen" shows `0`.
   - `beforeDestroy` is never called (3 components, including the impersonation countdown timer).
   - `$listeners`, `.sync`, `slot=`, `Vue.set`.
   - `@dismissed` on `b-alert` does not exist (14 sites), so a repeat error never re-shows.
   - `b-tabs v-model` is now the tab id (use `v-model:index`).
   - `@change` on `b-form-checkbox` delivers a native Event.
   - `variant="default"` needs `$theme-colors` carried over.
   - Avoidance: run `eslint-plugin-vue` migration rules on the Vue 2 source in phase 0. Remove the 4 filters on Vue 2 first. Make any `[Vue warn]` fail the Cypress run. Add a CI grep gate. Put the contract table in the wrapper layer.
3. **The build/env contract.**
   - **`ENV NODE_ENV=development` is pinned in the Dockerfile and Vite honours it**, which would ship the Vue dev build. The build script must be `NODE_ENV=production vite build`. Do not set it globally, or `yarn install` drops devDependencies. Add an assertion that `import.meta.env.PROD` is true in the dist.
   - `hostnames.js` has a `NODE_ENV === 'development'` branch that is live in prod today. Rewrite the condition deliberately.
   - `envPrefix` must include `VUE_APP_` (never `''`). All 14 or more `process.env.*` reads become `import.meta.env.*`.
   - Relocate the `vue.config.js` derived logic:
     - build hash precedence `VUE_APP_BUILD_HASH`, then `CIRCLE_SHA1`, then `git rev-parse --short HEAD`, cut to 7 chars, `'dev'` fallback
     - `ENVIRONMENT` to `VUE_APP_ENVIRONMENT` (only the exact string `production` maps to production)
     - build year
   - Remove the webpack-isms:
     - `require.context` (Devices, DeviceDetail) becomes `import.meta.glob`
     - `require()` assets (Header, Profile) become `new URL(..., import.meta.url)`
     - 54 extensionless `.vue` imports get explicit `.vue`
     - `index.html` moves to the project root
     - the string dev proxy becomes a path-keyed `server.proxy`
     - add `server.host: '127.0.0.1'` and a `/:pathMatch(.*)*` catch-all
   - Add a built-dist contract test for hash, year, environment, and no surviving `process.env`.
   - `perf-budget.json` patterns match nothing in Vite output, so rewrite and re-baseline.
   - Do not use `@vitejs/plugin-legacy` (inline scripts versus CSP).
4. **The Vue-2-shaped test harness is the parity oracle.**
   - The 17 `tests/unit/*.cjs` use `vue-template-compiler`, `vue.runtime.common` and `ignoredElements`, and some compile `theme.scss` with BS4 cascade logic.
   - `csp-browser.cjs` reads `__vue__`, `$toasted`, `$rollbar` and a `chunk-vendors` filename regex.
   - Cypress 9 to 16 changes the config format and turns on `testIsolation`. Specs select on BS4 classes (`.custom-control-label`, `.nav-tabs .nav-link`, `b-pane`, `.modal-footer .btn-danger`) alongside about 165 `data-cy` hooks.
   - Avoidance, on the Vue 2 app first: harden selectors to `data-cy` and upgrade Cypress, so the same specs run against both apps. Port logic tests to Vitest, and cover rendering with Cypress. Keep the `.cjs` suite green on the frozen Vue 2 tree. Never "rewrite tests after porting".
5. **Rollbar scrub parity across 2.x to 4.x (security).**
   - Options are carried over but unverified across two majors.
   - Avoidance: a browser payload test that raises an error containing `token`/`jwt`/`api_key` fields and asserts redaction on the new SDK. Confirm the bundle resolves the browser entry. Compare the `environment` label to the pre-cutover value (currently `development`, do not "fix" it in this milestone). Update the documented `__vue__.$rollbar` verification path to `__vue_app__`.
6. **CSP and cutover safety.**
   - Keep CSP unchanged as an explicit acceptance criterion. Superset before the flip; subtract origins only after the rollback window. The in-image conf is inert in prod.
   - Add a `securitypolicyviolation` browser smoke under the exact prod CSP across login, dashboard, devices, the transformer editor and a modal.
   - Runtime-only Vue build, with no `unsafe-eval`. CM6 and Floating UI rely on `style-src 'unsafe-inline'`.

Also: theme drift (BS5 runtime CSS variables break the BS4 contrast test and the `$theme-colors` `default`; use an allowlist codemod, never a blind regex, since `mr-xs` and similar are theme utilities); Pinia init order; dual-tree drift under the Vue 2 freeze (tag a baseline, review-gate `vue/` changes); chart.js 4 option renames and explicit registration.

## Implications for Roadmap

Both architecture agents converged on this order. Each phase leaves `thinx-staging` shippable (a push there is the production deploy), with Vue 3 riding dark from phase 1.

### Phase 0: Spikes, parity oracle hardening, dead-code deletion (on Vue 2)
**Rationale:** Cheapest place to remove risk, and it shrinks the scope everything else is sized from.
**Delivers:**
- Spike results, dead code deleted, Vue 2 baseline tagged.
- Migration lint clean, filters removed on Vue 2.
- Selectors moved to `data-cy`, Cypress upgraded to 16 on the Vue 2 app, and a Vue-warning-fails-test gate.
**Spikes (front-load):**
1. bootstrap-vue-next completeness at 1.2.4:
   - `useModal` outside `setup()` and from a router guard.
   - id-based show/hide.
   - Kebab `<b-*>` resolution through the resolver, with a codemod if it fails.
   - `BFormTags`, `BFormFile`, `BTabs`, dropdown slots, `BCollapse`, the tooltip directive.
   - The `BApp` composable caveat.
2. Rollbar 2.x to 4.x scrubbing parity test.
3. Operator confirmation that the dead Visits components can be deleted under the Vue 2 freeze. Re-grep with `git grep` first.
4. `pinia@4` peer `@vue/devtools-api` under yarn classic in the real Docker install.
5. `loadEnv` pickup of Docker `ENV` `VUE_APP_*`, the `plugin-legacy` inline-script claim, `NODE_ENV` behaviour, and the Node version in the base image.
6. Identity of the `d37gvrvc0wt4s1.cloudfront.net` and `cdnjs` CSP hosts.
**Addresses:** dead-code list, test oracle (PS-06 and PS-07 groundwork).
**Avoids:** pitfalls 1, 6, 11, 12, 15.

### Phase 1: Toolchain and delivery skeleton, shipped dark
**Rationale:** The delivery pipeline is the least reversible and most silent-failure-prone part (env, `NODE_ENV`, gluster nginx, CSP), so it ships first.
**Delivers:**
- `vue/next/` scaffold with its own `package.json` and tracked `yarn.lock`.
- `vite.config.js`, `build-env.cjs`, `env.js`, root `index.html`.
- The dual-dist Dockerfile with named stages, and `NODE_ENV=production` on the build command only.
- The cookie `map` in `default.conf` (default Vue 2), checked with `nginx -t` against the legacy image.
- `.dockerignore` set to `**/node_modules`, ESLint ignore for `next/`, the adapted `csp.cjs` (scans root `index.html`) and a CI job for `next/`.
- A placeholder page that shows the build hash and year.
**Uses:** the pinned stack, envPrefix, `define` fallback.
**Avoids:** pitfalls 5, 9, 16, 17.
**Gate:** the image builds in CircleCI. Prod serves Vue 2 unchanged. The canary cookie serves Vue 3 with the same 7-hex hash. `test:csp:dist` passes for both dists. Gluster edit #1 can happen here or in phase 5.

### Phase 2: Shell and auth
**Rationale:** Every page needs the token, CSRF and the guard.
**Delivers:**
- Copied `core/api.js` and `utils/*` with the drift guard.
- Pinia, the `$api` plugin, and the auth/profile/layout stores.
- The hash router and guards, `App.vue` boot with `isReady()`, and the Rollbar plugin.
- The UI primitive layer: `BApp`, `useConfirm`, `AppModal`, `notify`, and the alert/tabs/checkbox contract wrappers.
- The BS5 theme port, with variables ported deliberately and `$theme-colors` including `default`.
- Layout, Header, Sidebar, Footer, ImpersonationBanner, and Login, OAuthReturn, PasswordReset, Error.
**Avoids:** pitfalls 2, 3, 4, 7, 8, 13, 14.
**Gate:** Cypress `login`, `oauth-return`, `deep-link` and `auth-extras` pass on Vue 3. Canary run on the real URL for OAuth and reset.

### Phase 3: Remaining stores plus ported tests
**Rationale:** Views should consume a tested layer.
**Delivers:** the other 12 stores as Pinia options stores (one mechanical pass, no adapter, no store rewrites), and the logic specs ported to Vitest.
**Gate:** store tests green, with action semantics preserved (network error throws, refused keeps the list).

### Phase 4: View groups, ordered by risk
Sub-slices 4c to 4f are independent and can be reordered or parallelised.
- **4a Simple CRUD.** Apikeys, Repositories, Rsakeys, Enviros, Channels, plus the shared `List`, `IconButton` and `PlatformBullet`. It proves the modal and form patterns on low-stakes pages.
- **4b Devices and DeviceDetail**, plus `BuildLogDialog`. Moment to dayjs, `require.context` to glob, destructive actions, confirm-on-leave.
- **4c History** (URL state, tab id vs index).
- **4d Profile and Admin** (impersonation, identity-reset invariant).
- **4e Transformers and the CM6 editor.** Dirty-flag semantics, `confirmLeave`.
- **4f Dashboard.** chart.js 4 and vue-chartjs 5 with explicit registration.
**Rules:** stay on Options API, allowlist codemod plus hand review of events and `v-model`, zero `[Vue warn]`.

### Phase 5: Parity sweep and hardening
**Delivers:**
- The same Cypress specs green on both apps.
- A browser CSP smoke with the violation listener under the prod CSP.
- The Rollbar redaction payload test.
- A screenshot diff of every route, and a browser computed-style contrast test replacing `table-row-contrast.cjs`.
- A re-baselined perf budget, a dist contract test, and manual walks: OAuth, reset, laptop-sleep expiry, impersonation.
- The "Looks done but isn't" checklist signed off, and a canary run on prod.

### Phase 6: Cutover and retirement
**Delivers:**
- Gluster edits in lockstep across the 4 CSP files, following the D-15 procedure: commit the live file as a rollback point, `nginx -t`, an in-place write, `docker service update --force --no-resolve-image`, and `console-live-headers.sh`.
- The flip (swap the map default; add `legacy` as an escape hatch), then a rollback window set up front (suggested at least 7 days or one release), with rollback rehearsed on staging first.
- Retirement: remove the Vue 2 stage, dist and map, tighten CSP origins (not in the flip release), drop `--openssl-legacy-provider`, promote `next/` into `vue/`, and update README, AGENTS and runbooks.

### Phase Ordering Rationale
- Delivery before code, because silent env, `NODE_ENV` and CSP failures are the worst class.
- Auth and shell before pages. Stores before views. The shared modal/theme layer before any page with a modal.
- The two library rewrites (CM6, chart.js 4) are isolated and have no dependents, so they go last in phase 4.
- The oracle is hardened on Vue 2 first, so parity is measurable at every step.
- Do not mix the UI-library swap and the store swap in one diff. If schedule pressure forces it, Vuex 4 for the first cutover candidate (convert after) is the documented lower-risk fallback, but Pinia is the operator decision.

### Research Flags

Needs deeper research during planning (`/gsd-plan-phase --research-phase`):
- **Phase 0:** the spike set above, and it is itself the research.
- **Phase 2:** the `useConfirm` and `runWithContext` design, the BS5 theme variable-by-variable port, Pinia and router init order.
- **Phase 4b:** DeviceDetail (937 LOC) with `BFormTags` and modal-heavy flows.
- **Phase 4e:** the CM6 dirty-tracking design.
- **Phase 6:** the gluster edit procedure, the shared-file safety for `thinx_console`, and rollback ownership.

Standard patterns (skip research-phase):
- **Phase 3:** a mechanical Vuex to Pinia mapping table.
- **Phase 4a, 4c, 4d, 4f:** after the primitive layer exists (4f chart.js 4 is a well-documented single component).
- **Phase 1:** Vite and Docker patterns are well documented, apart from the spiked items.

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH (versions); MEDIUM (bootstrap-vue-next behaviour, dev-tool migration effort) | Versions, dates, engines and peers read from the registry on 2026-11-25. Kebab-tag resolution and Rollbar 4 options not yet exercised. |
| Features | HIGH | Inventory read from `vue/src`, tests, Cypress and nginx conf, with grep counts. Library behaviour claims in that file were general knowledge, since superseded by STACK and PITFALLS. |
| Architecture | HIGH (repo and CI facts); MEDIUM (`plugin-legacy` inline scripts, `loadEnv` merge, cloudfront host identity) | The cutover mechanism follows from hash routing and the gluster mount. |
| Pitfalls | HIGH | bootstrap-vue-next 1.3.0 tarball and types inspected; the filter compile experiment run; npm 404s confirmed. |

**Overall confidence:** HIGH for the plan shape and scope. MEDIUM for UI-layer effort until spike 1 completes.

### Gaps to Address

- **bootstrap-vue-next version.** STACK pins 1.2.4 (14-day rule), PITFALLS inspected 1.3.0. Pin 1.2.4 and verify in the spike. Bump only after the age rule and a green parity suite.
- **Pinia 4.1.0 vs 3.0.4.** Decide in the spike on the real yarn-classic Docker install. Both are acceptable.
- **Rollbar 4.x scrubbing.** No browser breaking change was found, but it is unverified. A required acceptance test, not an assumption.
- **Dead-code deletion under the Vue 2 freeze.** Needs operator confirmation, plus a re-grep at phase start (no dynamic `import()` or CSS references).
- **Cypress and unit-harness decisions.** Where Vitest versus Cypress carries the rendering parity, and whether Cypress 16 goes onto the Vue 2 app first (recommended). `eslint-plugin-cypress` 7.x releases were all under 14 days old, so pick the newest release that is at least 14 days old.
- **Gluster file ownership and the shared-file risk.** Name who edits it and when. Test the `map` on the legacy `thinx_console` image with a cookie-bearing request.
- **Browser target.** Dropping `-legacy` bundles changes support from `> 1%, last 2 versions`. Decide explicitly (ESM-only is the recommendation).
- **Rollback window length.** An operator decision (suggested at least 7 days).
- **PROF-04 (non-admin negative case) and DASH-04 (zip download, blocked on OPS-builder-broken)** remain unverified at v1.999, so parity means "no worse than Vue 2".
- **`awesome-bootstrap-checkbox`** may fight the BS5 `.form-check` markup. Audit during the theme port.
- **Spike on `hostnames.js`.** The `NODE_ENV === 'development'` branch is live in prod today and must be rewritten with identical production behaviour.

## Sources

### Primary (HIGH confidence)
- npm registry queries on 2026-11-25 (versions, dates, engines, peers, licences) for all pinned packages. `@rollbar/vue` returns 404. `vue-toastification` latest is 1.7.14. `vue-codemirror` was last published 2022-08-27.
- `bootstrap-vue-next` 1.3.0 tarball and `.d.ts` files, and the project's `migration-data` docs.
- Vite docs (env and mode, build targets, Vite 8 announcement). Vue Router 4 history-mode docs. Pinia and vue-router release notes. Rollbar Vue docs. The ApexCharts `LICENSE.md`.
- Repository: `vue/{package.json,vue.config.js,Dockerfile,default.conf,perf-budget.json}`, `vue/src/**`, `vue/tests/**`, `vue/cypress/**`, the parent `.circleci/config.yml`, `docker-swarm.yml`, the runbook `console-csp-source-of-truth.md`, `AGENTS.md`, `lib/thinx/oauth_return.js`, and the design doc `docs/superpowers/specs/2026-11-20-vue3-migration-design.md`.
- A local `@vue/compiler-dom@3.5` experiment showing that filters and `@dismissed` compile without error.

### Secondary (MEDIUM confidence)
- bootstrap-vue-next GitHub release notes (summarised fetch).
- Rollbar release notes v3.0.0 to v4.2.1 (no browser breaking change found).
- Vite `loadEnv` and `process.env` precedence ordering.

### Tertiary (LOW confidence, needs validation)
- `@vitejs/plugin-legacy` inline-script behaviour.
- Identity of `d37gvrvc0wt4s1.cloudfront.net` (believed to be Rollbar's legacy snippet CDN).
- amCharts licence terms (not read in full; moot because the code is dead).

---
*Research completed: 2026-11-25*
*Ready for roadmap: yes*
