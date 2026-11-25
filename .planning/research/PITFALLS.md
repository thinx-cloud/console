# Pitfalls Research

**Domain:** Vue 2.6 / BootstrapVue 2 / Vuex 3 / vue-cli SPA to Vue 3.5 / Vite / bootstrap-vue-next / Bootstrap 5.3 / Pinia / vue-router 4 migration (strangler, parity non-negotiable). Operational IoT console.
**Researched:** 2026-11-25
**Confidence:** HIGH on bootstrap-vue-next coverage and on repo-specific findings (read from the package tarball and the source). MEDIUM on a few runtime behaviours marked inline (verify in the first phase).

Phase labels used below are suggestions so the roadmapper can map them. Rename freely:

| Label | Meaning |
|-------|---------|
| **P0 Parity oracle** | Done on the Vue 2 app first: stable selectors, test harness that can run against either app, Vue-warning-fails-test gate. |
| **P1 Toolchain + shell** | Vite, env contract, Dockerfile/CI contract, `createApp`, router 4, Rollbar, layout. |
| **P2 State** | Vuex 3 to Pinia (or Vuex 4 first). |
| **P3 UI primitive layer** | One wrapper layer over bootstrap-vue-next (confirm, modal, toast, alert, tabs) plus the Bootstrap 5.3 theme. |
| **P4 Page ports** | View groups ordered by risk. |
| **P5 Charts / editor** | chart.js 4, CodeMirror 6. |
| **P6 Security + CI parity** | CSP, Rollbar scrub, tests wired into the CI gate. |
| **P7 Cutover** | Single flip, rollback window. |

---

## Verified finding that sizes the UI slice: bootstrap-vue-next coverage

**Verdict: YES, a pinnable version ships every component this app uses. Nothing has to be hand-built as a component.** What must be hand-built is an *imperative-dialog and event-contract adapter layer*, because the API shape differs, not because components are missing. Confidence: HIGH (read from the published `bootstrap-vue-next@1.3.0` tarball, its `.d.ts` types, and the project's own `migration-data` docs; cross-checked against the npm registry).

- **Stable, not 0.x.** `1.0.0` shipped 2026-08-18; `1.3.0` is current (published 2026-11-24, one day before this research). 271 published versions, 1.x releases roughly every 1 to 3 weeks. None of the 1.x GitHub release notes is labelled breaking, but `1.2.5` changed the build ("externalizes runtime dependencies") and `1.2.4`/`1.2.3` changed show/hide and orchestrator settle behaviour, which is exactly the modal/toast machinery this app leans on. **Pin an exact version (not a caret) and re-run the parity suite on every bump.** Older blog posts calling it "pre-1.0, feature-incomplete" (dev.to, Oct 2025) are stale.
- **Peers:** `vue ^3.5.13`, `bootstrap ^5.3.0` (CSS/SCSS only; do not import Bootstrap's JS bundle). `vue-router` and `@internationalized/date` are *optional* peers (the date field components are not used here). Runtime deps pulled in: `reka-ui`, `@floating-ui/*`, `@vueuse/core ~14.2`, `focus-trap`. That is a larger transitive surface than BootstrapVue had, relevant to the "fewer dependency CVEs" goal; keep the lockfile tracked and scanned.

| This app uses | In bootstrap-vue-next 1.3.0 | Work needed |
|---|---|---|
| `b-modal` (15 tags), `$bvModal.show/hide` (31 sites), `@ok` + `bvModalEvt.preventDefault()` (16 sites), `msgBoxConfirm` (10 sites) | `BModal` present; `ok`/`cancel`/`close`/`esc`/`backdrop` events carry a `BvTriggerableEvent` with `preventDefault()`; `useModal()` replaces `$bvModal` | **Medium, mechanical but wide.** No `$bvModal`, no `msgBoxConfirm`/`msgBoxOk`, no `$root.$emit('bv::show::modal')`. See Pitfall 2. |
| Form validation states (`b-form-group` `state`, `invalid-feedback`) | `BFormGroup` (`state`, `invalidFeedback`, `validFeedback`, `description`, `labelCols*`), `BFormInvalidFeedback`, `BFormValidFeedback`, `BFormInput state` all present | **Low risk here: this app uses zero `:state=` bindings.** Validation is hand-rolled (`required`, `aria-invalid`, `aria-describedby`, server-reason text). Bootstrap 5 `:invalid`/`.was-validated` behave like 4. |
| Tables | `BTable`, `BTableSimple`, `BTableLite` present | **Not needed.** The app deliberately uses plain `<table>` (Phase 10 decision, 0 `b-table` usages). Do not introduce `BTable`. |
| Breadcrumbs (33 refs) | `BBreadcrumb` + `BBreadcrumbItem` (`to`, `active`, `text`) present | Low. `html` prop gone (use slot); the app does not use it. |
| Tabs (`b-tabs` 5, `b-tab` 19) | `BTabs`, `BTab` present | **Behaviour trap:** `v-model` is now the active tab **id (string)**; the index is `v-model:index`. History.vue binds a number to `v-model`. See Pitfall 3. |
| `b-alert` (37) | `BAlert` present | `@dismissed` (14 sites) does not exist. See Pitfall 3. |
| `b-form-checkbox` (19), `b-form-select` (5), `b-form-tags` (1), `b-form-file` (1), `b-form-textarea` (3) | all present | `@change` payload differs. `BFormSelect` object-as-options never existed. See Pitfall 3. |
| `b-input-group-append/prepend` (33 template refs) | `BInputGroup` with `append`/`prepend` slots/props; `BInputGroupText` | Markup rewrite; the `-append`/`-prepend` *components* are gone (Bootstrap 5 removed them). |
| `b-form inline` (Rsakeys) | `BForm` has only `floating`, `id`, `novalidate`, `validated` | No `inline`. Rebuild with `d-flex`/`row g-*`. |
| `b-navbar`, `b-nav-item-dropdown`, `b-dropdown`, `b-collapse`, `b-list-group` (68), `b-card` (38), `b-badge`, `b-spinner`, `b-tooltip`/`v-b-tooltip` (7) | all present | `right` becomes `end`; tooltip directive works but registration is explicit. |
| `$toasted` (vue-toasted) | `BToast` + `useToast()` (needs `BApp`); `1.3.0` fixed `create()` before the orchestrator mounts | **Use `useToast()` instead of a new toast dependency.** See Pitfall 12. |

Net sizing consequence: the UI slice is "port 41 `.vue` files through a thin wrapper layer plus a class/event codemod", not "build missing components". The expensive part is the **silent behavioural differences** (Pitfalls 1 to 4), which no build step catches.

---

## Critical Pitfalls

### Pitfall 1: Vue 2 template/script constructs that compile cleanly in Vue 3 and fail silently at runtime

**What goes wrong:**
The Vue 3 compiler accepts a lot of Vue 2 syntax without an error and produces wrong behaviour. Verified in this research by compiling a Vue 2 snippet with `@vue/compiler-dom@3.5`: `{{ device.lastupdate | fromNow }}` compiles with **zero compiler errors** to `_ctx.device.lastupdate | _ctx.fromNow` (bitwise OR), so "Last seen" renders `0` in production. Found in this repo:
- Filters: `filters:` blocks in 4 pages (`Devices`, `DeviceDetail`, `History`, `Visits`) and ~10 template pipes (`| fromNow`, `| shortDate`, `| formatDate`).
- `beforeDestroy` in 3 components (`BuildLogDialog`, `ImpersonationBanner` which owns a countdown `setInterval`, `DeviceDetail`). Vue 3 never calls it (renamed `beforeUnmount`), so timers leak and the impersonation countdown keeps ticking after navigation.
- `this.$router.currentRoute.path` and `$router.onReady` in `App.vue`: `currentRoute` is a ref in router 4 (`.value`), `onReady` is `isReady()`. Wrong path or a thrown TypeError during boot.
- `$listeners` (3 sites, `IconButton` with `inheritAttrs:false`): gone; listeners live in `$attrs` as `onX`.
- `.sync` (7 sites): becomes `v-model:prop` / `update:prop`.
- `slot="..."` (11 sites) and `slot-scope` (1): removed; `v-slot`.
- `Vue.set(this, ...)` (List.vue, Notifications.vue): `import Vue from 'vue'` fails loudly at build, but `this.$set`-style intent needs plain assignment.
- `Vue.config.ignoredElements = [/^b-/]` in the unit harness: removed (`compilerOptions.isCustomElement`).

**Why it happens:**
Vue 3 treats unknown identifiers as `_ctx.x` (undefined at runtime, a dev-only warning), unknown listeners as fall-through attributes, and renamed lifecycle hooks as ordinary unused options. Nothing fails the build; production strips the warnings.

**How to avoid:**
1. In **P0**, add `eslint-plugin-vue` (v9/10 `vue3-essential` + `vue3-strongly-recommended`) and run it against the *Vue 2 source* as a migration linter with these rules as errors: `vue/no-deprecated-filter`, `vue/no-deprecated-destroyed-lifecycle`, `vue/no-deprecated-dollar-listeners-api`, `vue/no-deprecated-dollar-scopedslots-api`, `vue/no-deprecated-slot-attribute`, `vue/no-deprecated-slot-scope-attribute`, `vue/no-deprecated-v-bind-sync`, `vue/no-deprecated-v-on-native-modifier`, `vue/no-deprecated-vue-config-keycodes`, `vue/no-deprecated-functional-template`, `vue/no-deprecated-props-default-this`. The repo's current ESLint is `plugin:vue/essential` v8 only.
2. Replace the 4 filters with methods/`computed` **before** the port, in the Vue 2 app, behind the existing parity specs.
3. Make **any `[Vue warn]` a test failure** in the new app's Cypress run (`Cypress.on('window:before:load', w => spy on w.console.error/warn)` and fail the test) and in the CI browser CSP test. This single gate catches `undefined _ctx.x` render-time warnings that production hides.
4. Grep gate in CI for `beforeDestroy|destroyed|\$listeners|\$scopedSlots|\.sync|slot-scope|Vue\.set|\$on\(|\$off\(` in the new tree.

**Warning signs:** Cells showing `0` or `NaN`; timers or banners persisting after navigation; Cypress passes while the console is full of `[Vue warn]`.

**Phase to address:** P0 (lint + warning gate + filters removed on Vue 2), P1 (grep gate), enforced through P4.

---

### Pitfall 2: The `$bvModal` imperative API is gone and its replacement only works inside `setup()` (confirm-on-leave in the router guard breaks)

**What goes wrong:**
The app has 41 `$bvModal` references: `show(id)`/`hide(id)` (31), `msgBoxConfirm` (10 sites: Profile, Rsakeys x2, AdminUsers x2, `utils/confirmLeave.js`, ...), and `@ok` handlers that call `bvModalEvt.preventDefault()` (16) to keep a dialog open during an async save. bootstrap-vue-next removed `$bvModal`, `msgBoxOk`, `msgBoxConfirm` and the `$root.$emit('bv::show::modal')` bus. The replacement `useModal()` **throws** `"useModal() must be called within setup(), and BApp, useRegistry or plugin must be installed/provided"` (read from `useModal/index.mjs`), and `create()` throws unless `<BApp>` is mounted. `utils/confirmLeave.js` calls `vm.$bvModal.msgBoxConfirm(...)` from `beforeRouteLeave` (Device Detail, TransformerEditor): there is no setup context there. A naive port leaves the unsaved-changes guard either throwing (route change blocked or crashing) or silently resolving "leave" (data loss on a console that edits transformer code and device settings).

Other modal behaviour differences:
- `lazy` defaults to `false`: body content is mounted while the modal is hidden. BootstrapVue only rendered a non-static modal's content while shown. Consequences: duplicate element ids (`#rename-key-name`, `#apikey-alias`) in the DOM, `required` fields in hidden forms, form state not reset on re-open, and Cypress `should('not.exist')` assertions failing. Use `lazy` + `unmount-lazy` on every modal to get BootstrapVue's lifecycle.
- Modals teleport to `<body>` by default (`static` prop removed; `teleport-disabled` instead). Scoped styles and `::v-deep`-style overrides for modal internals stop applying.
- Prop renames: `hide-footer`->`no-footer`, `hide-header-close`->`no-header-close`, `auto-focus-button`->`focus="cancel"`, `no-enforce-focus`->`no-trap`, `title-sr-only`->`title-visually-hidden`; slot names `modal-footer`->`footer`, `modal-title`->`title`, etc. (`@hide`/`@hidden`/`@shown` events still exist; `trigger` `'headerclose'` is now `'close'`.) The app's "Keep editing is focused, Enter never discards" contract in `confirmLeave.js` depends on `autoFocusButton: 'cancel'`.

**Why it happens:**
The new library moved global dialogs to an orchestrator (`BApp` + composable) that is injection-based by design.

**How to avoid:**
- Build **one** `useConfirm()` service in **P3** (resolves `true` only on explicit OK, `false` for dismiss/Esc/backdrop/throw, preserving the existing contract documented in `confirmLeave.js`). Call `useModal()` once in the root component's `setup()` and `provide` the confirm function; the router guard and Options-API components obtain it via `inject` or an `app.runWithContext()` captured reference. Do not scatter `useModal()` calls.
- Wrap all 15 `<b-modal>` in either a project `AppModal` component that defaults `lazy unmount-lazy` and the renamed props, or add those props mechanically. Keep every `id`, `data-cy` and handler name unchanged.
- Mount `<BApp>` at the root before any page is ported; register with `createBootstrap()`; decide global component registration (keeps `<b-button>` kebab tags working; costs tree-shaking) vs resolver.
- For each of the 16 `@ok` + `preventDefault` sites, keep the pattern but add a Cypress spec for "stays open on failed save, closes on success".

**Warning signs:** Console errors mentioning `useModal() must be called within setup()`; Cypress timing out on `#id` inside a modal; the "unsaved changes" prompt not appearing; duplicate-id accessibility warnings.

**Phase to address:** P3 (wrapper + `useConfirm`), verified per page in P4. Do this before porting any page that has a modal.

---

### Pitfall 3: Same-named props and events with different semantics (silent, no build error)

**What goes wrong:** Verified against the 1.3.0 types and compiled chunks.
- **`@dismissed` on `b-alert`: 14 sites** (`@dismissed="error = null"`). bootstrap-vue-next's alert emits the show/hide family (`close`, `closed`, `hide`, `hidden`, `update:modelValue`), not `dismissed`. Vue 3 passes the unknown listener as a fall-through attribute without a warning. Result: the alert hides itself but `error`/`message` stays set, so the *next* identical error never re-shows (the `v-if` stays true and the internal model stays hidden). Error banners are the primary failure feedback in this console.
- **`b-tabs v-model`:** `modelValue?: string` (tab id), `index?: number` (`v-model:index`). `History.vue` binds the numeric `activeTabIndex` to `v-model` and routes `audit`/`builds` by index. A port that keeps `v-model` breaks deep links to `/app/history/builds`.
- **`@change` on `b-form-checkbox` (19 usages, handlers like `checkAll(event)`, `changeCheck(event, item.id)`, `notificationChanged('info', $event)`):** `BFormCheckbox` declares only `update:modelValue`/`update:indeterminate`; the component forwards remaining attrs, including `onChange`, to the inner `<input>`, so the handler receives a **native `Event`**, which is always truthy, instead of BootstrapVue's checked value. Select-all and notification toggles would "work" while always saving `true`. Same class: `@input` on `b-form-input` now receives a DOM event, not the string (`@input="autoAlias"` must be re-checked). Convert every handler to `v-model` or `@update:model-value`.
- `b-nav-item-dropdown right` -> `end`; `b-form inline` has no equivalent; `b-input-group-append/prepend` components removed; `b-form-select` option objects (`options-as-object`) never implemented; `b-form-input` `trim`/`lazy`/`number` props -> `v-model.trim` etc.; `b-form-tags` advanced slot bindings no longer line up with `b-form-select` handlers.
- `variant="default"` (11 `b-button` sites, `ok-variant="default"` in modals): not in the new `ButtonVariant` union; renders class `btn-default`, which exists only if the custom `$theme-colors` map (it has `default:`) is carried into the Bootstrap 5 SCSS. Easy to lose; buttons render borderless and transparent.

**Why it happens:** The migration docs list renames, but event *payload* changes and removed event names are not compile-time visible in templates.

**How to avoid:**
- In **P3** write the "contract table" (component, prop/event, old semantics, new semantics, wrapper decision) from the official `migration-data` docs plus the 1.3.0 types, and implement it once in a wrapper layer (`AppAlert` re-emitting `dismissed`, `AppTabs` accepting `index`, `AppCheckbox` emitting a boolean on `change`). Then page ports are a rename of tag names only.
- A codemod handles tag/prop renames; **events and `v-model` are reviewed by hand** with a per-file checklist.
- Add one Cypress/unit assertion per behavioural contract (dismiss then re-trigger the same error; History tab deep link; select-all saves the right value).

**Warning signs:** Error banner appears once then never again; History opens on the wrong tab; checkbox toggles persist inverted values.

**Phase to address:** P3 (wrapper contracts), P4 (per-page checklist).

---

### Pitfall 4: Bootstrap 4 to 5.3 theme: the SCSS fails loudly in some places and degrades silently in others

**What goes wrong:**
- `styles/theme.scss` compiles Bootstrap 4 SCSS with a 279-line custom `_variables.scss` (Light Blue dark theme: `$gray-300: #595D78`, `$modal-content-bg: darken($default, 20%)`, custom `$theme-colors` including `default`, `inverse`, `*-light`) plus `bootstrap-vue/src/index`. Bootstrap 5.3 derives CSS custom properties (`--bs-body-bg`, `--bs-border-color`, `--bs-table-*`, `--bs-emphasis-color`) from those Sass variables. **Renamed or removed BS4 variables are ignored without error** (`$custom-*`, `$input-btn-*`, `$yiq-*`, many `$navbar-*`), so components drift visually; removed functions (`color-yiq`) fail the compile loudly.
- **The dark-theme contrast fix can regress invisibly.** `tests/unit/table-row-contrast.cjs` (G-26-1) compiles the real theme and *simulates the Bootstrap 4 cascade* for `table-striped > tr.table-warning/danger > td`. Bootstrap 5.3 paints rows with `--bs-table-bg-*` and an inset `box-shadow` trick, so the test's cascade model is invalid: either it fails for the wrong reason or (worse) passes while the rendered rows are unreadable (about 1.1:1 contrast originally).
- Sass: `@import` (used throughout, and by Bootstrap 5.3 itself) is deprecated in Dart Sass 1.80+ and slated for removal in Dart Sass 3; `darken()/lighten()/map-get/` division trigger deprecation floods (45 occurrences in the styles). The current devDependency is `sass ^1.49.9`; the project's own unit test imports `require('sass')`.
- Utility-class renames affect ~100+ sites: `ml-/mr-/pl-/pr-` (42), `float-left/right` (14), `sr-only` (16), `font-weight-*` (29), `text-monospace`, `input-group-append/prepend` (16), `.close` (12), `jumbotron` (2), `badge-*` (2). **A blind regex is dangerous:** the theme's own utilities such as `mr-xs`/`ml-xs` (in `_utils.scss`) are not Bootstrap 4 classes and must not be renamed. `ml-auto`/`mr-auto` (3) map to `ms-auto`/`me-auto`.
- Cypress selectors on Bootstrap 4 internals (`.custom-control-label` x8, `b-pane` x8, `.nav-tabs .nav-link` x16) change or disappear (`.form-check-label`; new tab pane markup).
- `theme.scss` pulls `fonts.googleapis.com` via CSS `@import url()`. Vite/esbuild CSS processing must keep that `@import` first in the output or the browser ignores it.

**Why it happens:** Bootstrap 5.3 changed from compile-time Sass maths to runtime CSS variables; this app customises the former heavily.

**How to avoid:**
1. In **P3**, treat the theme as its own slice: new `theme.scss` on Bootstrap 5.3, a *deliberate* port of each of the 279 variable lines (keep, rename, or drop with a note), `$theme-colors` ported with `default`, then a screenshot diff of every route in both apps at the same viewport (Cypress screenshots or Playwright) as the visual parity oracle.
2. Rewrite `table-row-contrast.cjs` to assert against *computed styles in a real browser* (the CSP browser harness already launches Chromium) instead of a hand-rolled cascade.
3. Class codemod: allowlist exactly the Bootstrap 4 utilities (`(m|p)[lr]-(0-5|auto|n[1-5])`, `float-(left|right)`, `text-(left|right)`, `font-weight-*`, `sr-only`, `badge-pill`, `no-gutters`, `form-row`, `custom-*`, `.close`, `data-toggle|target|dismiss`); never match `-xs/-sm`-style theme utilities.
4. Set `css.preprocessorOptions.scss.silenceDeprecations: ['import', 'global-builtin', 'color-functions', 'mixed-decls', 'legacy-js-api']` (and `quietDeps`) so real errors stay visible, and plan the `@use` conversion as post-cutover debt.
5. Do not import Bootstrap's JS; bootstrap-vue-next implements behaviour. Import `bootstrap-vue-next/dist/bootstrap-vue-next.css` *after* the Bootstrap SCSS.

**Warning signs:** Tables/dropdowns/modal backgrounds look "almost right"; focus rings missing; contrast test passes after the theme swap without being edited.

**Phase to address:** P3 (theme + contrast oracle), P4 (class codemod per page group).

---

### Pitfall 5: The build-time env contract and deployment pipeline break silently under Vite

**What goes wrong:**
- **`process.env` does not exist in the browser under Vite.** 14 references in `main.js`, `mixins/hostnames.js`, `AppFooter.vue` (`VUE_APP_API_HOSTNAME`, `_CONSOLE_`, `_LANDING_`, `_ROLLBAR_ACCESS_TOKEN`, `_CRISP_WEBSITE_ID`, `_ENVIRONMENT`, `_BUILD_HASH`, `_BUILD_YEAR`, `NODE_ENV`). Left as is, `main.js` throws `process is not defined` at module evaluation (a white screen; loud but only in a browser).
- **`ENV NODE_ENV=development` in `vue/Dockerfile` is a bigger problem under Vite than under vue-cli.** Vite docs (verified): `NODE_ENV=development vite build` yields `NODE_ENV=development` with `import.meta.env.PROD === false`. The production bundle would ship Vue's dev build (warnings, devtools hooks, larger/slower) and any `import.meta.env.DEV` branch. The Dockerfile comment and `vue.config.js` already document that this pin is why Rollbar mislabels environments today. Also `hostnames.js` skips `fixUrlProtocol` for the API URL when `NODE_ENV === 'development'`, i.e. that branch is **live in production today**; changing NODE_ENV changes behaviour unless the condition is rewritten deliberately.
- **`vue.config.js` derived logic must be reproduced** (design doc section 6.8): (a) build hash precedence `VUE_APP_BUILD_HASH` -> `CIRCLE_SHA1` -> `git rev-parse --short HEAD`, cut to 7 chars, `'dev'` fallback; (b) `ENVIRONMENT` -> `VUE_APP_ENVIRONMENT` (only `'production'` maps to production); (c) `VUE_APP_BUILD_YEAR` from UTC clock. Also `lintOnSave`, `productionSourceMap:false`, and `devServer.proxy: 'https://console.thinx.cloud'` (a webpack-dev-server *string* proxy proxies everything; Vite's `server.proxy` needs path keys, so `/api` must be listed or local dev and `yarn test` fail with CORS).
- **Non-prefixed vars are not exposed**: CircleCI passes `ENVIRONMENT`, `ROLLBAR_ACCESS_TOKEN`, etc.; only prefixed names reach the bundle. Use `envPrefix: 'VUE_APP_'` (keeps the Dockerfile ARG/ENV names and CircleCI `--build-arg` list in `.circleci/config.yml` unchanged) and compute the derived values with `define` in `vite.config.js`. Vite loads `.env` only after the config is evaluated, and shell variables take precedence, so assigning `process.env.VUE_APP_*` inside the config works but explicit `define` is clearer and testable.
- **Imports that webpack tolerated:** 54 extensionless `.vue` imports (`@/components/Layout/Layout`) fail in Vite (default `resolve.extensions` excludes `.vue`); `@` alias must be declared; `require('@/assets/...')` in `Header.vue:97` and `Profile.vue:252` (including a dynamic template-literal `require`) is **not** transformed by Vite and fails only when the avatar-fallback code path runs.
- **CI/Docker contract is by script name and lives in the parent repo.** `.circleci/config.yml` job `test-vue-console` runs, from `services/console/vue`: `yarn install --frozen-lockfile`, `yarn test:unit`, `yarn build:perf`, `yarn test:ci`; the Dockerfile runs `yarn build && yarn test:csp:dist` and globally installs `@vue/cli-service`. A parent-repo `thinx-staging` push **is** the production deploy. Renaming a script or moving the app to a sibling directory changes the gate without anyone noticing, or fails the pipeline mid-migration.
- `perf-budget.json` matches `^js/(app|chunk-vendors)(-legacy)?\.[a-f0-9]+\.js$`; Vite emits `assets/index-<hash>.js`. The spotter would measure nothing and pass. Budgets (7.9 MB total JS) are also vacuously loose for a build that drops amCharts/apexcharts/moment.
- The Vite default build target is modern-only (no `-legacy` bundle); the current `browserslist` (`> 1%, last 2 versions`) implies wider support. That is a behaviour change to decide, not a default to accept.

**Why it happens:** The env contract is implicit (webpack `DefinePlugin` of `VUE_APP_*` plus Node-side derivation), spread over `vue.config.js`, Dockerfile, CircleCI and the Vue code.

**How to avoid:**
- **P1 first deliverable:** a single `src/config/env.js` that is the *only* reader of `import.meta.env`/`define` constants and exports `{ apiHostname, consoleHostname, landingHostname, rollbarToken, environment, buildHash, buildYear, isProd }`. Components import from it. This also fixes the unit harness problem in Pitfall 7 (stub one module).
- Keep every `VUE_APP_*` name and `--build-arg`; change **nothing** in `.circleci/config.yml` or `vue/Dockerfile` ARG lines for the env contract. Fix `ENV NODE_ENV=development` in the same change (set `NODE_ENV=production` for the build; derive environment label only from `ENVIRONMENT`), and rewrite the `hostnames.js` condition explicitly so production behaviour is identical.
- Contract tests, run in CI against the *built* `dist/`: grep that the bundle contains the expected hash/year/environment strings for a fixed `ENVIRONMENT=production` build and `development` build (the existing `env-json.cjs`/`footer-hostnames.cjs` idea, moved to the artifact), and that no `process.env` string survives.
- Keep script names `build`, `test:unit`, `test:csp:dist`, `build:perf`, `test:ci`, `serve`, `cy:*` identical in the new `package.json`; update `perf-budget.json` patterns and re-baseline.
- Build the new app in a **sibling directory with its own job** until P6; add it to the gate (`test-vue-console` requires) before cutover.

**Warning signs:** Rollbar events labelled `development` after cutover (this is the *current* wrong label, so compare against it, not against "production"); footer shows `dev`/blank year; production console showing Vue dev-mode banner; avatar broken only when the gravatar fails.

**Phase to address:** P1 (all of it), P6 (CI gate and perf budget), P7 (post-flip Rollbar check).

---

### Pitfall 6: The Vue-2-shaped test and security harness is itself a migration cost, and it is the parity oracle

**What goes wrong:**
- All 17 `tests/unit/*.cjs` are plain-Node scripts that parse SFCs with `vue-template-compiler`, strip `import` lines with a regex, evaluate the Options-API object with `new Function`, then call `def.data.call({})`, `def.computed[...]`, `def.methods[...]` and use `vue/dist/vue.runtime.common.js` plus `Vue.config.ignoredElements = [/^b-/]`. They also compile the real `theme.scss`. None of this survives a Vue 3 / `<script setup>` / `import.meta.env` port. Several tests (`footer-hostnames`, `env-json`) mutate `process.env.VUE_APP_*` and assume the component reads it.
- `tests/security/csp-browser.cjs` finds the app via `el.__vue__` (Vue 2 internal), reads `vm.$toasted` and `vm.$rollbar`, and renders `v-calendar`/`vue-toasted`. The ops memory documents the *same* `__vue__.$rollbar` path as the official way to verify Rollbar delivery. Vue 3 exposes `#app.__vue_app__` instead.
- Cypress is 9.5.4 with `cypress.json`, `integration/*.spec.js` (16 specs, ~400 `data-cy` hooks) and `plugins/index.ts`. Current Cypress is 16.3.0 (requires Node `^22 || ^24 || >=26`; the Docker stage's Node 22.15 qualifies). Migration steps are all breaking: `cypress.config.js`, `e2e` folder / `specPattern` for `*.spec.js`, `setupNodeEvents` instead of `pluginsFile`, `supportFile`, and **`testIsolation` is on by default since v12**: each test starts at `about:blank` with cookies/localStorage/sessionStorage cleared. Specs and `commands.ts` written around "Cypress 9 does not clear sessionStorage between tests" (documented in `commands.ts`) and around state carried across `it()` blocks will break; the `saveLocalStorage/restoreLocalStorage` helpers are partly obsolete. No `cy.route/cy.server` usage (good, only `cy.intercept`, 42 sites).
- Some specs assert on Bootstrap/BootstrapVue DOM (`.custom-control-label`, `b-pane`, `.nav-tabs .nav-link`, `.modal-footer`, `.alert-success`) rather than `data-cy`.

**Why it happens:** The tests were written for speed and offline execution against Vue 2 internals, which makes them excellent regression tools for Vue 2 and useless oracles for Vue 3 without a harness change.

**How to avoid:**
- **P0 (on the Vue 2 app, before any port):** move every Cypress selector that touches framework classes to `data-cy`, so the *same unchanged spec suite* runs against both apps. Upgrade Cypress and its config on the Vue 2 app first (Cypress 16 against Vue 2 works) so the migration of the test runner is decoupled from the migration of the app. Verify `testIsolation` fixes on the old app.
- Convert the 17 unit tests to one mechanism that works for both: either behaviour tests with `@vue/test-utils` + `vitest` (mount, assert), or keep the source-text assertions but parse with `@vue/compiler-sfc`. Prefer behaviour tests; keep the source-text style only for true invariants.
- Port `csp-browser.cjs` to read `#app.__vue_app__` and expose `app.config.globalProperties.$rollbar` (and the toast function) so the documented verification path and the test keep working. Update the ops note that currently documents the `__vue__` one-liner.
- Keep the Vue 2 suites green until cutover; the new app must pass the *same* Cypress specs before it is allowed into the CI gate.

**Warning signs:** Plans that say "rewrite tests after porting"; a unit-test count that drops during the migration; Cypress specs edited in the same commit as the page they test.

**Phase to address:** P0 (selectors, Cypress upgrade, harness decision), P6 (all suites in the CI gate).

---

### Pitfall 7: Vuex 3 to Pinia: conversion is not mechanical in this store layer

**What goes wrong:**
- **`this.$api` is injected onto the Vuex store instance** (`store.$api = Api` in `main.js`) and used inside actions *and mutations* (`auth.setAccessToken` calls `this.$api.setAccessToken`). Pinia has no mutations; side effects must move into actions, and `$api` must be added with `pinia.use(({ store }) => { store.$api = Api })` **before the first store is instantiated** (or the router guard's first call sees `undefined`).
- All 15 modules are `namespaced`; 46 `mapActions`/37 `mapGetters` call sites use string paths (`'transformers/getByUtid'`). Pinia's maps take the store function, not a namespace string; each call site changes.
- **Project convention (Phase 6 G1): `mapGetters` in `methods:`, never `computed:`** (it broke `Notifications.vue` with `getBuildLog is not a function`). Pinia's `mapState` returns computed-style functions; placed in `methods` it behaves the same, but an LLM-assisted or codemod port will "fix" it into `computed`, reintroducing the G1 bug. Keep the convention and write it into the port checklist.
- **Router guard and App.vue read the store as a module singleton** (`store.state.auth.accessToken`, `store.dispatch('auth/hydrateSession')`, `store.dispatch('profile/fetchProfile')`). With Pinia, calling `useAuthStore()` at module top level in `Routes.js` throws "getActivePinia was called with no active Pinia"; it must be called inside the guard after `app.use(pinia)`, or the pinia instance passed explicitly.
- Cross-module calls (`dispatch('clearSession')` chokepoint, identity switches that reset `profile` in five places, impersonation re-hydration) become `useOtherStore()` calls inside actions. Module-level imports between stores can create circular-import failures; call `useX()` lazily inside the action.
- Module-private state in `auth.js` (`expiryTimerId`, `hydratePromise` shared by guard, `App.vue`, `Login.vue`) must survive the rewrite as module-level variables, not store state. `isAdminSession()` relies on "profile is `{}` means not loaded" and on every identity switch resetting it (48.1-REVIEW WR-01): a Pinia port that initialises `profile` to `null` changes that shortcut.
- Store unit tests (`log-paging-store`, `device-list-parity`, `transformers-enviros`, ...) call `mutations.x(state, ...)`/`actions.x({ state, commit })` directly on the Vuex module shape. They all need rewriting.
- Dependency note: `pinia@4.1.0` (current `latest`) declares `@vue/devtools-api ^8.2.1` as a **non-optional peer**; this repo installs with **yarn classic** (`yarn install --frozen-lockfile`), which does not auto-install peers. `pinia@3.0.4` only needs `vue ^3.5.11`. Pin 3.0.x or add `@vue/devtools-api` explicitly, and verify with the real Docker install. (MEDIUM: peer declaration verified, runtime effect not exercised.)

**Why it happens:** Vuex's global singleton plus `this`-bound store hack hides coupling that Pinia makes explicit.

**How to avoid:**
- Do it in **its own phase (P2)**, after the Vue 3 shell and UI layer run, and before page ports that depend on stores. Vuex 4 supports Vue 3 and runs these namespaced modules, `mapGetters`-in-methods convention and `this.$api` unchanged; using `vuex@4` for the first cutover candidate and converting module by module afterward (Pinia and Vuex can coexist in one app) is the lower-risk sequence if schedule pressure appears. Decide explicitly; do not do UI-library swap and store swap in the same diff.
- Convert `auth` and `profile` first, with the guard and `clearSession` chokepoint covered by Cypress (login, logout, expiry timer, cold-reload cookie re-mint, impersonation banner, non-admin redirect). They are the security-critical modules.
- Add a `useApi()`-style accessor so stores do not rely on `this.$api` typing; keep one `Api` instance.

**Warning signs:** `Cannot read properties of undefined (reading '$api')` on first request; guard letting an unauthenticated route through or looping to `/login`; `getX is not a function` on pages.

**Phase to address:** P2 (with auth/profile first), P4 for page-side `map*` conversions.

---

### Pitfall 8: Rollbar: the planned `@rollbar/vue` does not exist, and the scrub/telemetry/environment config is security-relevant

**What goes wrong:**
- `@rollbar/vue` returns **E404 from the npm registry** (checked 2026-11-25). The design doc names it. Rollbar's own Vue docs for Vue 3 use the plain `rollbar` package (current 4.2.1) with a hand-written plugin: `app.config.errorHandler = (err, vm, info) => rollbar.error(err, { info })`, `app.provide('rollbar', rollbar)`. `vue-rollbar@1.0.0` is Vue 2 only and bundles `rollbar` 2.26.4, a **two-major jump** to 4.x.
- The current setup carries privacy-relevant options that Rollbar's Vue 3 docs page does not mention: `scrubFields` (`api_key`, `apikey`, `authorization`, `jwt`, `owner_api_key`, `refresh_token`, `session_key`, `token`), `scrubTelemetryInputs: true`, `captureUncaught`, `captureUnhandledRejections`, `payload.environment`, `payload.client.javascript.code_version`, `source_map_enabled:false`. Option names and defaults can change across two majors; a silent change would ship tokens or typed secrets in telemetry from a console that handles API keys and deploy keys.
- Token guard `^[0-9a-f]{32,}$` must stay unpinned in length (96-hex classic vs 32-hex Vue token; memory `rollbar-wiring`).
- CI `ENVIRONMENT` is not `production` today, so every event is `development`. A port that "fixes" this in code only moves the problem; a port that breaks the `ENVIRONMENT` mapping changes labels unannounced.
- Vue 3 `errorHandler` still does not see errors from outside render/watch/handlers; `captureUncaught` covers them, as today.
- Verification path changes: `Vue.rollbar`/`$rollbar` via `__vue__` is gone (Pitfall 6).

**How to avoid:**
- **P1:** `rollbar` as a direct dependency; `src/plugins/rollbar.js` with the existing config copied verbatim, `app.config.globalProperties.$rollbar = rollbar` for parity with the documented debug path, and the same `console.warn` when the token is absent.
- **P6:** a payload test: a browser test (reuse the CSP browser harness, which already intercepts Rollbar to fixtures) that raises an error with fields named `token`, `jwt`, `api_key` in request/telemetry data and asserts redaction in the delivered payload, on the **new** `rollbar` major. Keep `EXPECT_ROLLBAR=1`.
- Confirm the bundle has no Node-only Rollbar entry (`fs`, `request`, `process` references) after the first Vite build.
- After cutover, compare the `environment` label against the pre-cutover one (expected `development`; do not "fix" in the migration).

**Warning signs:** Build resolves `rollbar` to its server entry; payload fixtures contain `Authorization`/`token` values; Rollbar silent after cutover (zero requests on idle page is normal; an item must be raised).

**Phase to address:** P1 (wiring), P6 (scrub test), P7 (label check).

---

### Pitfall 9: CSP: no new origins are expected, but several things can break it, and it must change in lockstep in two places if it does

**What goes wrong:**
- The CSP lives in nginx `default.conf` (in-image copy, checked by `tests/security/csp.cjs`) **and** in the canonical gluster file bind-mounted over it in production. A change to one without the other passes CI and breaks (or silently weakens) production.
- Origin analysis for this migration (HIGH, from the CSP text and the dependency list): chart.js 4, CodeMirror 6, bootstrap-vue-next, Pinia and router are all bundled, so **no new script/connect origins**. The only libraries that loaded from outside origins (Crisp, Google Analytics, Rollbar CDN, `d37gvrvc0wt4s1.cloudfront.net`, `cdnjs`) are unchanged or removed. amCharts 5 (which would be the one to need geodata/CDN decisions) is not needed (Pitfall 11).
- `script-src` has **no** `'unsafe-inline'`/`'unsafe-eval'` and the test forbids them. Vue 3 must run **runtime-only with precompiled templates** (the default `vue` ESM bundler build via `@vitejs/plugin-vue`); any string `template:` option or the full compiler build adds `new Function` and needs `unsafe-eval`. The 17 unit tests compile templates in Node, which is fine; do not copy that into the browser.
- Vite specifics: output is `<script type="module" crossorigin src="/assets/...">` plus `modulepreload` links (same-origin, allowed). `tests/security/csp.cjs` walks `public/` and `dist/`; Vite requires `index.html` at the **project root**, so the source-template check no longer covers the real template unless the walk root is updated (the `--dist` run still checks the output). Vite inlines assets below 4 KB as `data:` URIs; `data:` is permitted by `default-src` but check `img-src`/`font-src` fall back correctly.
- CodeMirror 6 injects `<style>` elements at runtime (via `style-mod`). Allowed today because `style-src` has `'unsafe-inline'` (and `csp.cjs` asserts it). The **planned SEC-CSP-05 tightening** (comment in `default.conf`) would require `EditorView.cspNonce`. Note it in the CodeMirror component so tightening does not silently unstyle the editor.
- bootstrap-vue-next teleports modals/tooltips to `<body>` and uses floating-ui inline positioning styles: also covered by the existing `'unsafe-inline'` style allowance, but would break under a future nonce-only `style-src`.
- Removing `vue-toasted`/`v-calendar`/Crisp plugin registration means the browser test's "toast/calendar render" positive controls must be re-pointed.

**How to avoid:**
- **P6:** keep `default.conf` and the gluster CSP unchanged by default; make "CSP unchanged" an explicit acceptance criterion with `test:csp`, `test:csp:dist` and `test:csp:browser` all green on the new build. If any new origin turns out to be required, change both files in the same deploy window and record it in the runbook.
- Update `csp.cjs` to also scan root `index.html`.
- Add a browser assertion that no CSP violation event fires on login, dashboard, devices, transformer editor (CodeMirror) and a modal open (`securitypolicyviolation` listener).

**Warning signs:** Editor renders unstyled; `Refused to evaluate a string as JavaScript`; `Refused to apply inline style` after a future CSP tightening; a CSP diff between the repo and the gluster file.

**Phase to address:** P6 (CSP gate), P5 (CodeMirror note), P7 (verify the live headers after the flip).

---

### Pitfall 10: CodeMirror 5 to 6: smaller than "a rewrite", but with parity traps in the only editor (Transformers)

**What goes wrong:**
One editor (`TransformerEditor.vue`: JavaScript mode, `material` theme, line numbers, tab size 2, no wrapping, `v-model` plus `@input="hasChanges = true"`). It is a ~40-line integration, not a rewrite, **if** you skip the wrapper: `vue-codemirror@6.1.1`'s last publish was **2022-08-27** (stale) and `vue-codemirror@4` is the Vue 2 one. Traps:
- **Dirty tracking.** `loadTransformer()` sets `form.body` programmatically. In CM6 that dispatches a transaction with `docChanged`, and in the old wrapper `@input` could fire on load; either way `hasChanges` goes true without a user edit and the `beforeRouteLeave` "Unsaved Changes" prompt (a data-loss guard) fires on a clean editor, or never fires. Mark dirty only for user transactions (`tr.isUserEvent('input')` / `'delete'`) or compare to the loaded baseline.
- **Tab key.** CM5 indents on Tab by default; CM6 does not (accessibility). Add `indentWithTab` and `indentUnit.of('  ')`, `EditorState.tabSize.of(2)`.
- **Theme.** `codemirror/theme/material.css` has no first-party CM6 equivalent; use a maintained material theme package or build a small `EditorView.theme`. Verify contrast on the dark panel.
- **Dependencies.** `codemirror@6` meta package, `@codemirror/lang-javascript`, `@codemirror/state`, `@codemirror/view`. All bundled, no CDN.
- `.CodeMirror` CSS overrides in the component's `<style>` (line 131) target the old class; CM6 uses `.cm-editor`.

**How to avoid:** Hand-written `CodeEditor.vue` (Options API ok) wrapping `EditorView` with `v-model` via an update listener; Cypress `transformers.spec.js` extended with "open, do not type, navigate away: no prompt" and "type, navigate away: prompt". Budget it as a small, isolated task.

**Phase to address:** P5.

---

### Pitfall 11: The design doc over-scopes the chart/calendar rewrite: most of it is dead code (verified), so the real risk is chart.js 2 to 4 only

**What goes wrong:**
The design lists amCharts 5, apexcharts 4, `vue3-apexcharts`, `v-calendar` 3 and `vue-chartjs` 5 as rewrites. Import graph check in `vue/src`:
- `pages/Visits/components/Map/Map.vue` (the only `@amcharts/amcharts4` user, plus `animated-number-vue`): **imported nowhere.**
- `components/Sparklines/Sparklines.vue` (the only `<apexchart>` user; `Vue.component('apexchart')` in `main.js`): **imported nowhere.**
- `pages/Visits/components/Calendar/Calendar.vue` (the only `v-calendar` user): **imported nowhere**; `Vue.use(VCalendar)` in `main.js` is the only reference.
- `pages/Visits/components/AreaChart/AreaChart.vue` (chart.js): **imported nowhere.**
- The only live chart is `CheckinsTimeline` (Dashboard check-ins, 7/31/365 days), on `vue-chartjs@3` mixins + `chart.js@2`.

So amCharts 5 is **not** a rewrite to budget: delete the dead components and their dependencies (`@amcharts/*`, `apexcharts`, `vue-apexcharts`, `v-calendar`, `animated-number-vue`, `awesome-bootstrap-checkbox` if unreferenced). Confirm "dead" with the product owner and the `v1.x` Visits backlog once, then remove. This also removes CSP and bundle weight.

The real chart port (one component): Chart.js 2 options are *silently ignored* in 4: `legend: { display:false }` (now `plugins.legend.display`) and `scales.yAxes:[{ ticks }]` (now `scales.y.beginAtZero`/`ticks.precision`) would leave a visible legend and fractional/non-zero-based y-axis with no error. Chart.js 4 is tree-shaken and needs explicit `Chart.register(LineController, LineElement, PointElement, CategoryScale, LinearScale, Filler, Tooltip, ...)` (`fill:true` needs `Filler`); missing registration throws only at render (`"category" is not a registered scale`). `vue-chartjs@5.3.7` takes `data`/`options` props (no mixins, no `renderChart`) and peers `chart.js ^4.1.1`.

**How to avoid:** Remove dead code in **P0** on the Vue 2 app (smaller port surface, fewer false parity items; allowed under the security-only freeze as dependency/attack-surface reduction, but confirm with the operator). Port `CheckinsTimeline` in **P5**; Cypress `dashboard.spec.js` plus a canvas-present and axis-options unit test.

**Phase to address:** P0 (delete dead code), P5 (single chart).

---

### Pitfall 12: Replacement-library picks in the design doc that do not exist or are not viable

**What goes wrong (all verified against the npm registry on 2026-11-25):**
- `vue-toastification (v3)`: **there is no v3.** `latest` is 1.7.14 (peer `vue ^2`, last published 2022-05); the Vue 3 line is `2.0.0-rc.5` under the `next` tag (prerelease for years). Do not adopt a release-candidate notification library for an operational console.
- `@rollbar/vue`: does not exist (Pitfall 8).
- `vue-codemirror` 6: stale since 2022-08 (Pitfall 10).
- `vue-jwt-decode@0.1.0`: framework-agnostic and works, but unmaintained; used in `auth.js` and `ImpersonationBanner.vue` for token `exp`. `jwt-decode@4` (or a 10-line `atob` decode) is the maintained equivalent; behaviour on malformed tokens must stay "invalid, no throw" (`isJwtValid` swallows).
- `vue-moment` + `moment`: the app also imports `moment` directly in `Devices.vue` and `DeviceDetail.vue` for `fromNow()` (not only through `vue-moment`). A different relative-time library changes visible strings ("a few seconds ago", rounding thresholds) that unit stubs and Cypress may assert. `dayjs` with the `relativeTime` plugin deliberately mirrors moment's thresholds and wording, so it is the parity-safe choice; `Intl.RelativeTimeFormat` is not.
- `@dansmaculotte/vue-crisp-chat`: Vue 2 plugin, `disabled:true` today. Drop the plugin; if re-enabled later, use Crisp's official loader with the existing CSP entries (note `csp-browser.cjs` documents that live Crisp compatibility was never established).

**How to avoid:** Toasts via `useToast()` from bootstrap-vue-next (already a dependency, orchestrated by `BApp`, and 1.3.0 fixed `create()` before mount) behind a single `notify()` helper used by Apikeys, Rsakeys, Enviros, Profile (the 5 files using `$toasted`); the helper keeps `duration: 10000` default and 2000 for "Copied to clipboard". Update the design doc's dependency table before the roadmap is cut.

**Phase to address:** P1 (dependency list correction), P3 (`notify`), P5 (dayjs/chart).

---

## Moderate Pitfalls

### Pitfall 13: vue-router 3 to 4 details that the auth guard and OAuth return depend on
**What goes wrong:** `path: '*'` is invalid in router 4 (use `/:pathMatch(.*)*`, with the existing `RootError` route); `mode: 'hash'` becomes `createWebHashHistory()` (keep hash: OAuth return, password reset, and deep links are `/#/...`; do **not** switch to history mode, nginx has no SPA fallback and the CSP/OAuth redirects assume hash); `router.onReady` -> `isReady()`; `currentRoute.path` -> `currentRoute.value.path`; `beforeEach` with `next()` still works but `next` called twice warns; the `{ path: '', redirect: 'audit' }` relative redirect must be verified (MEDIUM); `<router-link class="btn btn-primary">` renders as before but `tag=` is gone (not used). `beforeRouteLeave` + async confirm (Pitfall 2) must resolve `false` to cancel.
**Prevention:** Port the guard first with its tests: public paths, `/app` hydrate-from-cookie, admin fail-closed redirect, deep link into `/app/history/builds` when logged out then in.
**Phase:** P1.

### Pitfall 14: Global `Vue.mixin` and `Vue.prototype` patterns
**What goes wrong:** `layoutMixin` (adds `appConfig` data and `decodeHtml` to **every** component, including every bootstrap-vue-next internal component under Vue 3) and `hostnames` mixin (sets `this.$hostnames` per instance in `created`; `Vue.prototype.$hostnames = {}` is the global default). `app.mixin()` still exists in Vue 3, so a literal port runs but bloats every instance and Vue 3 merges mixin `data` shallowly (Vue 2 merged deeply). Moving to `useLayout` is right but touches every consumer of `appConfig`/`decodeHtml`.
**Prevention:** Phase it: keep `app.mixin` in P1 (parity), replace with a plain import (`decodeHtml`, `config`) in P4 per page, delete the mixin last. Add a lint grep so new code does not use it.
**Phase:** P1 (keep), P4 (remove).

### Pitfall 15: Dual-tree drift and the "security-only" freeze are not self-enforcing
**What goes wrong:** Recent history on `thinx-staging` shows feature commits to the Vue console (`feat(vue): device detail settings at parity with the legacy device view`). The v1.x backlog (`ADMIN-search`, `AUTH-04` signup, `ADMIN-devcount`) will tempt additions. Every post-baseline change to Vue 2 is a new porting item with no oracle.
**Prevention:** Tag the Vue 2 baseline commit at P0; keep a parity checklist keyed to the Cypress spec list; reject non-security `vue/` changes in review (a CODEOWNERS or CI path check) until cutover; any unavoidable fix lands in both trees the same day and is logged in the parity checklist. Keep `services/console` `main` and `thinx-staging` at the same commit, per AGENTS.md.
**Phase:** P0, ongoing.

### Pitfall 16: Strangler layout and the single flip
**What goes wrong:** Parent `thinx-staging` push is the production deploy, so any submodule bump containing a half-built `vue3` tree is "shippable" only if its build is isolated. Both apps share an origin at the flip: session/sessionStorage keys, the `clearLegacyAuthStorage` migration, CSRF cookie priming, and `Cache-Control: no-store` mean old tabs reload cleanly, but chunk names change. Rollback must be rehearsed: the registry image tag of the Vue 2 console must remain pullable, and per AGENTS.md swarm rules a service-level `docker service update --with-registry-auth --image ...` (not `restart.sh`/stack deploy, which drops live-only secret mounts) is the safe mechanism.
**Prevention:** New app builds in its own directory/job; a Dockerfile `ARG` (or separate Dockerfile target) selects the app; flip by changing the default in one commit; rehearse the rollback on staging before the flip; keep the Vue 2 image for one release (design doc's rollback window) and write down the exact revert commands in a runbook.
**Phase:** P1 (layout), P7 (rehearsal and flip).

### Pitfall 17: Vite dev/test ergonomics differ from vue-cli
**What goes wrong:** `yarn test` runs `VUE_APP_API_HOSTNAME= start-server-and-test serve http://127.0.0.1:3000/ cy:test` (empty string env must still fall back to the origin; `||` in `hostnames.js` handles it). Vite binds `localhost` by default (IPv6) while the wait-on URL is `127.0.0.1` (set `server.host: '127.0.0.1'`, `port: 3000`, `strictPort`). `vite build` of the Dockerfile's `NODE_OPTIONS=--openssl-legacy-provider` is unnecessary but harmless; remove it from the Docker build and the CI export so it does not mask Node-version issues. Vite 8 needs Node `^20.19 || >=22.12`: the Dockerfile's 22.15 and the base image's 24 are fine, but the nvm `22` alias in the RUN line must stay consistent. `ESLINT_USE_FLAT_CONFIG=false` and `vue-cli-service lint` scripts need replacing; `husky` `prepare` script runs `npx husky install` from `..` and must keep working.
**Phase:** P1.

### Pitfall 18: `<script>`-level `data()` and Options API are fine, but Composition-API conversion during the port multiplies the diff
**What goes wrong:** Converting to `<script setup>` while porting breaks the Node unit harness (Pitfall 6), the "mapGetters in methods" convention, and `this.$refs` code (51 `ref=` usages; refs inside `v-for` and BootstrapVue component refs like `this.$refs.renameInput.$el`/`.focus()` change since bootstrap-vue-next exposes `element`/`focus()`).
**Prevention:** Stay on Options API for the migration (the design allows it). Composition API conversion is explicitly post-cutover.
**Phase:** P4 (rule), post-cutover.

---

## Minor Pitfalls

### Pitfall 19: `process.env`/`NODE_ENV` branches in libraries and `hostnames.js`
Libraries that reference `process.env.NODE_ENV` are handled by Vite; app code that reads other `process.env` names is not (Pitfall 5). Add an ESLint `no-restricted-globals`/`no-process-env` rule scoped to `src/`.

### Pitfall 20: Global component registration vs tree-shaking
`createBootstrap({ components: true, directives: true })` keeps `<b-button>` templates working but pulls every component into the bundle; a Vite resolver (`unplugin-vue-components` with the BootstrapVueNext resolver) tree-shakes but requires PascalCase/registered names to resolve. Choose once in P3; either is acceptable for a 41-file app, prefer global registration for parity speed and re-evaluate size after cutover.

### Pitfall 21: Font and icon CSS
`font-awesome@4.7`, `glyphicons-halflings`, `line-awesome`, and the `flaticon`/`icomoon` local fonts are CSS-only and survive, but their `url(../fonts/...)` references resolve through Vite's asset pipeline: verify no 404 for `.eot?v=` query-string variants and that the icon font families still render (`la la-user`, `fa fa-cogs`). Bootstrap Icons are not needed.

### Pitfall 22: `awesome-bootstrap-checkbox`, `animate.css`, `sass-loader@7`
Dead or loader-specific dependencies (`sass-loader`, `@vue/cli-*`, `babel` presets, `vue-template-compiler`, `vue-tsc@0.31`, `typescript@4.5`, `eslint-plugin-vue@8`) must be removed in the same change that swaps the toolchain, or they linger as CVE noise. Keep `vue-template-compiler` only on the Vue 2 tree.

### Pitfall 23: Hash-links, `target` and external avatars
Header avatar logic uses a `require()` fallback and gravatar/GitHub origins in CSP. After switching to `new URL('@/assets/...', import.meta.url)` verify the fallback still resolves in the nginx-served path (`publicPath '/'`).

---

## Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| `@vue/compat` migration build | Smallest first diff | Does not run BootstrapVue (Vue 2 internals), so no shipping benefit; leaves a half-migrated app on a dead toolchain | **Never here** (design already rejected) |
| Keep Vuex via `vuex@4` for cutover | Removes the highest-churn conversion from the critical path | Another migration later; `this.$api` hack persists | **Acceptable** if converted module-by-module right after cutover and logged as a decision |
| Global `app.mixin(layoutMixin)` kept | Zero page churn in P1 | Every bootstrap-vue-next internal gets the mixin; shallow `data` merge surprises | Acceptable until P4 completes; never after cutover |
| Global registration of all bootstrap-vue-next components | `<b-*>` templates unchanged | Larger bundle | Acceptable (re-evaluate post-cutover) |
| `silenceDeprecations` for Sass `@import` | Quiet, visible real errors | Breaks when Dart Sass 3 removes `@import` | Acceptable with a tracked follow-up to convert to `@use` |
| Blind regex for Bootstrap 4 classes | Fast | Corrupts theme utilities (`mr-xs`), misses event/model changes | **Never**; allowlist codemod plus review |
| Rewrite tests after porting | Looks faster | No oracle; regressions found by users | **Never** |
| Add `moment` back "just for `fromNow`" | Identical strings with no work | Keeps a large EOL-ish dependency and its locale bundle | Only if dayjs strings differ in a test; prefer dayjs `relativeTime` |
| Ship the Vue 3 app with `ENV NODE_ENV=development` | No Dockerfile edit | Vue dev build in production | **Never** under Vite |

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| CircleCI build args (parent repo) | Renaming `VUE_APP_*`, scripts, or moving the app dir without a lockstep parent change | Keep names and script names; `envPrefix:'VUE_APP_'`; add the new app to `test-vue-console` before cutover |
| Rollbar | Assuming `@rollbar/vue` exists; trusting scrub defaults across 2 majors | `rollbar` direct, verbatim config, payload-redaction browser test |
| nginx CSP (in-image + gluster bind mount) | Changing one file | Both in the same window; `test:csp*` green; ideally no change |
| bootstrap-vue-next `BApp`/orchestrator | Calling `useModal`/`useToast` outside setup, or without `BApp` mounted | Root-level provider, `useConfirm`/`notify` services |
| Traefik/swarm deploy | `restart.sh` / `stack deploy` to roll back | `docker service update --image` for the console service only (AGENTS.md swarm rules) |
| Yarn classic CI install | Assuming peers auto-install (Pinia 4 devtools peer) | Pin Pinia 3.0.x or add the peer; verify in the Docker build |
| Cypress against a Vite dev server | `localhost` vs `127.0.0.1` binding, `blockHosts`/`chromeWebSecurity` carried unchecked | Set `server.host`, port, review `cypress.config.js` carry-over |

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| Hidden modals mounted (no `lazy`) | Slow first render of pages with 4 to 6 modals (Devices, DeviceDetail, Transformers) and duplicate ids | `lazy unmount-lazy` default in `AppModal` | Immediately on pages with several modals |
| Unregistered Chart.js parts / full registration | Runtime error, or an unnecessarily large chunk | Register only line, category, linear, filler, tooltip, legend | At first dashboard render |
| Global component registration | Larger initial bundle than necessary | Measure after cutover; resolver if over the budget | Not material at 41 files |
| Leaked timers from `beforeDestroy` | Growing CPU/network after navigation (impersonation countdown, build-log polling) | `beforeUnmount` lint and test | After several navigations in a long-lived tab |
| Perf budget measuring nothing | `build:perf` green on a regression | New `initialAssetPatterns` for `assets/index-*.js`, re-baseline | First release after cutover |

## Security Mistakes

| Mistake | Risk | Prevention |
|---------|------|------------|
| Auth guard re-implemented loosely under router 4 | Unauthenticated `/app/*` access or admin page shown to non-admin (server still enforces admin, but the UI gate is a defense-in-depth layer) | Port the guard verbatim with Cypress cases for each branch; fail closed |
| Rollbar scrub options lost across majors | API keys, JWTs, refresh tokens in third-party telemetry | Redaction browser test on the new SDK |
| `unsafe-eval` added to make a template compile | Weakens CSP (test forbids it) | Runtime-only build, no string templates |
| Tokens persisted to browser storage during store rewrite | XSS-readable session | Keep memory-only tokens, httpOnly cookie re-mint; `clearLegacyAuthStorage` retained |
| Public image built with token build args | Secrets published (public Docker Hub repo, memory `console-image-publishing`) | New Dockerfile keeps token-free public build; Vite inlines `VUE_APP_*` into the bundle exactly like webpack did |
| `v-html` replacements for removed `html` props | XSS | Slots with text interpolation; the app passes no `html` props today, keep it that way |
| Supply chain: larger transitive tree (`reka-ui`, `@vueuse`, floating-ui) | New CVE surface | Pin exact versions; lockfile tracked (it is for `vue/yarn.lock`); scan in CI |

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| Error banner shows once only (`@dismissed`) | User misses repeated failures | Wrapper re-emits `dismissed`; spec for repeat error |
| Unsaved-changes guard silently off | Lost transformer or device edits | `useConfirm` contract preserved, specs for prompt and no-prompt |
| Relative-time strings change | Support confusion, test churn | dayjs `relativeTime` |
| Focus handling in modals (`focus="cancel"`, `@shown` focus helpers) | Enter key discards or submits wrongly | Port `autoFocusButton` to `focus`, keep the `@shown` focus handlers, test with keyboard-only Cypress |
| Dark theme contrast regressions | Unreadable warning/danger rows | Browser computed-style contrast test (Pitfall 4) |
| Modal body scroll lock / teleport differences | Page scroll jumps behind long build-log modal (`size="xl"`) | Visual check of `BuildLogDialog` |

## "Looks Done But Isn't" Checklist

- [ ] **Alerts:** `@dismissed` handlers replaced; re-trigger the same error and see it again (14 sites).
- [ ] **Tabs:** `/app/history/builds` and `/app/history/audit` deep links select the right tab; Profile Admin tab hidden for non-admin.
- [ ] **Checkboxes:** every `@change`/`@input` handler receives a value, not an `Event`; select-all and per-row toggles verified.
- [ ] **Modals:** all 15 use `lazy unmount-lazy`; `@ok` + `preventDefault` stays open on failure; ids and `data-cy` unchanged; `$bvModal` grep is empty.
- [ ] **Confirm on leave:** Device Detail and TransformerEditor prompt on dirty, not on clean; Esc/backdrop/Keep editing all stay on the page.
- [ ] **Env contract:** built `dist` contains the expected build hash (7 chars), build year, environment label; no `process.env` string; Rollbar labelled as before.
- [ ] **Dockerfile:** `NODE_ENV` no longer `development` for the build; Vue production bundle confirmed (no dev warnings); `@vue/cli-service` no longer installed globally.
- [ ] **CI:** `test-vue-console` runs the new app's unit, build, perf and Cypress; perf budget patterns match `assets/index-*.js`.
- [ ] **CSP:** `test:csp`, `test:csp:dist`, `test:csp:browser` green; repo `default.conf` equals the gluster canonical CSP; no violation events on key pages.
- [ ] **Rollbar:** a raised error with `token`/`jwt` fields arrives redacted; `window.onerror` capture works; environment label compared with pre-cutover.
- [ ] **Auth:** login, logout, expiry timer, cold-reload cookie re-mint, impersonation start/exit, session revoke, non-admin redirect; no tokens in web storage.
- [ ] **Theme:** screenshot diff of every route; `.btn-default` renders; table warning/danger rows meet 4.5:1 in a real browser.
- [ ] **Dead code:** amCharts/apexcharts/v-calendar/animated-number/Map/Sparklines/Calendar/AreaChart removed or consciously retained.
- [ ] **Editor:** CodeMirror 6 Tab indents, dirty flag is user-only, theme readable, no unstyled flash.
- [ ] **Timers:** ImpersonationBanner countdown stops on unmount; no leaked intervals after 20 navigations.
- [ ] **Vue warnings:** zero `[Vue warn]` across the full Cypress run.

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Silent Vue 2 constructs (1, 3) found late | HIGH | Add the lint and warning gate, then triage the failing set; each fix is small but discovery is expensive |
| Modal/confirm layer wrong (2) | MEDIUM | Isolated to `useConfirm` + `AppModal`; fix once, all call sites inherit |
| Theme drift (4) | MEDIUM | Screenshot diff identifies routes; variable-by-variable port |
| Env contract broken (5) | LOW if caught by the dist contract test; HIGH if found in prod | Rebuild image with corrected config; roll back service image |
| Test oracle missing (6) | HIGH | Stop porting; build the harness first |
| Pinia conversion bugs (7) | MEDIUM | Revert to Vuex 4 for the affected module (they can coexist) |
| Rollbar scrub regression (8) | HIGH (data exposure) | Disable Rollbar via token removal in the build, rotate any exposed keys, redeploy with scrub fixed |
| CSP mismatch repo vs gluster (9) | MEDIUM | Re-sync gluster file from repo; run browser CSP check against the live host |
| Bad cutover (16) | LOW if rehearsed | `docker service update --with-registry-auth --image <vue2-tag> thinx_console` (confirm exact service name) |

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| 1 Silent Vue 2 constructs | P0 lint + warning gate; P1 grep gate | Migration lint clean on Vue 2 tree; zero `[Vue warn]` in Cypress |
| 2 `$bvModal` / confirm | P3 | `$bvModal` grep empty; confirm-on-leave specs; modal id/lazy assertions |
| 3 Prop/event semantic drift | P3 wrapper contracts; P4 | Per-contract specs (alert repeat, tab deep link, checkbox value) |
| 4 Bootstrap 5.3 theme | P3 theme; P4 codemod | Screenshot diff; browser contrast test; allowlist codemod diff review |
| 5 Env contract / pipeline | P1; P6 | `dist` contract test; Docker build with `NODE_ENV=production`; CI gate |
| 6 Test harness / Cypress | P0 (selectors, runner upgrade); P6 | Same Cypress suite green on Vue 2 and Vue 3 apps |
| 7 Vuex to Pinia | P2 | Store unit tests ported; auth/profile Cypress branches |
| 8 Rollbar | P1; P6; P7 | Payload redaction test; label comparison |
| 9 CSP | P6 (P5 note) | `test:csp*` green; repo vs gluster diff empty; no violation events |
| 10 CodeMirror 6 | P5 | Transformer spec with dirty/clean prompts |
| 11 Dead code / Chart.js 4 | P0 delete; P5 port | Import-graph check; dashboard spec |
| 12 Non-existent/stale replacements | P1 dependency correction; P3 `notify` | Registry check in CI (`yarn install` resolves every dep) |
| 13 Router 4 | P1 | Guard Cypress cases; deep links |
| 14 Global mixins | P1 keep; P4 remove | No `Vue.mixin`/`app.mixin` after P4 |
| 15 Dual-tree drift | P0 baseline; ongoing | Baseline tag; no non-security `vue/` commits |
| 16 Strangler/cutover | P1 layout; P7 | Rehearsed rollback on staging |
| 17 Vite dev/test | P1 | `yarn test` and `yarn test:ci` green locally and in CI |
| 18 Composition conversion | P4 rule | Options API retained until after cutover |

## Sources

- npm registry (queried 2026-11-25): `bootstrap-vue-next` 1.3.0 (published 2026-11-24; 1.0.0 on 2026-08-18; 271 versions; peers and dependencies), `@rollbar/vue` (E404), `rollbar` 4.2.1, `vue-toastification` (latest 1.7.14, peer vue ^2; `next` 2.0.0-rc.5), `vue-codemirror` 6.1.1 (last modified 2022-08-27), `pinia` 4.1.0 and 3.0.4 peer declarations, `vue-router` 5.5.1 / 4.6.5, `vite` 8.3.8 (Node `^20.19 || >=22.12`), `@vitejs/plugin-vue` 6.0.11, `cypress` 16.3.0 (Node `^22 || ^24 || >=26`), `vue-chartjs` 5.3.7, `chart.js` 4.6.2. Confidence HIGH.
- **Direct inspection of the `bootstrap-vue-next@1.3.0` tarball** (component list, `.d.ts` props/emits/slots, `useModal`, `BModal`, `BFormCheckbox`, `BTabs` source). Confidence HIGH.
- bootstrap-vue-next official migration data (`apps/docs/src/docs/migration-data/**` in the GitHub repo, read via the GitHub API): `components/bmodal.md`, `bformgroup.md`, `bforminput.md`, `bformcheckbox.md`, `bformselect.md`, `bformtags.md`, `bbreadcrumb.md`, `directives/v-b-tooltip.md`, `patterns/show-hide.md`, `patterns/native-events.md`. Confidence HIGH.
- bootstrap-vue-next GitHub releases page (1.0.1 through 1.3.0 notes), fetched summary. Confidence MEDIUM (summarised fetch).
- Vite env and mode documentation (https://vite.dev/guide/env-and-mode): `NODE_ENV` vs mode table, shell env precedence, "env files load after config is evaluated". Confidence HIGH.
- Rollbar Vue docs (https://docs.rollbar.com/docs/vue-js): Vue 3 setup with the `rollbar` package. Confidence HIGH.
- Local experiment: `@vue/compiler-dom@3.5` compiling `{{ a | fromNow }}` and `@dismissed` with no errors (scratchpad). Confidence HIGH.
- Repository sources read: `.planning/PROJECT.md`, `docs/superpowers/specs/2026-11-20-vue3-migration-design.md`, `vue/package.json`, `vue/vue.config.js`, `vue/Dockerfile`, `vue/default.conf`, `vue/src/{main.js,Routes.js,mixins/*,store/*,utils/confirmLeave.js,styles/*}`, page/component templates, `vue/tests/{unit,security}/*`, `vue/cypress/*`, `vue/perf-budget.json`, parent `.circleci/config.yml` job `test-vue-console`, `AGENTS.md`, and project memory notes `rollbar-wiring`, `console-image-publishing`, `lockfiles-untracked`.
- Official Vue 3 migration behaviour (filters removed, `beforeDestroy` renamed, `$listeners` removed, `v-model`/`.sync` changes, `mixin` data merge) from the Vue 3 migration guide. Confidence HIGH (well-established), partly confirmed by the compile experiment.

---
*Pitfalls research for: Vue 2.6 to Vue 3.5 migration of the THiNX console*
*Researched: 2026-11-25*
