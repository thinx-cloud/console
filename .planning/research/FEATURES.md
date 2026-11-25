# Feature Research — Parity Surface Map for the Vue 3.5 Migration

**Domain:** Operational IoT device-management SPA (THiNX console), Vue 2.6 -> Vue 3.5 at functional parity
**Researched:** 2026-11-25
**Confidence:** HIGH for the inventory (read from `vue/src`, `vue/tests`, `vue/cypress`, `default.conf`, `vue.config.js`, `Dockerfile`; counts are from grep over the tree). MEDIUM for how bootstrap-vue-next, @rollbar/vue and Vite behave (not verified against their docs in this pass; each is flagged as a spike).

> Framing: there are no new features in this milestone. "Features" below are **capability areas that must be re-verified at parity**. The table-stakes list is the requirement-category list. "Differentiators" is replaced by "Permitted non-parity changes". "Anti-features" is what not to port or build.

## Headline findings (these change the roadmap)

1. **A large part of the dependency wall in the design doc is dead code.** `Visits/components/{Map,AreaChart,Calendar}`, `components/Sparklines`, `components/Form`, `components/Notifications/NotificationsDemo` and `core/screenHelper.js` are imported nowhere. They are the only users of `@amcharts/amcharts4(-geodata)`, `apexcharts`/`vue-apexcharts`, `v-calendar`, `animated-number-vue`, and `b-progress`. `main.js` still registers `VCalendar` and `apexchart` globally. **Delete instead of port** (amCharts 5, apexcharts 4, v-calendar 3 drop out of scope). The only live chart is one Chart.js line chart (`CheckinsTimeline.vue`).
2. **The global `layoutMixin` has zero consumers.** Nothing reads `decodeHtml` or `appConfig`. Delete it; do not write `useLayout`. The `hostnames` mixin is local (5 components) and is guarded by a unit test.
3. **The test scaffolding is bound to Vue 2 internals and is itself a parity surface, not just a verifier.** All 17 `tests/unit/*.cjs` compile SFCs with `vue-template-compiler` and render with `vue/dist/vue.runtime.common.js`, treating `b-*` as plain vnodes. `tests/security/csp-browser.cjs` reaches into `el.__vue__`, `vm.$options._base`, `vm.$toasted`, `vm.$rollbar` and a `chunk-vendors.<hash>.js` filename regex. Several unit tests also compile `theme.scss` with `sass` and assert Bootstrap-4 contrast and cascade results. None of this survives the swap unchanged.
4. **Cypress specs select on Bootstrap-4/bootstrap-vue DOM** (`.nav-tabs`, `.nav-link`, `.modal-footer .btn-danger`, `.custom-control-label`, `.tooltip-inner`, `.alert-success`, `.table-danger`, `#transfer-modal`), alongside 165 distinct `data-cy` hooks. The `data-cy` hooks are the stable contract; the class-based selectors are what will break.
5. **Build-time contract is bigger than the three items in the design doc.** `process.env.VUE_APP_*` is read directly in `main.js`, `mixins/hostnames.js` and `AppFooter.vue`; `require.context` (webpack-only) is used in `Devices.vue`/`DeviceDetail.vue` for device icons; `require()` of images is used in `Header.vue`/`Profile.vue`; `theme.scss` imports `bootstrap-vue/src/index` and `node_modules/...` paths; `perf-budget.json` and the CSP browser test hard-code `js/(app|chunk-vendors)…` filenames.

---

## Feature Landscape

### Table Stakes — capability areas that must be ported and re-verified

Risk key: **LOAD-BEARING** = regression is high-impact or silent, needs a deliberate parity walk and automated cover before cutover. **MECHANICAL** = framework-agnostic or one-to-one port, verify by the existing specs.

| # | Capability area | Real views / files | Vue-2-specific pieces that change | Risk | Complexity |
|---|-----------------|--------------------|-----------------------------------|------|------------|
| CA-01 | **Session, auth and CSRF core** (login, logout, silent re-hydration from httpOnly cookie, single-flight hydrate, expiry timer, `clearSession` chokepoint, memory-only tokens, XSRF prime and retry-once, profile reset on identity switch) | `store/auth.js`, `store/auth-storage.js`, `core/api.js`, `utils/cookies.js`, `Login.vue`, `OAuthReturn.vue`, `PasswordReset.vue` | Vuex module -> Pinia. Mutations call `this.$api.setAccessToken` (the `store.$api = Api` injection in `main.js`) and `commit('profile/saveProfile', {}, {root:true})` cross-store. Replace with a module-singleton `api` plus explicit cross-store calls. `vue-jwt-decode` is a Vue-2 era package used as `VueJwtDecode.decode`; swap for a plain decoder and keep the `exp` semantics (`api.js#composeOptions` already uses raw `atob`). `this.$rollbar` in Login/PasswordReset (`reportCsrfRejection`) must still resolve under `@rollbar/vue`. `api.js`, `cookies.js`, `auth-storage.js` are framework-free and port verbatim. | **LOAD-BEARING** | HIGH |
| CA-02 | **App bootstrap, router and guards** (hash routing, public vs `/app/*`, cold-reload hydrate, deep link stays on its page, admin-only gate that fails closed, `/` -> dashboard) | `main.js`, `App.vue`, `Routes.js` | `new Vue({el})` -> `createApp`. vue-router 4: `router.onReady` is gone (`App.vue` awaits it for the NOTIF-04 deep-link fix), `path:'*'` catch-all becomes `/:pathMatch(.*)*`, `NavigationDuplicated` throw handling in `pushIfNeeded` changes, `next()` guards still work but the `store`-outside-component access must become Pinia-after-`app.use(pinia)`. The nested `history` route (`''` redirect to `audit`, both children render `HistoryManager`) must be re-checked. `Vue.use(...)` x8 and `Vue.prototype.$hostnames` go. | **LOAD-BEARING** | MEDIUM-HIGH |
| CA-03 | **Shell and navigation** (Layout, Header with profile dropdown and notifications, collapsible Sidebar with admin-conditional item, footer with build hash and year, impersonation banner, route transition) | `Layout.vue`, `Header.vue`, `Sidebar.vue`, `NavLink.vue`, `AppFooter.vue`, `ImpersonationBanner.vue`, `Notifications.vue`, `Widget.vue` | `b-navbar`, `b-nav-item-dropdown` (uses deprecated `slot="button-content"`), `b-collapse` for the sidebar, `slot="prepend"` (11 uses), `Widget.vue` reads `this.$listeners` (removed in Vue 3), `Vue.set` in `List.vue` and `Notifications.vue`, `beforeDestroy` -> `beforeUnmount`, `<transition>` + `router-view` slot form changes in vue-router 4, `require('@/assets/…')` image loads. Header badge reads `buildlog` store reactively. | MECHANICAL (with one trap: `$listeners` in Widget) | MEDIUM |
| CA-04 | **Devices list** (list/grid toggle, platform filter pills, sort, search, per-row and bulk Revoke/Transfer/Push Config, selection prune after revoke (G9), relative "last update", platform bullets and legacy icons) | `Devices.vue` (598 LOC), `List.vue`, `PlatformBullet.vue`, `IconButton.vue`, `store/devices.js`, `utils/platforms.js` | Bulk actions are modal-driven: `$bvModal.show/hide` (31 call sites app-wide) and `msgBoxConfirm` (10) must become the bootstrap-vue-next modal API or a local confirm composable. `v-b-tooltip` directive (7 uses). `b-form-select`, `:pressed` toggle buttons. `moment(val).fromNow()` filter -> dayjs relativeTime (`filters:` is removed in Vue 3). `require.context` for `b_medium_NN.png` icons -> `import.meta.glob`. `List.vue` uses `Vue.set` and the `awesome-bootstrap-checkbox` CSS (`abc-checkbox`), which is Bootstrap-3/4 era markup. | **LOAD-BEARING** (destructive actions: revoke, transfer) | HIGH |
| CA-05 | **Device detail** (metadata, edit alias/description, auto-update switch, API key / source / icon / category / tags / timezone / mesh channels / MQTT channel, environment JSON editor with validation, transformer assignment, build firmware with in-flight state, logs, leave-guard) | `DeviceDetail.vue` (937 LOC, largest file), `utils/deviceSettings.js`, `utils/envJson.js`, `utils/confirmLeave.js` | Densest `b-*` usage: `b-form-group`/`b-input-group`/`b-input-group-append`/`b-form-select`/`b-form-checkbox` (switch)/`b-form-tags` (the only use app-wide; confirm bootstrap-vue-next ships it)/`b-spinner`/`b-card`/`b-alert`. `beforeRouteLeave` + `confirmLeave(vm)` which calls `vm.$bvModal.msgBoxConfirm` (needs a replacement that still resolves false on Esc/backdrop/throw and focuses Cancel). `require.context` icon picker. `moment` filter. | **LOAD-BEARING** | HIGH |
| CA-06 | **Simple CRUD pages** (API keys with one-time key reveal, Repositories with auto-alias and duplicate detection, Deploy/RSA keys with one-time private key and rename, Environment globals with edit modal that never re-displays the value, Mesh channels) | `Apikeys.vue`, `Repositories.vue`, `Rsakeys.vue` (366 LOC), `Enviros.vue`, `Channels.vue`, matching stores | Modal-centric: 8 `b-modal`s using `@ok` + `bvModalEvt.preventDefault()` (32 occurrences app-wide), `@shown`/`@hide` focus management, `ok-title`/`ok-variant`. `$toasted.show('Copied…')` x5 (vue-toasted -> replacement). Clipboard + one-time-secret semantics must not change. | MECHANICAL per page, but share the modal risk | MEDIUM |
| CA-07 | **Transformers list and editor** (create, delete with typed-name confirm, JS code editor, base64 UTF-8 round-trip on load/save, unsaved-changes guard, usage lookup) | `Transformers.vue`, `TransformerEditor.vue`, `store/transformers.js`, `utils/transformerUsage.js` | `vue-codemirror` 4 + `codemirror` 5 -> CM6 (rewrite, not upgrade): `v-model` binding, the `@input="hasChanges = true"` dirty-tracking, `mode: 'text/javascript'`, `material` theme, `lineNumbers`, the global `.CodeMirror { height:400px }` CSS rule, `@codemirror/lang-javascript`. The `loaded` flag exists so a failed load cannot blank the saved body; the dirty flag must not trip on the initial programmatic set (CM6 emits an update on set). Base64 decode uses `decodeURIComponent(escape(atob()))`; keep behaviour (non-ASCII bodies). | **LOAD-BEARING** | HIGH |
| CA-08 | **Dashboard** (6 metric cards from `/stats` + `/stats/today`, check-ins line chart with 7/31/365 range, recent audit events, recent builds, per-row build-log open, artifact zip download) | `Visits.vue` (the "Dashboard"), `CheckinsTimeline.vue`, `store/stats.js`, `utils/buildLog.js` | `vue-chartjs` 3 `extends: Line` + `mixins.reactiveProp` -> vue-chartjs 5 `<Line>` component with explicit Chart.js 4 registration (tree-shaken). Chart.js 2 option shapes change: `legend` -> `plugins.legend`, `scales.yAxes[]` -> `scales.y`. `filters.shortDate` -> function. Artifact download is a raw `fetch` + Blob + object URL with the Bearer header and uses `this.$hostnames.API`. Metric extraction handles two backend shapes (Influx series array and owner-template object): keep as-is. Month and week metrics currently read the same value; that is existing behaviour, not a port bug. **Dead code to delete here:** Map (amCharts), AreaChart, Calendar. | MECHANICAL except the chart | MEDIUM |
| CA-09 | **History** (Audit Log / Build Log tabs with URL state `/app/history/audit|builds`, date-range from/to with deep-link hydration, flag filter, text search, "load more" cursor paging, inline log expand, row coloring by flag) | `History.vue` (498 LOC), `store/auditlog.js`, `store/buildlog.js`, `store/logPaging.js` | `b-tabs v-model` (index-based, kept in sync with the route), `b-form-checkbox-group :options switches`, `b-form inline` (BS4 -> BS5 removed `form-inline`), `b-form-input type=date`, `b-badge`. `filters.formatDate`. `ref="auditPaging"/"buildPaging"` focus handling after load-more. `table-warning`/`table-danger` row classes whose contrast is unit-tested against compiled theme CSS. | **LOAD-BEARING** (most state-in-URL logic) | MEDIUM-HIGH |
| CA-10 | **Build-log viewer dialog** (shared by Dashboard, Devices, History: loads by id, 3+ char search with 200 ms debounce, match highlighting as text-only segments, prev/next, Enter/Shift+Enter, centred scroll, a11y live count, Esc closes) | `BuildLogDialog.vue`, `utils/buildLog.js` | `b-modal ref` + `.open()` API, `ok-only`, `size="xl"`, `b-input-group-prepend is-text`, `<pre>` with `<template v-for>` and `:key` placement (Vue 3 moves `key` rules on `<template v-for>`: key goes on the `<template>`, not the children), `$nextTick`, `beforeDestroy`. Log content must stay inert (no `v-html`; there are zero `v-html` uses in the app, keep it that way). | **LOAD-BEARING** (own 19-check unit spec) | MEDIUM |
| CA-11 | **Profile and account** (Profile / Notifications / Avatar / Account / Admin tabs, avatar file -> base64, GitHub token panel with scope guidance and 403 mapping, timezone, account delete with full session teardown (G7), copy-to-clipboard) | `Profile.vue` (473 LOC), `store/profile.js`, `utils/avatar.js` | `b-tabs` + `b-tab` (7), `b-form-file` (1 use; confirm bootstrap-vue-next parity incl. `accept` and FileReader flow), conditional Admin tab (`v-if profile.admin === true`; PROF-04 negative case is still unverified live). `$toasted`. `require` of default avatar. | MECHANICAL, medium UI | MEDIUM |
| CA-12 | **Admin** (paginated user list as plain `<table>`, session revoke, impersonate with 15-min token, sticky banner with MM:SS countdown and Exit) | `AdminUsers.vue`, `ImpersonationBanner.vue`, `store/admin.js`, Routes admin guard | Logic is store/guard-level and ports 1:1, but the **profile-reset-on-identity-switch invariant (48.1-REVIEW WR-01)** spans five call sites (`auth/logout`, Login, OAuthReturn, `AdminUsers.confirmImpersonate`, `ImpersonationBanner.exit`). Pinia must keep the "profile is `{}` until fetched" sentinel the guard relies on. JWT decode in the banner. `watch: '$route'`, `beforeDestroy` timer cleanup. | **LOAD-BEARING** (security-adjacent, guarded by `audit-gaps-v118.cjs`) | MEDIUM |
| CA-13 | **Feedback primitives** (toasts, dismissible alerts, spinners, tooltips, breadcrumbs on every page) | Used by every page | `vue-toasted` (unmaintained) has 5 call sites, all "Copied/saved" confirmations with 2 s duration, global default 10 s. `b-alert show dismissible @dismissed` (37), `b-breadcrumb` (24), `b-tooltip` (6). bootstrap-vue-next prop and event names differ (`model-value` instead of `show`, `variant` stays). | MECHANICAL | LOW-MEDIUM |

**Overall shape:** about 8.4k LOC under `src/` (pages, components, store, core, utils). Roughly 40% of that is the three heaviest pages (DeviceDetail, Devices, History). `store/*` (17 modules), `core/api.js`, `utils/*` are framework-free and mechanical. The risk is concentrated in: modal flows, CodeMirror, Chart.js options, router init semantics, and the auth/identity invariants.

### Cross-cutting parity surfaces (these are "features" the migration can silently break)

| # | Surface | Where it lives | What must be preserved | What changes with Vue 3 / Vite | Risk |
|---|---------|----------------|------------------------|--------------------------------|------|
| PS-01 | **nginx CSP + security headers** | `vue/default.conf` (in-image copy), canonical file bind-mounted from gluster in prod (Phase 25 SEC-CSP-04) | `script-src` has **no** `unsafe-inline`/`unsafe-eval`/`data:`/`blob:`; `script-src-attr 'none'`; `style-src` keeps `'unsafe-inline'`; origin list (cdnjs, cloudfront, crisp, rollbar, GA, gravatar, github avatars, `__NGINX_HOST__` substitution); API reverse-proxy `location` blocks (`/api/`, `/device/`, 64-hex OTT path); `proxy_hide_header Content-Security-Policy`. Gluster and `default.conf` must stay in lockstep (test allows exactly the `unsafe-eval` difference). | Vue 3 runtime-only + Vite precompiled templates should need no `unsafe-eval`; keep it that way (do not ship the full compiler build). Vite emits `<script type="module" crossorigin src>` and CSS `<link>`; no inline bootstrap, but verify the `modulepreload` polyfill is not inlined. CM6 injects `<style>` tags (covered by style-src `unsafe-inline`). Dropping amCharts/apexcharts/Google Fonts-via-JS may let origins be removed from the CSP, but remove only deliberately and in both files. The `@import url('https://fonts.googleapis.com/…')` in `theme.scss` depends on the CSP `fonts.googleapis.com` entry. | **LOAD-BEARING** |
| PS-02 | **Rollbar config and Vue error hook** | `main.js` | Token-shape guard (`/^[0-9a-f]{32,}$/i`, do not pin length), console.warn when disabled, `captureUncaught`, `captureUnhandledRejections`, appended `scrubFields` (api_key, apikey, authorization, jwt, owner_api_key, refresh_token, session_key, token), `scrubTelemetryInputs: true`, `payload.environment` from `VUE_APP_ENVIRONMENT`, `code_version` from build hash, `source_map_enabled:false`, component render/watch errors forwarded via the Vue error handler with `vueInfo` and component name, `this.$rollbar` available to pages (CSRF-rejection warning). | `vue-rollbar` -> `@rollbar/vue` (Vue-3 plugin). `Vue.rollbar.error` + `Vue.config.errorHandler` -> `app.config.errorHandler` and `app.config.globalProperties.$rollbar`. Verify that `@rollbar/vue` does not install its own handler that bypasses `vueInfo`/component enrichment, and that scrub fields are still appended (not overwritten). `process.env.NODE_ENV !== 'production'` console.error branch becomes `import.meta.env`. | **LOAD-BEARING** (security) |
| PS-03 | **Build-time env contract** | `vue.config.js`, `vue/Dockerfile` ARG/ENV block, CircleCI `build-vue-console` | `VUE_APP_*` names and Docker ARG names unchanged (VUE_APP_API_HOSTNAME, _ROLLBAR_ACCESS_TOKEN, _LANDING_HOSTNAME, _CONSOLE_HOSTNAME, _CRISP_WEBSITE_ID, _GOOGLE_ANALYTICS_ID, _BUILD_HASH). Derived values: build hash precedence `VUE_APP_BUILD_HASH` -> `CIRCLE_SHA1` -> `git rev-parse --short HEAD`, cut to 7 chars, `'dev'` fallback (footer hides `dev`); `ENVIRONMENT` -> `VUE_APP_ENVIRONMENT` (`production` only if exactly `production`, else `development`); `VUE_APP_BUILD_YEAR` (UTC year). `publicPath '/'`, `productionSourceMap:false`, dev proxy to console.thinx.cloud. Images are per-environment, baked at build time. | Vite does not inline `process.env.*`: needs a `define` map (or rewrite call sites to `import.meta.env`) plus a `VITE_`-prefix bridge. `Dockerfile` pins `NODE_ENV=development` for the whole stage and `NODE_OPTIONS=--openssl-legacy-provider`; under Vite the NODE_ENV pin may produce a development-flavoured bundle (**verify in a spike; MEDIUM confidence**) and the legacy-OpenSSL flag should go. Source reads `process.env` in 3 files and the unit tests read those source files textually. | **LOAD-BEARING** (silent-prod-breakage) |
| PS-04 | **Build output and asset conventions** | `public/index.html`, `public/assets`, `perf-budget.json`, `scripts/perf-regression-spotter.js`, CSP browser test | `/assets/thinx/img/logo_white_200.png` style absolute paths keep resolving; footer shows 7-hex hash; nginx serves static `dist/` from `/usr/share/nginx/html`; perf budgets (totalJs 7.95 MB raw, largest initial JS chunk 2.6 MB raw, CSS 705 KB) still meaningful. | `index.html` moves to project root with `<script type="module" src="/src/main.js">`; output is `assets/index-<hash>.js`, not `js/app.<hash>.js` / `chunk-vendors`; `-legacy` bundles disappear (decide browser target; `browserslist` in package.json is `> 1%, last 2 versions`). `perf-budget.json` `initialAssetPatterns` and `csp-browser.cjs` `isKnownGlobalProbe` regex must be rewritten (the webpack `Function("return this")` probes that test allow-lists come from old vue-toasted/v-calendar bundles and should simply vanish). | MECHANICAL but easy to forget |
| PS-05 | **Sass / theme pipeline** | `styles/theme.scss`, `_variables.scss`, `_overrides.scss`, 12 partials | Visual identity: dark gradient auth pages, platform palette, contrast ratios (WCAG AA asserted at 4.5:1 on `#333867`), table row colors for flagged audit rows. Fonts (font-awesome 4.7, line-awesome, glyphicons, flaticon, icomoon) and animate.css. | `theme.scss` imports `bootstrap/scss/*` (v4), `bootstrap-vue/src/index` (must go), `awesome-bootstrap-checkbox`, and uses `$fa-font-path` relative paths. Bootstrap 5 renames: `ml-/mr-` -> `ms-/me-` (47 uses), `sr-only` -> `visually-hidden` (16), `float-left/right` -> `float-start/end` (14), `font-weight-*` -> `fw-*` (29), `badge-*` -> `bg-*` (6), `input-group-append/prepend` removed (16), `form-inline` removed (33 hits incl. `inline`), `btn-default` and `variant="default"` gone (18), `.media` removed (27 hits to check), `text-monospace` -> `font-monospace`, `jumbotron` removed. Sass: sass-loader 7 and `@import` deprecations; Dart-Sass modern API. Bootstrap 5 table state colors use CSS variables, so the "pale fill, no text colour" bug fixed in G-26-1 may or may not recur. | **LOAD-BEARING** for look-and-feel; no functional blocker |
| PS-06 | **Cypress suite** | `vue/cypress/integration/*.spec.js` (16 specs, ~1.7k LOC), `cypress/support/{api-stubs,session,credentials,commands}`, `cypress.json`, CI `test-vue-console` with JUnit reporter | Stub-backed specs (session seeded by forging a JWT through an intercepted `POST /api/v2/session/token`; unstubbed-call guard `@unstubbed.all`), `data-cy` hooks, credential-gated live specs, deep-link spec (counts profile reads), no skip/only/retries hygiene (asserted in `audit-gaps-v118.cjs` Y-checks). | Cypress 9 -> current: `cypress.json` -> `cypress.config.js`, `integration/` -> `specPattern`, `plugins/index.ts` removed, `support/index.ts` renamed, `cy.route` none but `cy.intercept` fine; the custom JUnit reporter exists because bundled mocha-junit-reporter 2.0.0 threw on double `end` (re-verify on the new Cypress). Class-based selectors listed in headline 4 need updating to Bootstrap 5 / bootstrap-vue-next markup (e.g. `.custom-control-label` -> `.form-check-label`; modal teleport target). `CY-loginargs` latent bug (`cy.login` ignores args) is still open. | **LOAD-BEARING** (the parity oracle) |
| PS-07 | **`tests/unit/*.cjs` (17 files)** | `vue/tests/unit`, `package.json` `test:unit` chain | Behavioural coverage of: device list parity, deploy-key actions, log paging store + History, build-log search, device settings, close-out/audit-gap invariants (route guard, logout reset, load errors, fetchProfile callers), login page, footer hostnames, env JSON validator, GitHub token scopes, transformers/enviros, table row contrast, milestone-v116, Cypress JUnit reporter. Plain node, offline, no browser. | Harness depends on `vue-template-compiler` + `vue/dist/vue.runtime.common.js` (Vue 2 only; both must leave the tree), `Vue.config.ignoredElements = [/^b-/]`, `require.context` fakes, ESM-strip-and-eval of `.js` modules, and `theme.scss` compiled with Bootstrap-4 variables. Needs a new harness (`@vue/compiler-sfc` + a Vue 3 renderer, or Vitest + `@vue/test-utils`) and a decision on whether to keep the "no build, plain node" property. The assertions (not the harness) are the parity spec: port them, do not delete them. Pure-logic ones (`env-json`, `github-token-scopes`, parts of `log-paging-store`, `cypress-junit-reporter`) are cheap. The SFC-rendering ones (`device-list-parity`, `deploy-key-actions`, `milestone-v116`, `close-out-v118`, `audit-gaps-v118`, `build-log-search`, `device-settings`, `transformers-enviros`) are the expensive ones. | **LOAD-BEARING** |
| PS-08 | **`test:csp`, `test:csp:dist`, `test:csp:browser`** | `tests/security/csp.cjs`, `csp-browser.cjs` | `csp.cjs` (static): parses the CSP out of `default.conf`, forbids unsafe-inline/eval/data/blob/wildcards in `script-src`, requires `script-src-attr 'none'`, scans `public/` and `dist/` HTML for inline scripts, `on*=` handlers and `javascript:` URLs. `--dist` runs inside the Docker build (`yarn build && yarn test:csp:dist`), so it gates the image. `csp-browser.cjs` (Playwright, optional): serves `dist` under the real CSP, fixtures all API and Rollbar traffic, covers login success/failure, OAuth links, password reset, dashboard render, Rollbar delivery to a fixture, Crisp stays disabled, toast + calendar render, and positive controls that inline script and event attributes are blocked. | `csp.cjs` is framework-agnostic and should keep working if `index.html` location is handled (it walks `public/`; the Vite `index.html` will be at root, so add root to the walk or the dist-only check becomes the only real one). `csp-browser.cjs` must be rewritten: `el.__vue__` -> `el.__vue_app__`, `$toasted` / `v-calendar` probes replaced by whatever the new toast lib is (calendar probe can go, v-calendar is dead), `$rollbar` lookup via `app.config.globalProperties`, bundle filename regex. | **LOAD-BEARING** (gates the Docker build) |

### Permitted non-parity changes (replaces "Differentiators"; only what the stack swap forces)

| Change | Why allowed | Constraint |
|--------|-------------|-----------|
| Bootstrap 4 -> 5 visual deltas (spacing, form controls, modal chrome, switch checkboxes) | Forced by the UI library swap (design doc non-goal: no redesign beyond this) | Contrast and focus behaviour must not regress; table state colors re-checked |
| Toast look and position | `vue-toasted` is unmaintained | Same trigger sites (5), same messages, 2 s duration for confirmations |
| Editor chrome (CM6 theme, gutter) | CM5 -> CM6 is a rewrite | Same language mode, line numbers, fixed 400 px height, same dirty/save semantics |
| Chart.js 2 -> 4 rendering differences | Library upgrade | Same 7/31/365 axis, same data, empty-state text unchanged |
| Footer/date relative-time wording (moment -> dayjs `fromNow`) | moment is being dropped | Same "x minutes ago" style |
| Removing dead UI code (Map, AreaChart, Calendar, Sparklines, Form, NotificationsDemo, layoutMixin, screenHelper, animated-number, global `apexchart`/`VCalendar` registration) | Not reachable from any route or import | Confirm with a one-time reachability check (import graph + Cypress run) before deleting |

### Anti-Features (do not build or port)

| Anti-feature | Why tempting | Why problematic | Alternative |
|--------------|--------------|-----------------|-------------|
| Porting amCharts 5 / apexcharts 4 / v-calendar 3 | They are listed in the design doc's replacement table | The Vue 2 components using them are unreachable; porting adds bundle weight, CSP surface and a rewrite for nothing | Delete the dead components and the global registrations; drop the deps |
| `useLayout` composable replacing `layoutMixin` | Design doc item 7 | `layoutMixin` has no consumers | Delete |
| `@vue/compat` migration build | Smoothest core upgrade | BootstrapVue cannot run under compat; leaves a half-migrated app on a dead toolchain (design doc approach A) | Strangler rebuild (approach C) as already decided |
| Switching `<table>`-based pages to `b-table` during the port | bootstrap-vue-next has a table | Project decision (Phase 10): plain `<table>` + custom pagination everywhere; `b-table` is used nowhere | Keep plain tables so DOM and `data-cy` selectors stay stable |
| Persisting tokens to storage to "simplify" hydrate | Easier than cookie exchange | Tokens are memory-only on purpose (`auth-storage.js` scrubs legacy keys) | Port the hydrate flow verbatim |
| Bundling the full Vue compiler build, enabling `unsafe-eval`, or inlining the Vite bootstrap | Quick fix when a template fails | Breaks the CSP tests and the CSP posture | Fix the template; keep runtime-only |
| Renaming `VUE_APP_*` / Docker ARG names | Idiomatic `VITE_*` | Forces a lockstep CircleCI + Dockerfile change (design doc 6.8) | `define` map / alias at the Vite boundary; rename later as its own change |
| Re-enabling Crisp, adding a map, signup, admin search, `ADMIN-devcount`, or anything on the v1.x backlog | "While we are here" | Parity target is frozen; backlog items add unverifiable scope | Keep in `.planning/v1.x-backlog.md`; Vue 2 app is frozen to security-only (D2) |
| Rewriting the stores while converting them | Pinia invites it | Store behaviour is under unit cover; a rewrite invalidates the oracle | Mechanical Vuex -> Pinia, then refactor in a later milestone |
| Using `b-form-*` validation states / `:state` | Natural in the new library | There is zero use of `:state=` or `invalid-feedback` today; adding it changes UX | Keep the existing alert-based error display |

---

## Feature Dependencies

```
Vite toolchain + env/define bridge (PS-03, PS-04)
    └──> app boots under Vue 3 (CA-02)
            ├──> Pinia stores + api singleton (CA-01)
            │       └──> router guards + hydrate (CA-02) ──> admin guard + identity reset (CA-12)
            ├──> bootstrap-vue-next + Bootstrap 5 theme (PS-05)
            │       ├──> shell (CA-03) ──> every page
            │       └──> modal/confirm layer (CA-04, 05, 06, 07, 10, leave guard)
            ├──> @rollbar/vue + errorHandler (PS-02)
            └──> new test harness (PS-07) ──> parity of every CA via ported assertions

CA-10 BuildLogDialog ──required by──> CA-08 Dashboard, CA-04 Devices, CA-09 History
CA-04 Devices list ──shares──> List.vue, IconButton, PlatformBullet with CA-06 CRUD pages
CA-07 CodeMirror 6 ──independent of──> CA-08 Chart.js 4 (isolate both; they are the two library rewrites)
PS-01 CSP (default.conf + gluster) ──must change in lockstep with──> any dependency that adds/removes an origin
PS-06 Cypress + PS-08 CSP browser ──depend on──> stable data-cy hooks and a bootstrapped app
```

### Dependency notes

- **Modal/confirm layer is the keystone UI dependency.** `$bvModal.show/hide` (31), `msgBoxConfirm` (10), `@ok` + `preventDefault` (32) and 15 `b-modal` usages touch CA-04/05/06/07/10 and the two `beforeRouteLeave` guards. Settle one replacement pattern (and check bootstrap-vue-next supports `ok-only`, `ok-variant`, `@shown`/`@hide`/`@hidden`, preventable `ok`, `size`, focus-return) before any page slice.
- **Pinia + router init order is a hard prerequisite for CA-01/02/12.** The guard and `App.vue` both touch the auth store outside components.
- **The test harness blocks measurable parity.** Until a Vue 3 renderer-based harness exists, most unit assertions cannot run against ported pages, so build it in the toolchain slice, not at the end.
- **CSP lockstep:** `default.conf`, the gluster canonical CSP, and `test:csp*` change together, and any removed origin must be removed from both.

---

## MVP Definition (migration slice order)

### Launch with (earliest cutover-capable slice order, by dependency and risk)

1. **Toolchain + env contract + build gate** (PS-03, PS-04, part of PS-08): Vite builds, `define`/bridge for `VUE_APP_*`, build hash / environment / year reproduced, `test:csp:dist` green on the new `dist`, `NODE_ENV` pin resolved.
2. **Spike: bootstrap-vue-next completeness** (modal API, `b-form-tags`, `b-form-file`, tabs, dropdown, collapse, breadcrumb, tooltip) at a pinned version. Decision gate before sizing the UI slices (design doc 7).
3. **Core: Pinia + api singleton + router + guards + Rollbar + shell + auth pages** (CA-01, CA-02, CA-03, PS-02, CA-13): proves login -> dashboard -> logout -> deep-link and the session invariants.
4. **New test harness** (PS-07, PS-06 bootstrap): port the pure-logic unit specs immediately; port SFC-rendering specs alongside the page they cover.
5. **Simple pages** (CA-06, CA-11, CA-12) to flush out the modal pattern on low-stakes pages.
6. **Heavy pages** (CA-04, CA-05, CA-09, CA-10, CA-08).
7. **Library rewrites in isolation** (CA-07 CodeMirror 6, CA-08 Chart.js 4).
8. **Parity oracle sweep + cutover** (PS-06 full Cypress, PS-08 browser CSP, PS-01 gluster CSP in lockstep, perf budget), then flip with a rollback window.

### Add after validation (post-cutover, not in this milestone)

- [ ] Remove the `-legacy`-era browserslist/targets decision once usage is known
- [ ] Rename `VUE_APP_*` to `VITE_*` together with CircleCI/Dockerfile
- [ ] TypeScript on new code
- [ ] Re-tighten the in-image CSP to match gluster (SEC-CSP-05)

### Future consideration

- v1.x backlog items (ADMIN-search, AUTH-04 signup, ADMIN-devcount, HIST-flags, AUTH-bearer-null, CY-loginargs) stay deferred until the Vue 2 freeze lifts. `CY-loginargs` and `AUTH-bearer-null` are XS and could ride along only if the plan explicitly allows non-parity hygiene.

---

## Feature Prioritization Matrix

| Area | Regression impact | Port cost | Priority |
|------|-------------------|-----------|----------|
| CA-01 Session/auth/CSRF | HIGH | MEDIUM | P1 |
| CA-02 Bootstrap/router/guards | HIGH | MEDIUM | P1 |
| PS-03 Env contract, PS-04 build output | HIGH (silent) | LOW-MEDIUM | P1 |
| PS-02 Rollbar scrubbing + error hook | HIGH (security) | LOW | P1 |
| PS-01 CSP lockstep | HIGH (security) | LOW | P1 |
| PS-07 / PS-06 / PS-08 test harnesses | HIGH (oracle) | HIGH | P1 |
| CA-04 Devices list | HIGH (destructive actions) | HIGH | P1 |
| CA-05 Device detail | HIGH | HIGH | P1 |
| CA-07 Transformers + CM6 | HIGH | HIGH | P1 |
| CA-09 History | MEDIUM-HIGH | MEDIUM | P1 |
| CA-10 Build-log dialog | MEDIUM | MEDIUM | P1 |
| CA-12 Admin/impersonation | HIGH (security-adjacent) | LOW-MEDIUM | P1 |
| CA-06 CRUD pages | MEDIUM | MEDIUM | P2 |
| CA-08 Dashboard + Chart.js 4 | MEDIUM | MEDIUM | P2 |
| CA-11 Profile | MEDIUM | MEDIUM | P2 |
| CA-03 Shell, CA-13 feedback primitives | MEDIUM | LOW-MEDIUM | P2 |
| PS-05 Sass/theme | MEDIUM (visual) | MEDIUM | P2 |
| Dead-code deletion | LOW | LOW | P1 (do first: shrinks scope) |

## Parity Surfaces Recap: LOAD-BEARING vs MECHANICAL

**Load-bearing (needs explicit parity walk and automated cover):** CA-01, CA-02, CA-04, CA-05, CA-07, CA-09, CA-10, CA-12, PS-01, PS-02, PS-03, PS-06, PS-07, PS-08, and the modal/confirm layer used by CA-04/05/06/07/10.

**Mechanical (port, then let existing assertions confirm):** `store/*` bodies (17 modules), `core/api.js`, `utils/*`, `cookies.js`, `auth-storage.js`, CA-03, CA-06 (per page), CA-11, CA-13, PS-04, `filters:` -> functions (4 pages), `Vue.set` removal, `beforeDestroy` -> `beforeUnmount`, `slot="…"` -> `v-slot` (11), `$listeners` (1 component).

## Open items for the roadmap (need a spike or a decision, not assumed)

- bootstrap-vue-next: pinned version and confirmation of `BModal` (ok-only, preventable ok, `ok-variant`, shown/hide events), `BFormTags`, `BFormFile`, `BTabs v-model`, `BNavItemDropdown` with custom button content, `BCollapse`, tooltip directive, `BFormCheckboxGroup switches`, `BFormSelect options`.
- `@rollbar/vue`: does it install its own `errorHandler`, and does `scrubFields`/`scrubTelemetryInputs` pass through unchanged; where is `$rollbar` exposed.
- Vite with `NODE_ENV=development` set in the environment: confirm whether `vite build` yields a production bundle; decide the Dockerfile change (this is also the PROJECT.md constraint "Fix NODE_ENV=development hardcode before any production deploy").
- Which toast library (or a 30-line custom one) replaces `vue-toasted`, given 5 trivial call sites and CSP constraints.
- Confirm the dead-code list with an import-graph check; confirm nothing references them through dynamic `import()` or CSS.
- Unit-harness choice (Vitest + `@vue/test-utils` vs `@vue/compiler-sfc` + plain node) and whether Cypress goes straight to the current major in the same milestone or after cutover.
- Gluster canonical CSP location and owner are outside this repo; the plan must name who edits it and when (lockstep with `default.conf`).
- PROF-04 negative case (non-admin account) and DASH-04 zip-download walk (blocked on `OPS-builder-broken`) remain unverified at v1.999; parity "verified" for those two means "no worse than Vue 2".

## Sources

- `.planning/PROJECT.md`, `.planning/MILESTONES.md` (v1.999 delivered scope), `docs/superpowers/specs/2026-11-20-vue3-migration-design.md` (approved design, operator decisions D1/D2). HIGH confidence.
- `vue/src/**` (main.js, Routes.js, App.vue, store/*, core/api.js, utils/*, pages/*, components/*) read directly; usage counts from grep over `vue/src`. HIGH.
- `vue/vue.config.js`, `vue/Dockerfile`, `vue/default.conf`, `vue/package.json`, `vue/perf-budget.json`, `vue/cypress.json`, `.circleci/config.yml` (job names only). HIGH.
- `vue/tests/security/{README.md,csp.cjs,csp-browser.cjs}`, `vue/tests/unit/*.cjs` headers, `vue/cypress/integration/*`, `vue/cypress/support/*`. HIGH.
- Library behaviour claims (bootstrap-vue-next, @rollbar/vue, Vite env handling, Vue Router 4 API removals, Chart.js 4 option names, Bootstrap 5 class renames) come from general knowledge, not fetched docs in this pass. MEDIUM; each is listed above as a spike or verification item.
