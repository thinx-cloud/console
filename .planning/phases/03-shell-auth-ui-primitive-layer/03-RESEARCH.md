# Phase 3: Shell, Auth & UI Primitive Layer - Research

**Researched:** 2026-12-09
**Domain:** Vue 2.6 -> Vue 3.5 parity port of the app shell, auth/session core, UI primitive layer and Bootstrap 5.3 theme (`vue/next/`, bootstrap-vue-next 1.2.4, Pinia 4.1.0, vue-router 4.6.4, Rollbar 4.2.1, Sass)
**Confidence:** HIGH on the hard designs (each was executed in a scratch build or read from installed source this session); MEDIUM on theme visual parity (compile-level proven, rendering not yet screenshot-diffed)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
(verbatim from `03-CONTEXT.md` `<decisions>`)

**D3-01 - One phase, planned as internal waves.** Keep Phase 3 whole; `plan-phase` sequences it as waves, the ROADMAP's suggested split:
  1. core/router/early stores (auth, profile, layout) / Rollbar plugin
  2. BS5.3 theme port / `<BApp>` / UI primitives (modal, toast, alert, tabs, checkbox wrappers)
  3. auth pages + app shell (Layout/Header/Sidebar/Footer/ImpersonationBanner)
Split into separate 3a/3b phases **only** if plan-phase shows it is too large. (Operator decision, 2026-12-09.)

**D3-02 - Full research + UI-SPEC before planning.** Run **gsd-phase-researcher** for the ROADMAP-flagged hard designs, then **gsd-ui-phase** (UI-SPEC) before `plan-phase`:
  - `useConfirm()` / `app.runWithContext()` design - `useModal()` throws outside `setup()`; `create()` needs `<BApp>` mounted; the root that renders `<BApp>` cannot call the composables; must work from `beforeRouteLeave`.
  - BS5.3 theme port **variable-by-variable** via an allowlist codemod (never a blind regex - `mr-xs`-style classes are theme utilities); `$theme-colors` MUST include `default` so `variant="default"` renders; audit `awesome-bootstrap-checkbox` against BS5 `.form-check`.
  - Pinia + router init order with `isReady()`.
  - UI-SPEC covers the modal/toast/alert/tabs/checkbox wrapper contracts + the theme contract. (Operator decision, 2026-12-09.)

**D3-03 - Parity + frozen-core drift-guard (AUTH-01, AUTH-03).** The framework-agnostic core (`core/api.js`, `utils/*`, `config.js`) is **copied** into `vue/next` and held byte-identical to the frozen Vue 2 copies by a CI drift-guard. The ONE allowed divergence: `process.env.*` reads inside the copied core route through `src/env.js` (Phase-2 chokepoint) - `plan-phase` decides exactly how the drift-guard normalizes that single difference. Session/CSRF behavior at parity: memory-only tokens, cookie re-hydrate on reload, XSRF prime+retry, the single `clearSession` chokepoint, profile reset on identity switch, admin guard fails closed.

**D3-04 - Convert only the shell's stores now (STATE-01 first slice).** Convert `auth`, `profile`, `layout` to Pinia options-style here with the mechanical Vuex->Pinia mapping; **Phase 4 owns the remaining 11 modules**. No store rewrites, no adapter.

**D3-05 - Router (AUTH-02).** `createWebHashHistory()`, guards ported verbatim, a single exported `PUBLIC_PATHS`, the `/:pathMatch(.*)*` catch-all (also closes TOOL-06's deferred catch-all check), `isReady()`-gated boot. Deep links `/#/oauth-return`, `/#/password-reset` must work.

**D3-06 - Lifecycle + wrapper layer absorbs Vue3/BS5 drift (AUTH-05, UI-03).** `beforeDestroy`->`beforeUnmount` for the impersonation countdown timer (no leaked timer; stops on unmount). The wrapper layer - not each page - absorbs: `AppModal` defaults `lazy unmount-lazy` + `@dismissed`, `b-tabs` `v-model` id-vs-index drift, checkbox `@change` native Event drift.

**D3-07 - Hand-written Rollbar plugin (OBS-01).** Plain `rollbar` 4.x, Vue 3 plugin: sets `app.config.errorHandler`, provides `$rollbar`. Carry over **verbatim**: token guard `/^[0-9a-f]{32,}$/i` (never length-pinned), the 8-entry `scrubFields`, `scrubTelemetryInputs`, capture flags, `payload.environment`/`code_version`, `source_map_enabled:false`. Proven by SPIKE-02's redaction test.

**D3-08 - Dark; Vue 2 stays frozen.** All Phase 3 work is in `vue/next/` and reaches users only via the `thx_console=next` canary cookie (dark). The Vue 2 tree stays frozen (freeze guard). The AUTH-04 **canary walk of OAuth + password-reset on the real URL** is a validation step at execute/verify time - surface to the operator (it exercises live OAuth/reset through the canary cookie; no production default change).

### Claude's Discretion
CONTEXT.md has no `## Claude's Discretion` section. It lists three `<open_items>` "for research / plan-phase to resolve (not user decisions)":
- **UI-01 call-site count:** REQUIREMENTS says 41 modal call sites; a quick scout found ~9 files with `$bvModal`/`msgBoxConfirm` under `vue/src`. Reconcile. Researcher enumerates exact sites. (Resolved below.)
- **Auth page components:** `login`/`oauth-return`/`password-reset`/`error` views are NOT under `vue/src/views`; locate their actual paths. (Resolved below.)
- **env.js drift normalization:** how the AUTH-01 drift-guard treats the one `process.env`->`src/env.js` difference in copied core. (Resolved below: there is none.)

### Deferred Ideas (OUT OF SCOPE)
- Live production default flip (serve Vue 3 by default) - Phase 8, not here.
- Remaining 11 Pinia store conversions - Phase 4 (STATE-01 completion).
- Page ports (fleet, history, account, dashboard, transformers) - Phases 5-7.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| AUTH-01 | Framework-agnostic core copied into Vue 3 with a CI drift-guard | "Drift-guard" section: the core has **zero** `process.env` reads, so strict byte equality with an empty normalization list works; manifest-driven three-state guard; `confirmDialog.js`/`confirmLeave.js` are Vue-2-bound and must NOT be copied. Proven: 14 files copied byte-identical pass both existing gates. |
| AUTH-02 | Hash router, verbatim guards, single `PUBLIC_PATHS`, catch-all, `isReady()` boot | "Boot order" + router skeleton; Cypress-observable request-count contract (two logged-out `/session/token` posts) must be preserved |
| AUTH-03 | Session/CSRF parity, `clearSession` chokepoint, profile reset, admin guard fails closed | Pinia mapping of `auth`/`profile`/`layout` (verbatim source quoted), plain-`atob` JWT decode, `$api` plugin with `markRaw` |
| AUTH-04 | Login/OAuth-return/Password-reset/Error at parity; 4 Cypress specs; canary walk | Page paths located; **SC1 cannot literally pass for `deep-link`** until Phases 5/6 (see Findings F3, Open Question Q1) |
| AUTH-05 | Shell at parity incl. impersonation countdown | Layout/Header/Sidebar/Footer/Banner port notes; Header drags in `buildlog` store + `BuildLogDialog` (Finding F4); `right` -> `placement` (F6) |
| UI-01 | `useConfirm()` + `AppModal` replacing 42 call sites | **Executed and verified in headless Chrome** (Finding F1): custom `ok`/`cancel` slots, NOT VNode labels |
| UI-02 | `notify()` over `useToast()` | Shape from SPIKE-01 (e)/F3 plus `top-end` default position |
| UI-03 | Alert/tabs/checkbox contract wrappers | BAlert/BTabs/BFormCheckbox emits read from installed `1.2.4` typings and source |
| UI-04 | BS 5.3 theme variable-by-variable, `$theme-colors` incl. `default`, abc audit | **Compiled against bootstrap 5.3.8 with sass 1.107.0**: error ladder, silent failures, variable-diff pin list, breakpoint boundary fix, abc decision (A) feasible |
| OBS-01 | Hand-written Rollbar plugin | Plugin + pure config module; Rollbar's own docs show the same `app.config.errorHandler` + `app.provide` pattern |
</phase_requirements>

## Project Constraints (from CLAUDE.md / AGENTS.md)

No `CLAUDE.md` exists in `services/console/` (verified `ls`). The loaded project instructions are the parent `AGENTS.md` and the user's global `CLAUDE.md` (SSH aliases only). Directives that bind this phase:

- A push to `thinx-staging` **is** the production deploy; every phase must leave staging shippable. Vue 3 is dark behind `thx_console=next`, so partial pages never reach users (D3-08).
- The console image is public on Docker Hub (memory note: build it with no token build args). Rollbar's client token is injected as `VUE_APP_ROLLBAR_ACCESS_TOKEN` exactly as in Vue 2; the dist-contract gate must keep proving no `process.env` survives.
- Never print secrets/tokens. In tests build any 32-hex Rollbar dummy at runtime (`'ab'.repeat(16)`), never as a literal (secret scanners; SPIKE-02 did the same).
- Subagent/executor prompts must forbid env-dumping commands (`export`, `env`, `printenv` with no args).
- Commit and push in separate calls; the Vue 2 freeze guard (`.husky/pre-push`) blocks untrailered commits under `vue/` outside `vue/next`.
- Vue 2 tree is frozen: any edit under `vue/` (not `vue/next`) needs a `Vue2-Freeze: <security|rollback|parity-fix> <reason>` trailer. This matters for Open Question Q3 (`vue/scripts/check-vue2-constructs.cjs`).

## Summary

The five hard designs are all resolvable with concrete, executed approaches, but **research overturned or sharpened six assumptions baked into the UI-SPEC and CONTEXT**. The most consequential: (1) the UI-SPEC's mechanism for the `confirm-ok`/`confirm-cancel` hooks (VNodes in `okTitle`/`cancelTitle`) does not work in bootstrap-vue-next 1.2.4 - the props are `string`, a VNode is rendered as JSON text, and no hook exists (executed); the working design replaces the footer buttons through the `ok`/`cancel` slots. (2) The drift-guard's "one allowed `process.env` divergence" is vacuous: none of `core/api.js`, `config.js`, `utils/*` reads `process.env`; the reads live in `main.js`, `mixins/hostnames.js` and `AppFooter.vue`, all of which are rewritten, not copied. (3) Phase 3's own success criterion 1 cannot pass literally for the `deep-link` spec: 6 of its 8 tests need the Dashboard, History, Device Detail and Admin pages (Phases 5-6). (4) The Header/Notifications dropdown pulls in the `buildlog` store, `utils/buildLog.js`, `BuildLogDialog` and `IconButton`, which CONTEXT assigns to Phases 4-5. (5) A Sass compile that exits 0 is **not** evidence of a correct theme: removed Bootstrap functions pass through to the CSS as literal text (`theme-color(primary)` shipped inside the `awesome-bootstrap-checkbox` colour variants), so the gates must assert on the compiled CSS. (6) Bootstrap 4 -> 5 default drift changes rendering well beyond the UI-SPEC's removed/renamed table (links get underlined, tables turn black-on-dark, checkbox borders disappear); a computed variable diff produced the pin list.

**Primary recommendation:** Build Wave 1 around a manifest-driven strict byte-equality drift-guard and the router/Pinia/Rollbar core; build Wave 2 around the executed `confirm.js` (custom slot buttons, `.confirm-*-btn` focus selectors, module-level single-flight flag) and a theme that compiles from `bootstrap-vue-next/src/styles/styles.scss` with the Sass shims listed here; gate the theme on assertions over the compiled CSS, not on exit code; and take Q1-Q4 to the operator before plan-phase freezes the wave plans.

## Findings that change the plan (read first)

| # | Finding | Evidence | Plan impact |
|---|---------|----------|-------------|
| F1 | **UI-SPEC C1's hook mechanism is wrong.** `okTitle`/`cancelTitle` are `string` props; a VNode renders as `{"__v_isVNode": true,...}` text and no `data-cy` hook exists. The BModal `ok`/`cancel` slots **replace the whole footer button** (not its label), so the template refs `_okButton`/`_cancelButton` that `focus: 'ok'\|'cancel'` resolves are gone; focus must be a CSS selector. | `[VERIFIED: bootstrap-vue-next@1.2.4 dist/BModal-DtQlIFNn.js:256-263,448-475]`; typings `okTitle?: string;` `[VERIFIED: dist/types/ComponentProps.d.ts:1401]`; **headless-Chrome CDP run, variant A (UI-SPEC literal) vs B (slots)**, 2026-12-09 | `confirm.js` uses custom slot buttons (code below). The Cypress helpers `cy.confirmOk()`/`cy.confirmCancel()` then work unmodified |
| F2 | **No `process.env` in the copied core.** `core/api.js`, `config.js`, `utils/*` (except Vue-bound `confirm*.js`) and `store/auth-storage.js`/`logPaging.js` are byte-copyable with **no** normalization; they already pass `check-source-contract` and `check-vue2-constructs --enforce`. | `[VERIFIED: grep of vue/src, process.env hits only in mixins/hostnames.js:3-5,22; main.js:16,22,26,56,59,71; AppFooter.vue:34,38]`; copy run: `OK: 0 source-contract violations`, `OK: 0 Vue 2 construct(s), enforcing`, `cmp` identical | Drift-guard = strict bytes, empty normalizer list, fail-closed if a guarded file ever contains `process.env`/`import.meta.env` |
| F3 | **SC1 is unsatisfiable for `deep-link` in Phase 3.** Tests 1,2,3,5,6,7 need Dashboard/History/Device Detail/Admin Users pages and their request counts; only tests 4 and 8 (logged-out) are guard-level. `login` test 1 and `auth-extras` AUTH-03 need only a `.page-title` "Dashboard" on `/app/dashboard`. | `[VERIFIED: vue/cypress/integration/deep-link.spec.js, login.spec.js:25-29, auth-extras.spec.js:49-54 read]` | Placeholder route components (no API calls, `.page-title` = route name); run `deep-link` on Vue 3 via an external test filter (`@cypress/grep`, `[ASSUMED]`) or defer 6 tests to the owning phases. **Operator decision Q1** |
| F4 | **Header -> Notifications -> `buildlog` store + `BuildLogDialog` + `IconButton`.** CONTEXT D3-04 converts only auth/profile/layout. | `[VERIFIED: Header.vue:83,136; Notifications.vue:33,49,82-83; BuildLogDialog.vue:2,25]` | Pull `buildlog` store (125 lines), `BuildLogDialog` (144) and `IconButton` forward, or ship Notifications without the row-click dialog. **Operator decision Q2** (recommend pull-forward: BuildLogDialog is the first real `AppModal` consumer) |
| F5 | **Compile success is not proof.** Removed BS4 *functions* are emitted as literal CSS; only color-math contexts error. | `[VERIFIED: sass 1.107.0 run]` `background-color: theme-color(primary);` found in compiled CSS from `awesome-bootstrap-checkbox.scss:134` | Theme gate = assertions over compiled CSS (selector presence, no `theme-color(`, media-query boundaries, key colors) |
| F6 | **`right` on `b-nav-item-dropdown` is a no-op** (no `right`/`end` prop; `placement` default `bottom-start`). | `[VERIFIED: dist/BDropdown-BY-E0SHv.js:92; dist/types/ComponentProps.d.ts:1245-1284]` | Header's two dropdowns need `placement="bottom-end"` (`[ASSUMED]` that `BNavItemDropdown` forwards it; verify in Wave 3) |
| F7 | **The Phase-1 construct gate bans `@dismissed`**, so Phases 5-7 pages that keep `<app-alert @dismissed>` (UI-SPEC C3) would fail CI. | `[VERIFIED: vue/scripts/check-vue2-constructs.cjs: { id: 'dismissed-event', re: /@dismissed\|v-on:dismissed/ }]`; the script lives in the **frozen** tree | Narrow the pattern to `b-alert`/`b-modal` tags (needs `Vue2-Freeze: parity-fix`) or rename the wrapper event. **Q3** |
| F8 | UI-SPEC names the styling entries backwards. In Vue 2, `styles/theme.scss` = the full CSS entry imported once by `App.vue`; `styles/app.scss` = variables+mixins **partial** that every component `.scss` imports. | `[VERIFIED: vue/src/styles/app.scss (functions, variables, bootstrap variables, mixins only), theme.scss (bootstrap, icon fonts, theme partials); App.vue: <style src="./styles/theme.scss" lang="scss" />]` | Keep Vue 2's names and roles; do not "fix" them |
| F9 | `vue-jwt-decode@0.1.0` is just `JSON.parse(atob(seg))` merged; plain `atob`, **not** base64url. Cypress forges tokens with plain `btoa`. | `[VERIFIED: vue/node_modules/vue-jwt-decode/src/decoder.js; vue/cypress/support/session.js:16-26]`; npm legitimacy `SUS no-repository` | Do not install it; write a ~10-line helper with identical semantics |
| F10 | The Phase-2 dist/source gates stay green with Rollbar 4.2.1 + bootstrap-vue-next 1.2.4 + the full SCSS theme bundled: no `process.env`, no `import.meta.env`, no `new Function`/`eval`. | `[VERIFIED: scratch `vite build` + `tests/contract/dist-contract.cjs` + grep]` (only miss: BUILD_YEAR literal absent because the scratch entry did not use it) | No Phase 2 gate needs loosening |

### CONTEXT open items, resolved

- **UI-01 call-site count.** `[VERIFIED: grep over vue/src]` `$bvModal.show` = 14, `$bvModal.hide` = 17, `confirmDialog(`/`confirmLeave(` call sites = 11 (AdminUsers 2, DeviceDetail 2, Devices 2, Enviros 1, Profile 1, Rsakeys 2, TransformerEditor 1; excludes the two util files) -> **42** (REQUIREMENTS says 41; UI-SPEC's reconciliation to 42 is right). `$toasted` = 5 call sites in 4 files (Apikeys 1, Enviros 1, Profile 1, Rsakeys 2). `<b-modal` tags = 15. Phase 3 delivers wrappers + tests; pages convert their own sites in Phases 5-7.
- **Auth page paths.** `vue/src/pages/Login/Login.vue`, `pages/OAuthReturn/OAuthReturn.vue`, `pages/PasswordReset/PasswordReset.vue`, `pages/Error/Error.vue` (+ `Error.scss`); imported in `vue/src/Routes.js:7-10` as `@/pages/Login/Login` etc.
- **env.js drift normalization.** None needed (F2).

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Session truth, JWT issuance, CSRF token minting, OAuth exchange | API / Backend (`/api/v2/*`) | - | The console only holds an in-memory access token and re-mints it from the httpOnly session cookie (`POST /session/token`) |
| Token storage, expiry timer, identity-switch reset | Browser / Client (Pinia `auth`/`profile`) | - | Memory-only is a security property (REQUIREMENTS "Persist auth tokens" out of scope) |
| Route guarding (`PUBLIC_PATHS`, `/app/*`, admin) | Browser / Client (vue-router guard) | API (enforces admin on every `/api/v2/admin` route) | Guard is "a UX gate only" per Routes.js comment; fail closed |
| Static delivery of the Vue 3 dist, CSP, canary cookie `map` | CDN / Static (nginx in the console image) | - | Phase 2 built this; Phase 3 adds only same-origin assets (fonts bundled) so CSP is unchanged |
| Modal/toast/alert/tab/checkbox behaviour | Browser / Client (wrapper layer over bootstrap-vue-next) | - | D3-06: wrappers absorb drift so pages do not |
| Theme (Bootstrap 5.3 + Vue 2 theme SCSS) | Browser / Client (build-time Sass -> one CSS bundle) | CDN / Static | Compiled once by Vite |
| Error telemetry + redaction | Browser / Client (Rollbar plugin, scrub config) | Rollbar SaaS (`api.rollbar.com`, already in CSP) | Redaction must happen client-side before send |
| Build hash / env label / API hostnames | Build time (`vite.config.js` -> `src/env.js`) | Browser reads constants | `src/env.js` is the only `import.meta.env` reader (TOOL-04) |

## Standard Stack

### Core (already pinned by Phase 2; exact, never caret)
`[VERIFIED: vue/next/package.json read this session]`

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| vue | 3.5.45 | Runtime-only build | locked D-01 |
| vue-router | 4.6.4 | `createWebHashHistory`, guards | locked D-01 |
| pinia | 4.1.0 (+ explicit `@vue/devtools-api` 8.2.1) | Options-style stores; `mapState`/`mapActions`/`mapStores` exported `[VERIFIED: node_modules/pinia/dist/pinia.js export list]` | locked D-01 / SPIKE-03 |
| bootstrap | 5.3.8 | SCSS source for the theme | locked D-01 |
| bootstrap-vue-next | 1.2.4 | Components, `useModal`, `useToast`, `createBootstrap` | locked D-01 / SPIKE-01 GO |
| rollbar | 4.2.1 | `new Rollbar(config)` | locked D-01 / SPIKE-02 GO |
| vite / @vitejs/plugin-vue | 8.3.7 / 6.0.10 | build | locked |
| cypress | 16.3.0 | Oracle + contract specs | locked |

### New in Phase 3 (all must be exact `x.y.z`: `tests/unit/pins.cjs` fails on any range)

| Library | Version | Purpose | Notes |
|---------|---------|---------|-------|
| sass | **1.108.2** | Theme compile (`@import` stays, DEFER-04) | Latest `1.109.0` was published 2026-12-08 (too new for the 14-day rule); `1.108.2` = 2026-11-11 `[VERIFIED: npm view sass time, 2026-12-09]`. Vue 2 resolved `1.107.0` and the scratch compiles used it, so either is tested territory; `1.108.2` is the newest eligible |
| unplugin-vue-components | 32.1.0 | Kebab `<b-*>` auto-resolution via `BootstrapVueNextResolver` from `bootstrap-vue-next/resolvers` | SPIKE-01 pin; seam verdict OK `[VERIFIED: gsd package-legitimacy]`; set `dts: false`, `dirs: []` (JS project, avoid scanning `src/components` / writing `components.d.ts`) |
| awesome-bootstrap-checkbox | 1.0.1 | `.abc-checkbox` raw markup in List/Devices (Phase 5) | Vue 2 resolved `1.0.1`; seam OK; decision (A) feasible, see Theme |
| animate.css | 4.1.1 | `.animated .fadeInUp` | Vue 2 resolved `4.1.1`; seam OK |
| font-awesome | 4.7.0 | `fa fa-*` (OAuth glyphs, search) | exact in Vue 2 |
| line-awesome | 1.3.0 | `la la-*` shell icon set | exact in Vue 2 (newer versions exist; keep 1.3.0 for parity) |

**Not installed (deliberate):** `vue-jwt-decode` (F9; seam `SUS no-repository`), `glyphicons-halflings` (seam `SUS no-repository`; `git grep glyphicon` over `vue/src` `*.vue`/`*.js` returns no hits, only SCSS selectors in `_mixins.scss` `thumb` - dropping it is a UI-SPEC deviation, **Q4**).

**Optional, only if Q1 option A is chosen:** `@cypress/grep` 7.0.0 (published 2026-08-26, peer `cypress >=15.10.0`, seam OK) `[ASSUMED]` - package name from training knowledge, not checked against its official docs this session.

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `@import 'bootstrap-vue-next/src/styles/styles.scss'` in `theme.scss` (recommended) | plain `bootstrap-vue-next/dist/bootstrap-vue-next.css` | The plain-CSS import is hoisted by Sass **above** all generated CSS, so BVN would sit *before* Bootstrap in the cascade; the SCSS source keeps BS -> BVN -> theme order exactly like Vue 2's `bootstrap-vue/src/index` and honours our variables `[VERIFIED: compiled both; BVN `.b-avatar` at byte 352081, `.btn-default` 156672, `.input-transparent` 479095 in the built CSS]` |
| Vitest now for store tests | Cypress harness + pure Node tests | Vitest 5.1.2 is exactly 14 days old (2026-11-25), 5.1.1 is eligible; TEST-02 (Phase 4) owns Vitest. Plain Node cannot import the copied core (`api.js` imports `"./../utils/cookies"` extensionless; Node ESM requires extensions) |

**Installation (executor, after the legitimacy checkpoint for the yarn.lock change as in Phase 2):**
```bash
cd vue/next
yarn add --exact --ignore-scripts sass@1.108.2 unplugin-vue-components@32.1.0 awesome-bootstrap-checkbox@1.0.1 animate.css@4.1.1 font-awesome@4.7.0 line-awesome@1.3.0
```

**Version verification** (run 2026-12-09): `npm view sass dist-tags` -> `latest 1.109.0`; `npm view unplugin-vue-components@32.1.0 peerDependencies` -> `{ "@nuxt/kit": "^3.2.2 || ^4.0.0", "vue": "^3.0.0" }`; `npm view @cypress/grep` -> `7.0.0`, peer `cypress >=15.10.0`.

## Package Legitimacy Audit

| Package | Registry | Age | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|-----|-----------|-------------|---------|-------------|
| sass | npm | 10+ yrs (pinned version 2026-11-11) | 46.6M/wk | github.com/sass/dart-sass | seam `SUS` reason `too-new` (about the **latest** 1.109.0, 2026-12-08) | Approved at `1.108.2` (>=14 days). No name-level concern; no checkpoint needed beyond the normal lockfile review |
| unplugin-vue-components | npm | published 2026-05-20 (32.1.0) | 2.9M/wk | github.com/unplugin/unplugin-vue-components | OK | Approved (SPIKE-01 pin) |
| awesome-bootstrap-checkbox | npm | 2024-09-25 | 13k/wk | github.com/flatlogic/awesome-bootstrap-checkbox | OK | Approved (already in Vue 2) |
| animate.css | npm | 2020-09-07 | 838k/wk | not captured by the seam output | OK | Approved |
| font-awesome | npm | 2016-10-24 | 1.2M/wk | FortAwesome/Font-Awesome | OK | Approved |
| line-awesome | npm | 1.3.0 old; latest 2026-11-05 | 61k/wk | github.com/icons8/line-awesome | OK | Approved at exact `1.3.0` |
| glyphicons-halflings | npm | 2018-03-02 | 2.8k/wk | none | SUS `no-repository` | **Not installed** (recommend drop, Q4). If the operator insists: planner adds `checkpoint:human-verify` |
| vue-jwt-decode | npm | 2018-01-16 | 4.4k/wk | none | SUS `no-repository` | **Not installed** (replaced by a local helper, F9) |
| @cypress/grep | npm | 2026-08-26 | 850k/wk | cypress-io | OK | Optional (Q1-A). `[ASSUMED]`: gate its install behind `checkpoint:human-verify` per the package-name provenance rule |

**Packages removed due to SLOP:** none. **Packages flagged SUS:** `glyphicons-halflings`, `vue-jwt-decode` (neither installed), `sass` only for the unpinned latest.
Postinstall check: `npm view <pkg> scripts.postinstall` is covered by the seam (`postinstall: null` on every row above); `yarn add --ignore-scripts` stays mandatory (Phase 2 rule).

## Architecture Patterns

### System Architecture Diagram

```
Browser loads /  (nginx: no cookie -> Vue 2 dist; thx_console=next -> html-next dist)       [Phase 2, unchanged]
        |
        v
index.html -> /src/main.js  (one <script type=module>, no inline script: dist-contract gate)
        |
        |  BOOT ORDER (each step depends on the previous one)
        |  1  api = new Api(apiHostname)                  core/api.js, byte-copied; hostname from src/env.js
        |  2  pinia = createPinia(); pinia.use(({store}) => store.$api = markRaw(api))
        |  3  app.use(pinia)                              stores now creatable (guards call useXStore() inside the guard)
        |  4  app.use(createBootstrap())                  provides the orchestrator registry at app level (SPIKE-01 f)
        |  5  app.use(rollbarPlugin, {...})               sets app.config.errorHandler + $rollbar/provide('rollbar')
        |  6  installUi(app)                              app.runWithContext(() => useModal()/useToast()) cached
        |  7  app.use(router)                             FIRST NAVIGATION STARTS HERE (async guard, may POST /session/token)
        |  8  app.mount('#app')                           root renders <BApp><router-view/></BApp>; BApp marks orchestrator installed
        v
App.vue created():  await router.isReady()  ->  currentPath
        |   hydrateSession({forcePrime: currentPath === '/oauth-return'})
        |   not authed + non-public path -> push('/login')      authed + ('/' or '/app') -> push('/app/dashboard')
        v
router.beforeEach(to, from, next)   (verbatim port)
   PUBLIC_PATHS.includes(to.path) -> next()        !to.path.startsWith('/app') -> next()
   authed = store.accessToken || await auth.hydrateSession()   -> else next('/login')
   ADMIN_PATHS && !(await isAdminSession()) -> next('/app/dashboard')   (profile {} -> fetch -> admin === true else fail closed)
        v
 /login /password-reset /error /oauth-return          /app  -> Layout { Header, Sidebar, ImpersonationBanner, <router-view>, AppFooter }
   (auth pages, Widget + AppAlert + b-* via resolver)       children: Phase-3 placeholders, replaced by Phases 5-6
        |
        +--> confirm()/confirmLeave()  (module fns, no vm)  -> modalApi.create({... slots:{ok,cancel}}) -> BApp orchestrator renders it
        +--> notify()/copied()                                -> toastApi.create({... modelValue: ms})
        +--> uncaught component error -> app.config.errorHandler -> rollbar.error(err,{vueInfo,component}) -> scrubFields applied -> api.rollbar.com
```

### Recommended Project Structure (`vue/next/`)

```
src/
  main.js                     boot order above (replaces the Phase-2 skeleton)
  env.js                      + apiHostname, consoleHostname, landingHostname, rollbarAccessToken (named reads only)
  App.vue                     <BApp><router-view/></BApp>; created(): isReady + hydrate (Options API, P5)
  router.js                   export PUBLIC_PATHS (single source), routes, guards
  hostnames.js                pure computeHostnames(env, origin) + $hostnames global property
  core/api.js                 BYTE COPY  (drift-guarded)
  config.js                   BYTE COPY
  utils/{avatar,buildLog,cookies,deviceGeo,deviceSettings,envJson,keyNames,platforms,transformerUsage}.js   BYTE COPIES
  stores/auth-storage.js      BYTE COPY of store/auth-storage.js (+ logPaging.js if buildlog is pulled forward, Q2)
  lib/jwt.js                  ~10 lines, identical semantics to vue-jwt-decode (plain atob)
  stores/{auth,profile,layout}.js (+ buildlog.js per Q2)  Pinia options stores; build.js stays
  plugins/rollbar.js, plugins/rollbar-config.js
  ui/{confirm.js,notify.js,modal.js,AppModal.vue,AppAlert.vue,AppTabs.vue,AppTab.vue,AppCheckbox.vue,AppCheckboxGroup.vue,install.js}
  components/{Layout,Header,Sidebar,Sidebar/NavLink,AppFooter,ImpersonationBanner,Widget,Loader,Notifications}/  (+ BuildLogDialog, IconButton per Q2)
  pages/{Login,OAuthReturn,PasswordReset,Error}/  + pages/_placeholder/PagePlaceholder.vue
  styles/ theme.scss (full, imported once) app.scss (vars+mixins partial) _*.scss  (ported)
  fonts/ assets/thinx/default_avatar_sm.png
public/assets/thinx/img/logo_white_200.png
contract/index.html + contract/main.js        dev-server-only harness (not in build input; see Validation)
cypress/ (Vue-3-only specs) + cypress.config.js (ESM) + scripts/run-oracle.sh
tests/contract/drift-guard.cjs  tests/unit/{theme-compile,rollbar-config,hostnames,jwt,boot-contract}.*
```

### Pattern 1: `useConfirm()` / `app.runWithContext()` (UI-01) - EXECUTED

**What:** One module-level cached controller API; plain functions `confirm()` / `confirmLeave()` usable from Options-API pages and `beforeRouteLeave`; `useConfirm()` returns the same two functions for `setup()` callers.
**Why it works** (all `[VERIFIED: installed 1.2.4 source]`):
- `useModal()` throws `"useModal() must be called within setup(), and BApp, useRegistry or plugin must be installed/provided."` when `inject(orchestratorRegistryKey)` is null (`dist/src/composables/useModal/index.mjs`). `app.use(createBootstrap())` provides the registry at app level, so `app.runWithContext(() => useModal())` succeeds **before mount** (SPIKE-01 f; Vue docs: `runWithContext` "runs the callback immediately", `inject()` reads app-provided values) `[CITED: vuejs.org/api/application.html]`. Because the plugin provides the registry, the root component *could* also call it; the ROADMAP's "root cannot call the composables" only bites when relying on `<BApp>` alone.
- `create()` additionally throws `"BApp component must be mounted to use the modal controller"` until `<BApp>` has set `_isOrchestratorInstalled` (BApp-DZ9AITOm.js:65-66). The wrapper catches this and resolves `false`.
- The orchestrator renders each `slots` entry through `resolveDynamicComponent(comp)` with the slot scope as props (BApp-DZ9AITOm.js:140-143), so a slot value is a **functional component** `(scope) => h(...)`, not a VNode.
- `BModal` renders `<slot name="ok">` / `<slot name="cancel">` **as the buttons themselves** (BModal-DtQlIFNn.js:452,468). A custom slot therefore must render the button and call `scope.ok` / `scope.cancel`.
- `focus` accepts `'ok'|'cancel'|'close'` (template refs of the *default* buttons) or any other string, which is resolved with `getElement(props.focus, element)` and fed to the focus trap's `initialFocus` (BModal-DtQlIFNn.js:256-263,301). With custom slot buttons use a selector.
- `ev.ok` is set by BApp `setEventOk`: `event.ok = event.trigger === "ok" ? true : event.trigger === "cancel" ? false : null` (BApp-DZ9AITOm.js:60-62), so Esc/backdrop/X give `null` -> `ev.ok === true` is false.

**Executed result** (scratch app, `vite dev`, real Chrome headless driven over CDP; `app.config.warnHandler` counted warnings; `okTitle: 'Leave without saving', cancelTitle: 'Keep editing', autoFocusButton: 'cancel'`):

| Trigger | Variant B (custom slots, recommended) | Variant A (UI-SPEC literal VNode in `okTitle`) |
|---------|----------------------------------------|-----------------------------------------------|
| Opens, initial focus | `btn btn-secondary confirm-cancel-btn \| Keep editing` | focus text `{"__v_isVNode": true,...` (button label is JSON) |
| `[data-cy=confirm-ok]` / `[data-cy=confirm-cancel]` present | yes / yes | **no / no** |
| OK click | `true` | `true` |
| Cancel click, Esc, backdrop click, header X | `false` x4 | `false` |
| `.modal` nodes left after each cycle | 0 | 0 |
| Second `confirm()` while one is open | `false` (module flag) | - |
| `[Vue warn]` count (`warnHandler`) | 0 | 0 |
| Enter on focused "Keep editing" | not reproducible with raw CDP `rawKeyDown` (no `char` event, modal stayed open); SPIKE-01 already proved it in Cypress (`{enter}` -> `false`) and it is the cancel button by construction | - |

**Example (production shape, `src/ui/confirm.js`):**
```js
import { h } from 'vue';
import { useModal, BButton } from 'bootstrap-vue-next';

// Hooks and id frozen by UI-SPEC P4 / vue/src/utils/confirmDialog.js:12-14
export const CONFIRM_DIALOG_ID = 'confirm-dialog';
export const CONFIRM_OK_HOOK = 'confirm-ok';
export const CONFIRM_CANCEL_HOOK = 'confirm-cancel';

let modalApi = null;     // cached once in installUi(app); never call useModal() per call
let open = false;        // single dialog id -> second confirm() while open resolves false

export function installConfirm(app) {
  modalApi = app.runWithContext(() => useModal());
}

export async function confirm(message, options = {}) {
  if (open) return false;
  open = true;
  let ctl = null;
  try {
    if (!modalApi) return false;
    const { title, okTitle = 'OK', cancelTitle = 'Cancel', okVariant = 'primary', cancelVariant = 'secondary',
            autoFocusButton, size, bodyClass } = options;
    const OkBtn = (scope) => h(BButton, { variant: okVariant, class: 'confirm-ok-btn', onClick: scope.ok },
      () => h('span', { 'data-cy': CONFIRM_OK_HOOK }, okTitle));
    const CancelBtn = (scope) => h(BButton, { variant: cancelVariant, class: 'confirm-cancel-btn', onClick: scope.cancel },
      () => h('span', { 'data-cy': CONFIRM_CANCEL_HOOK }, cancelTitle));
    ctl = modalApi.create({
      id: CONFIRM_DIALOG_ID, title, body: message, size, bodyClass,
      lazy: true, unmountLazy: true, noCloseOnBackdrop: false, noCloseOnEsc: false,
      slots: { ok: OkBtn, cancel: CancelBtn },
      focus: autoFocusButton === 'cancel' ? '.confirm-cancel-btn' : '.confirm-ok-btn',
    });
    const ev = await ctl.show();
    return ev.ok === true;
  } catch (e) {
    return false;                       // never reject to the caller (UI-SPEC outcome table)
  } finally {
    open = false;
    if (ctl) { try { await ctl.destroy(); } catch (_) { /* nothing left to clean */ } }
  }
}

export function confirmLeave() {
  return confirm('You have unsaved changes. Leave anyway?', {
    title: 'Unsaved Changes', okVariant: 'warning', okTitle: 'Leave without saving',
    cancelTitle: 'Keep editing', autoFocusButton: 'cancel',
  });
}

export function useConfirm() { return { confirm, confirmLeave }; }
```
The strings are the verbatim values of `vue/src/utils/confirmLeave.js:11-21` (`'You have unsaved changes. Leave anyway?'`, `'Unsaved Changes'`, `okVariant: 'warning'`, `okTitle: 'Leave without saving'`, `cancelTitle: 'Keep editing'`, `autoFocusButton: 'cancel'`). Option keys actually used by the 11 Vue 2 call sites: `title, okVariant, okTitle, cancelTitle, autoFocusButton, bodyClass, size` `[VERIFIED: grep over vue/src/pages]`; no other key needs mapping.

**From `beforeRouteLeave` (outside `setup()`):** `async beforeRouteLeave() { return this.dirty ? await confirmLeave() : true; }` - returns the boolean, which vue-router 4 treats as allow/cancel. SPIKE-01's thin slice did exactly this against a real router (cancel stays, OK navigates, `useModal` called once).

**Declarative modals (`AppModal`, 15 `<b-modal>` tags):** thin `BModal` wrapper, defaults `lazy`, `unmount-lazy`; forwards attrs/listeners; exposes `show()`/`hide()`. `useModal().show(id)` and `.hide(undefined, id)` are **silent no-ops** on declarative modals in 1.2.4 (`defineExpose({ id: computedId })` exposes a computed ref compared without unwrapping) `[VERIFIED: SPIKE-01 F2, source read]`. Provide `showModal(id)`/`hideModal(id)` in `ui/modal.js` as `modalApi.get(id)?.show()/hide()` (uses `toValue`, verified in SPIKE-01) or use `v-model`. The `@ok` event payload's `preventDefault()` is supported by BModal's triggerable events.

### Pattern 2: Pinia init order, stores and the mechanical Vuex mapping

**Order** (Pinia docs: plugins apply "to stores created after the plugins themselves, and after `pinia` is passed to the app"; call the store *inside* the guard, never at module top level) `[CITED: pinia.vuejs.org/core-concepts/plugins.html, /outside-component-usage.html]`: `createPinia()` -> `pinia.use($api plugin)` -> `app.use(pinia)` -> ... -> `app.use(router)`. The initial navigation starts inside `app.use(router)`, so Pinia must already be installed; passing the instance explicitly (`useAuthStore(pinia)`) is the safest form in `router.js`.

**`$api` plugin:** `pinia.use(({ store }) => { store.$api = markRaw(api); })` (`markRaw` is the documented way to attach non-reactive externals). Actions use `this.$api` exactly as Vuex actions used `this.$api` (the Vuex store had `store.$api = Api` set in `main.js:17`).

**Mapping table** (verbatim sources read this session: `store/auth.js`, `profile.js`, `layout.js`):

| Vuex | Pinia options store |
|------|---------------------|
| `namespaced: true`, `state: {...}` | `defineStore('auth', { state: () => ({ user: null, accessToken: null, refreshToken: null }) })` |
| `mutations: { setAccessToken(state, token) {...; this.$api.setAccessToken(state.accessToken)} }` | action `setAccessToken(token) { this.accessToken = token \|\| null; this.$api.setAccessToken(this.accessToken); }` (a mutation becomes a plain action; `this.$api` -> plugin property) |
| `actions: { x({commit, dispatch, state}, payload) }` | `actions: { x(payload) { this.y(); ... } }`; `dispatch('clearSession')` -> `this.clearSession()` |
| `commit('profile/saveProfile', {}, { root: true })` (`auth.js:123`) | `useProfileStore().saveProfile({})` **inside the action body** (lazy; never at module top level) |
| `getters: { isAuthenticated(state) }` | `getters: { isAuthenticated: (state) => !!state.accessToken, getAccessToken: (s) => s.accessToken }` |
| `mapState('layout', {sidebarClose: s => s.sidebarClose})` | `mapState(useLayoutStore, { sidebarClose: (s) => s.sidebarClose })` |
| `...mapGetters({ getProfile: 'profile/getProfile' })` **kept in `methods:`** (v1.999 convention) | `...mapState(useProfileStore, ['getProfile'])` kept in `methods:`. Pinia's wrapper reads the store through `this.$pinia` and returns the getter *value*, so `this.getProfile()` still returns the profile object, as Vuex `mapGetters` did. `[ASSUMED]` from Pinia's documented `mapState` behaviour (the Options-API page only links to it); lock it with the Header/Sidebar contract test |
| `this.$store.commit('profile/saveProfile', {})` in pages | `useProfileStore().saveProfile({})` or `mapActions(useProfileStore, ['saveProfile'])` |
| `store.state.profile.profile` in `Routes.js:164` | `useProfileStore(pinia).profile` |

Verbatim values to preserve (do not retype from memory):
- `profile` initial state `profile: {},` (`profile.js:18`) - the "`{}` until fetched" sentinel; `fetchProfile` throws `new Error('Could not reach the server.')` only when `result.networkError` and otherwise keeps the profile (`profile.js:103-111`).
- `auth.logout` ends with `commit('profile/saveProfile', {}, { root: true });` after `await dispatch('clearSession')`; `clearSession` clears the expiry timer and calls `clearLegacyAuthStorage()` then sets access/refresh/user to `null`. The reset lives in `logout`, **not** in `clearSession`, with the explicit comment that `scheduleExpiry`'s expire path must not blank the admin menu (`auth.js:118-123`).
- Module-private `let expiryTimerId = null;` and `let hydratePromise = null;` stay module-level, not Pinia state (`auth.js:8,12`).
- `layout`: `sidebarClose: true`, `sidebarActiveElement: null`; `switchSidebar(value)`: `if (value) state.sidebarClose = value; else state.sidebarClose = !state.sidebarClose;` (`layout.js:8-14`). Header also reads `sidebarStatic` from this store, which does not exist (undefined in Vue 2); keep it undefined, do not invent it.

### Pattern 3: Router + `isReady()` boot (AUTH-02)

Verbatim facts from `vue/src/Routes.js`: `const PUBLIC_PATHS = ['/login', '/password-reset', '/error', '/oauth-return'];` (line 153), `const ADMIN_PATHS = ['/app/admin'];` (154), and the same list duplicated in `App.vue` (line 13: `const PUBLIC_PATHS = ["/login", "/password-reset", "/error", "/oauth-return"];`) with the comment "Keep in sync with Routes.js PUBLIC_PATHS". **Export it once from `router.js`** and import it in `App.vue`; add a unit/source assertion that exactly one `PUBLIC_PATHS =` definition exists under `src/`.

```js
// router.js (guards verbatim; stores called INSIDE the guard)
import { createRouter, createWebHashHistory } from 'vue-router';
export const PUBLIC_PATHS = ['/login', '/password-reset', '/error', '/oauth-return'];
const ADMIN_PATHS = ['/app/admin'];
// ... routes: same table as Routes.js with placeholder children; last entry:
//   { path: '/:pathMatch(.*)*', name: 'RootError', component: ErrorPage }
router.beforeEach(async (to, from, next) => {
  if (PUBLIC_PATHS.includes(to.path)) return next();
  if (!to.path.startsWith('/app')) return next();
  const auth = useAuthStore(pinia);
  const authed = !!auth.accessToken || !!(await auth.hydrateSession());
  if (!authed) return next('/login');
  if (ADMIN_PATHS.some((p) => to.path.startsWith(p))) {
    if (!(await isAdminSession())) return next('/app/dashboard');
  }
  next();
});
```
`next()` remains valid in vue-router 4 and keeps the port verbatim. Catch-all syntax `{ path: '/:pathMatch(.*)*', ... }` `[CITED: router.vuejs.org/guide/migration/]`. `router.onReady(cb, err)` -> `await router.isReady()` (migration guide: "replaced with `router.isReady()`"), `router.currentRoute.path` -> `router.currentRoute.value.path`. `NavigationDuplicated` is no longer thrown for a duplicate push (it resolves with a `NavigationFailure`), so `pushIfNeeded` keeps the `this.$route.fullPath === location` early return and drops the catch (UI-SPEC C6). The path `/` also matches the catch-all (as in Vue 2, where `*` rendered ErrorPage until `App.created` pushed on).

**Mount first, gate in `App.created()`** (do not `isReady().then(mount)`): Vue 2 mounted immediately and `App.created` awaited `onReady`. Gating the mount instead would change the visible boot and the request order the specs count. The deep-link spec requires **two** `POST /session/token` calls on a logged-out cold load of `/#/app/history` (`cy.wait(['@unstubbed', '@unstubbed'])`: "the guard, then App.vue after onReady") `[VERIFIED: deep-link.spec.js:56-60 comment]`. Preserve: guard hydrate (fails, `hydratePromise` cleared in `finally`) -> redirect `/login` -> `App.created` hydrate again. Also preserved by construction: one `fetchProfile` per Layout mount (Header `mounted`), two build-log reads (Header + Notifications) on the dashboard.

`window.location.hash = '#/login'` in `core/api.js:32` and `auth.js:139` navigates a Vue-Router-4 hash history through `popstate`/hashchange; the `auth-extras` AUTH-03 spec (6 s token) proves it end-to-end. `[ASSUMED]` that the browser raises the event vue-router listens to; confirm on the first oracle run.

### Pattern 4: `notify()` (UI-02)

Per SPIKE-01 (e)/F3: `useToast()` cached through `runWithContext`; `create({ body, variant, modelValue: ms })`; `try { await ctl.show(); } finally { await ctl.destroy(); }` (a raw toast node stays in the DOM at opacity 0 until destroyed). Default placement for orchestrator toasts is `position?: ContainerPosition` default `'top-end'` `[VERIFIED: dist/types/ComponentOrchestratorTypes.d.ts "@default 'top-end'"]` = top-right, matching vue-toasted. Map `success->success`, `error->danger`, `info->info`, `warning->warning`; `copied()` = 2000 ms. Never reject (swallow, like `confirm`). Specs assert `.toast.show`, not `.toast`. The frozen call sites pass `duration: 2000` everywhere (5 sites / 4 files: Apikeys 1, Enviros 1, Profile 1, Rsakeys 2 `[VERIFIED: grep]`).

### Pattern 5: UI-03 wrappers (read from installed typings/source; behaviour to be locked by contract tests written first)

- **AppAlert:** `BAlert` has `modelValue?: boolean | number` (visibility), `dismissible`, `closeLabel`, `variant`, plus BV2-compatible `show`/`visible` props with a watcher on `props.show` (`useShowHide-Dpld86ys.js:70-83`), and emits `close` (a triggerable event; the close button calls `hide("close")`, BAlert-DdfFcjWF.js:239-266) `[VERIFIED]`. There is **no** `dismissed`. Wrapper: Options API, `props: { show, variant, dismissible }`, local `visible`, `watch: { show(v) { this.visible = v } }`, `@close` -> `this.visible = false; this.$emit('dismissed')`, `emits: ['dismissed']`. `[ASSUMED]` the exact `modelValue`/`close` interplay; the contract test (false->true re-show after dismissal, `v-if` and `:show` modes, `data-cy`/class passthrough, no close control when not dismissible) is written **before** the component.
- **AppTabs/AppTab:** `BTabs` props `modelValue?: string` (tab **id**) and `index?: number` `[VERIFIED: ComponentProps.d.ts:834-863]`; `BTab` has `id`, `titleLinkAttrs`, `title`, `lazy`, `unmountLazy` (`:820-833`). Expose `v-model:index` and `v-model:id` as two separate props; give every `AppTab` a stable explicit `id`; forward `title-link-attrs` for the `data-cy="tab-*"` hooks; panes need `data-cy="pane-*"`.
- **AppCheckbox/Group:** `BFormCheckbox` declares `emits: ["update:modelValue", "update:indeterminate"]` only (BFormCheckbox-BYNGQgr2.js:124), so `@change` is **not** a component event: it falls through as a native DOM `change` listener and receives an `Event`. Wrapper: `modelValue` in, `update:modelValue` out, and emit `change` with the **value** (boolean/array) plus `native-change`; keep `aria-label`, `value`, `disabled`, `data-cy` passthrough.

### Pattern 6: Rollbar plugin (OBS-01) - see Code Examples. Pattern 7: hostnames/env, Pattern 8: drift-guard, Pattern 9: theme - each has its own section below.

### Anti-Patterns to Avoid
- **Passing VNodes to `okTitle`/`cancelTitle`/`title`-style string props** (F1). Use slots.
- **Calling `useModal()`/`useToast()` per call or at module top level** (throws outside `setup()`/before the plugin).
- **`import { confirmDialog } from 'utils/confirmDialog'` in `vue/next`** - those two utils are `vm.$bvModal`/`vm.$createElement` code; copying them would drag Vue 2 into the drift set.
- **Blind `mr-`->`me-` regex** (UI-SPEC DO-NOT-RENAME list stands; theme utilities `mr-xs`, `ml-xs`, `mt-lg`... are defined by our SCSS).
- **Treating `sass` exit 0 as a pass** (F5).
- **`isReady().then(() => app.mount())`** (changes boot order and spec-visible request counts).
- **Defining `PUBLIC_PATHS` in two files.**

### Pattern 7: `env.js` additions and the `$hostnames` replacement

`vue/next/src/env.js` currently exports only `MODE_MARKER`, `buildHash`, `buildYear`, `environment` `[VERIFIED: file read]`. Add **named** reads, one per line (never the bare `import.meta.env`; `bare-import-meta-env` gate), e.g. `export const apiHostname = String(import.meta.env.VUE_APP_API_HOSTNAME || '');`, same for `VUE_APP_CONSOLE_HOSTNAME`, `VUE_APP_LANDING_HOSTNAME`, `VUE_APP_ROLLBAR_ACCESS_TOKEN`. All four are already `ARG`/`ENV` in `vue/Dockerfile`, so no Dockerfile/CI change (the Rollbar token is inlined as a literal by design; the dist-contract gate only forbids `process.env`/`import.meta.env` objects).

`vue/src/mixins/hostnames.js` (read in full) computes `API = (apiHostname || '').replace(/\/$/, "") + '/api/v2'`, `CONSOLE`, `LANDING` (each `process.env.X || window.location.origin`), then in `created` applies `fixUrlProtocol` to every key **except** `API` when `process.env.NODE_ENV === 'development'`. In production that condition is always true today because `vue/Dockerfile` pins `ENV NODE_ENV=development` for the whole build (SPIKE-04 recorded this and told Phase 3 to replace it "with an explicit variable (not `import.meta.env.DEV`)"). So the production-parity behaviour is simply: **`API` is never protocol-fixed; `CONSOLE` and `LANDING` always are.** Implement as a pure `computeHostnames({ api, console, landing }, origin)` in `src/hostnames.js` (unit-testable in Node, no env import), install once as `app.config.globalProperties.$hostnames = Object.freeze(...)`, and delete the mixin. Do not rely on `this.$hostnames = ...` assignment inside `created` (the Vue 2 mixin did that; on a Vue 3 public instance it is an unsupported write). `core/api.js` keeps receiving the raw `apiHostname` (it appends `/api/v2` itself), so `$hostnames.API === api.csrfBase()`.

`AppFooter` reads `buildYear`/`buildHash` from `env.js` instead of `process.env`; keep its validators (`/^\d{4}$/` and `Number(year) > 2018`; `/^[0-9a-f]{7}$/i`) and the "hide, never show `dev`" rule (UI-SPEC / `AppFooter.vue:34-39`).

### Pattern 8: AUTH-01 drift-guard (`tests/contract/drift-guard.cjs`)

**The one allowed difference does not exist** (F2). So the guard is the simplest possible and strictest possible: byte equality, an empty normalizer list, and a fail-closed tripwire so the premise cannot silently rot.

Manifest (explicit source -> destination pairs, mirroring paths so relative imports such as `../utils/cookies` resolve unchanged):

| Vue 2 source (`vue/src/`) | Copy (`vue/next/src/`) | Why |
|---|---|---|
| `core/api.js` | `core/api.js` | AUTH-01 |
| `config.js` | `config.js` | AUTH-01 |
| `utils/avatar.js`, `buildLog.js`, `cookies.js`, `deviceGeo.js`, `deviceSettings.js`, `envJson.js`, `keyNames.js`, `platforms.js`, `transformerUsage.js` | same names | AUTH-01 `utils/*`; pure, no Vue |
| `store/auth-storage.js` (and `logPaging.js` if `buildlog` is pulled forward, Q2) | `stores/auth-storage.js` (`stores/logPaging.js`) | framework-agnostic helpers; `store/auth.js` imports `./auth-storage` |

Exemptions with a recorded reason (so a *new* Vue 2 util forces a decision): `utils/confirmDialog.js`, `utils/confirmLeave.js` (Vue-2-bound: `vm.$bvModal`, `vm.$createElement`; replaced by `src/ui/confirm.js`), `core/screenHelper.js` (orphan, no importer; SPIKE-05 section (e) already listed it as an orphan).

Checks (each with a seeded red/green `--selftest`, the project's gate pattern):
1. every manifest pair is byte-identical (`Buffer.compare`; report `<file>` and first differing byte offset, never contents);
2. completeness: `readdir` of `vue/src/utils` and `vue/src/core` is a subset of manifest + exemptions;
3. tripwire: no guarded copy matches `/\bprocess\s*\.\s*env\b|import\s*\.\s*meta\s*\.\s*env\b/` (and the existing `check-source-contract` already scans them);
4. destination exists for every pair (a deleted copy is a failure, not a pass).
If a core file ever *does* need an env value, the answer is dependency injection (as `Api` already does through its constructor `hostname` argument), **not** a normalizer. This also operationalises FREEZE.md's rule "port the same fix into `vue/next` the same day": a `Vue2-Freeze:` security fix to a guarded file turns this check red until the copy is updated.

Where it runs: add to the `test:unit` chain of `vue/next/package.json`. `test:unit` already reads parent-tree files (`tests/unit/dockerfile.cjs` resolves `../../..` from its own directory to `vue/` and reads `vue/Dockerfile`), so it is CI-only with a full checkout. Do **not** add it to `test:contract`: the Docker `build-vue3` stage copies only `next/` (`COPY next/ ./`) and runs `yarn test:contract`, where `vue/src` does not exist.

### Pattern 9: Bootstrap 5.3.8 theme port - see the dedicated section below.

## Bootstrap 5.3.8 Theme Port (UI-04) - executed against the real packages

**Method actually run (scratch tree outside the repo; nothing in the repo changed):** copy `vue/src/styles/*` + fonts, link `bootstrap@5.3.8` (from `vue/next/node_modules`) and the Vue 2 icon packages, drop only the `@import '../../node_modules/bootstrap-vue/src/index';` line from `theme.scss`, compile with `sass 1.107.0`, fix one failure at a time. Then a real `vite build` (Vite 8.3.7, `NODE_ENV=production`) of an entry that imports the theme, Rollbar 4.2.1 and bootstrap-vue-next 1.2.4 (CSS 509.6 kB raw / 80.3 kB gzip, JS 294.6 kB / 98.7 kB gzip, `built in 10.01s`; fonts incl. the `la-*.svg`/`.eot`/`.ttf` families are emitted too, which is the existing Vue 2 behaviour and a Phase 7 perf-budget topic).

### Structure rule: port = copy + two shim files + a small exact-token allowlist

Keep every ported `_*.scss` byte-close to Vue 2 so review is a diff, and put all Bootstrap-5 accommodations in **two new files**:
- `_bs5-pins.scss`: imported in `app.scss` and `theme.scss` **between** `variables` and Bootstrap's `variables` (ours must precede Bootstrap's `!default`s; same rule as the UI-SPEC import order).
- `_bs5-compat.scss`: imported right after Bootstrap's mixins/CSS (functions/mixins shims below). Component `.scss` files keep `@import '../../styles/app';` (the partial), so the shims reach them without emitting CSS twice.

### Executed error ladder (unmodified Vue 2 theme -> BS 5.3.8)

| # | What happened | Where | Fix (allowlist entry) |
|---|---------------|-------|------------------------|
| 1 | `Undefined variable $form-check-input-gutter` | `node_modules/awesome-bootstrap-checkbox/awesome-bootstrap-checkbox.scss` lines 57, 72 | `_bs5-pins.scss`: `$form-check-input-gutter: 1.25rem !default;` (BS4 value; BS5 renamed it `$form-check-padding-start`) |
| 2 | `Undefined variable $table-cell-padding` | `_overrides.scss` 127-128 (`.table-no-border` margins) | exact token `-$table-cell-padding;` -> `-$table-cell-padding-x;`, plus the density pin below |
| 3 | `$color: theme-color("warning") is not a color` | `_overrides.scss:172`; 19 `theme-color(` sites in total | **one** compat function (below) instead of 19 edits; it also repairs the third-party call in step F5 |
| 4 | `Undefined mixin` `hover-focus` (`_overrides.scss:249`); then `bg-variant` x17, `text-emphasis-variant` x15 (`_utils.scss:202-238`) | | three BS 4.6.2 mixins copied verbatim into `_bs5-compat.scss` (bodies read from `vue/node_modules/bootstrap/scss/mixins/_background-variant.scss`, `_text-emphasis.scss`, `_hover.scss`) + `$emphasized-link-hover-darken-percentage: 15% !default;` |
| 5 | exit 0 with a **WARNING** "You probably don't mean to use the color value gray in interpolation" at `bootstrap/scss/_root.scss:18` | unquoted `gray: $gray-300` key in `$theme-colors` | quote it: `"gray": $gray-300` (warning gone; note `--bs-gray` is then emitted twice in `:root`, theme value last: `--bs-gray: #798892;` then `--bs-gray: #595D78;`; harmless, Vue 2 had no `--bs-gray`) |

After step 5 the theme compiles to 512,447 bytes with the 5 deprecation categories only.

### What compile-success hid (F5) - assert on the CSS, not the exit code

- `theme-color(` is **not** undefined-function-fatal: Sass passes unknown functions through. `awesome-bootstrap-checkbox.scss:134-136` calls `theme-color(primary)` etc.; before the compat function the compiled CSS contained `background-color: theme-color(primary);` (10 lines for the five `.abc-checkbox-{primary,danger,info,warning,success}` variants) and browsers drop it. After: `.abc-checkbox-primary input[type=checkbox]:checked + label::before { background-color: #2477FF; border-color: #2477FF; }`.
- BS4's `breakpoint-max` / `media-breakpoint-down` **compile fine with changed meaning** (next section).
- Dead selectors compile fine: BS5 has no `.close`, `.badge-*`, `.input-group-prepend/-append`; `.input-group-addon` never existed in BS 4.6.2 either (`grep` of `vue/node_modules/bootstrap/scss/_input-group.scss` finds only `$input-group-addon-*` variable names). **UI-SPEC correction:** its instruction to re-point the `.input-group-addon` rules (`_utils.scss:134,144,145,384,394,395,418,430,441,447,448,479,490`, `_base.scss:6`) to `.input-group-text` would *activate CSS that is dead in Vue 2* and change the look (violates P1/P3). Leave them dead. Only `.close` -> `.btn-close` (`_base.scss:175`, `_overrides.scss:83,91,316,328,369,371,372`, `Header.scss:80`) and `.badge-light/.badge-secondary` (`_overrides.scss:118,122`) are live-in-Vue-2 and need re-pointing, as UI-SPEC says.
- `.alert-default`: BS5.3's own loop emits `--bs-alert-color: var(--bs-default-text-emphasis)` for the custom key (and `--bs-list-group-color` likewise), but BS only defines those variables for the 8 standard keys, so they are undefined for `default`. The theme's own `@include alert('default')` (`_overrides.scss:378`) sets colours directly and wins. Do not use `.list-group-item-default`.

### `_bs5-compat.scss` (shims, all executed)

```scss
// BS4 function removed in BS5; one definition repairs 19 theme sites + awesome-bootstrap-checkbox.
@function theme-color($key: "primary") { @return map-get($theme-colors, $key); }

// BS 4.6.2 mixins (removed in BS5). hover-focus, bg-variant, text-emphasis-variant: copy bodies verbatim from the 4.6.2 files.

// BS4 breakpoint semantics. BS5.3.8: breakpoint-max(sm) = 575.98px. BS 4.6.2 (and Vue 2): breakpoint-max(sm) = 767.98px.
$bs4-breakpoints: (xs: 0, sm: 576px, md: 768px, lg: 992px, xl: 1200px) !default;
@function bs4-breakpoint-max($name, $breakpoints: $bs4-breakpoints) {
  $next: breakpoint-next($name, $breakpoints);
  @return if($next, breakpoint-min($next, $breakpoints) - .02, null);
}
@mixin bs4-media-breakpoint-down($name, $breakpoints: $bs4-breakpoints) {
  $max: bs4-breakpoint-max($name, $breakpoints);
  @if $max { @media (max-width: $max) { @content; } } @else { @content; }
}
```
`breakpoint-next` exists in 5.3.8 (`mixins/_breakpoints.scss:17`).

### Breakpoint boundaries (UI-SPEC flag confirmed and fixed)

`[VERIFIED: vue/node_modules/bootstrap/scss/mixins/_breakpoints.scss:40-43]` (BS 4.6.2): `@function breakpoint-max($name, $breakpoints: $grid-breakpoints) { $next: breakpoint-next($name, $breakpoints); @return if($next, breakpoint-min($next, $breakpoints) - .02, null); }`. `[VERIFIED: bootstrap@5.3.8 scss/mixins/_breakpoints.scss:43-46]`: `$max: map-get($breakpoints, $name); @return if($max and $max > 0, $max - .02, null);`. Effect measured on the unfixed theme: `.d-sm-down-none` -> `@media (max-width: 575.98px)` (Vue 2: 767.98px) and `.d-md-down-none` -> `767.98px` (Vue 2: 991.98px). The Header uses exactly these two classes (`d-sm-down-none` on the search form, `d-md-down-none` on the divider; no other template uses a `d-*-down-*` class `[VERIFIED: grep]`).

Exact-token allowlist for the copied SCSS (all 8 sites; `media-breakpoint-up`/`breakpoint-min` are unchanged between versions):

| Token | Sites | Replacement |
|-------|-------|-------------|
| `@include media-breakpoint-down(` | `Sidebar.scss:31` (`'sm'`), `Header.scss:7` (`md`), `_utils.scss:531` | `@include bs4-media-breakpoint-down(` |
| `breakpoint-max(` | `Layout.scss:20` (`sm`), `Header.scss:84` (`'lg'`), `Header.scss:121` (`'xs'`) | `bs4-breakpoint-max(` |
| `@each $breakpoint in map-keys($grid-breakpoints)` and `breakpoint-infix($breakpoint, $grid-breakpoints)` in the `.d-*-down-*` loop (`_utils.scss:~528-532`) | | `$bs4-breakpoints` (otherwise BS5's added `xxl` emits an *unconditional* `.d-xxl-down-none {display:none !important}`; BS4's `xl` is likewise unconditional because it has no next breakpoint, which is why the loop must use the 5-key map to stay identical) |

Executed result after the edit: `d-sm-down-none -> @media (max-width: 767.98px) | d-md-down-none -> @media (max-width: 991.98px)`.

### `$theme-colors` / `default`

Port the map verbatim (UI-SPEC lists the 17 keys; read from `vue/src/styles/_variables.scss`, `$theme-colors: ( primary: $blue, ... default: $default, ... progress-bg: $progress-bg, );`) with `"gray"` quoted. `variant="default"` renders: the compiled output has `.btn-default { --bs-btn-color: #fff; --bs-btn-bg: #474D84; --bs-btn-border-color: #474D84; ...}` because BS5.3's button loop iterates `map-keys($theme-colors)`. **Also set the individual Bootstrap variables**, because BS5.3 derives other maps (`*-text-emphasis`, `*-bg-subtle`, `.text-bg-*` inputs, form validation) from the standalone `$primary`..`$dark`, not from `$theme-colors`, and `$info` defaults to cyan `#0dcaf0` while the theme's `info` is `$teal`: `$primary: $blue; $secondary: rgba(#3461C1, .9); $success: $green; $info: $teal; $warning: $orange; $danger: $red; $light: $gray-100;` (`$dark` already exists in the theme). Compiled clean with these (exit 0, no warnings).

### BS4 -> BS5 default drift not covered by the UI-SPEC tables (computed, not guessed)

Method (reproducible in a ~40-line node script, recommend committing it as `vue/next/scripts/bs-var-diff.cjs`): extract the `$name:` declarations of `vue/node_modules/bootstrap/scss/_variables.scss` (4.6.2) and `vue/next/node_modules/bootstrap/scss/_variables.scss` (5.3.8) -> 485 common names; build two stylesheets `functions -> OUR _variables.scss -> bootstrap variables` (+ `variables-dark`, `maps` for 5) that emit `--v-<name>: #{inspect($name)}` for each name; compile both; diff. **174 of 485 resolved values differ** (many are only `var(--bs-border-radius)` indirections that resolve to the same value because the theme sets `$border-radius`). Differences that change what Phase 3 surfaces (or later pages) look like and are **not** in UI-SPEC's permitted-delta list (P2), with the BS4 value to pin:

| Variable | BS4 (Vue 2) | BS5 default | Visible effect if left |
|----------|-------------|-------------|------------------------|
| `$link-decoration` / `$link-hover-decoration` | `none` / `underline` | `underline` / `null` | **every link underlined** (sidebar, footer, auth links) |
| `$line-height-lg` / `$line-height-sm` | `1.5` / `1.5` | `2` / `1.25` | Error page `size="lg"` search input taller |
| `$table-color`, `$table-hover-color` | `rgba(244,244,245,.6)` | `var(--bs-emphasis-color)` (= `$body-emphasis-color`, black) | black text on the dark theme in every plain `<table>` (Phases 5-7); also set `$body-emphasis-color: $text-color` |
| `$table-bg` | `null` | `var(--bs-body-bg)` (`$violet`, opaque) | opaque violet cells over the gradient |
| `$table-cell-padding-y/x` | `.75rem` / `.75rem` | `.5rem` / `.5rem` | denser tables; pin `.75rem` (so `-$table-cell-padding-x` keeps the old margins) |
| `$input-border-color` | `#c1ccd3` | `var(--bs-border-color)` = `$border-color` = `$dark` | `.abc-checkbox` box border becomes invisible on the dark input fill |
| `$input-placeholder-color`, `$input-color`, `$input-disabled-bg` | `#798892`, `#636c72`, `#e9ecef` | `var(--bs-secondary-color)`, `var(--bs-body-color)`, `var(--bs-secondary-bg)` | placeholder/typed text colours differ |
| `$dropdown-item-padding-x`, `$dropdown-header-padding` | `1.5rem`, `.5rem 1.5rem` | `1rem`, `.5rem 1rem` | Header dropdown items narrower |
| `$list-group-item-padding-y/x` | `.75rem` / `1.25rem` | `.5rem` / `1rem` | Notifications rows shorter |
| `$alert-padding-y/x`, `$card-spacer-y/x` | `.75rem` `1.25rem`; `.75rem` `1.25rem` | `1rem`; `1rem` | alerts/cards (Phases 5-7) |
| `$pagination-padding-y` | `.5rem` | `.375rem` | Admin Users pager |
| `$zindex-modal-backdrop/-modal/-popover/-tooltip` | `1040/1050/1060/1070` | `1050/1055/1070/1080` | ImpersonationBanner is `z-index: 1050`: BS5's backdrop (1050, appended later) now covers it while a dialog is open; BS4's was below it |
| `$font-family-sans-serif` | `-apple-system, BlinkMacSystemFont, "Segoe UI", ...` | `system-ui, -apple-system, ...` | `.btn` font stack (`_overrides.scss:223` uses it); effectively the same fallback |
| `$enable-rfs` / `$enable-dark-mode` | n/a | `true` / `true` | set both `false` (UI-SPEC) |
| `$form-check-input-bg` / `-border` / checked | BS4 custom-control | `var(--bs-body-bg)` (`#333867`) / `var(--bs-border-width) solid var(--bs-border-color)` (`#040620`): about 1.8:1 against the violet (computed from the two relative luminances) | UI-SPEC's open a11y item: set `$form-check-input-bg: $dark; $form-check-input-border: var(--bs-border-width) solid $gray-400;` and screenshot |
| Genuinely permitted (P2): focus ring `.2rem` -> `.25rem`, `$btn-focus-*`, shadows, `$popover-*`, `$toast-*`, hover/active shades | | | do not hand-tune |

**Decision for the plan:** the pin file takes the BS4 value for every row above that is not under "Genuinely permitted"; a plan task re-runs the diff script at execute time and records each remaining difference as *pinned* or *accepted P2 delta* in the SUMMARY. This is the "variable by variable" evidence the requirement asks for.

### `awesome-bootstrap-checkbox` audit (UI-04): decision (A), keep the stylesheet

Compiles with BS5.3.8 after shims 1 and 3 above (it only needs `$form-check-input-gutter`, `theme-color()`, `$input-border-color`, `$input-color`, `$input-disabled-bg`, `$form-feedback-invalid-color`, all present or shimmed `[VERIFIED: grep of its variable references + clean compile]`). 63 `.abc-checkbox*` selectors in the output. Use (B) (re-skin to `.form-check`) only if the Phase 5 screenshot shows (A) cannot match. Still required: the screenshot of the 4 raw `.abc-checkbox` sites (checked/unchecked/focus/disabled) against Vue 2 before Phase 5 sign-off; the `$input-border-color` pin above is what keeps the unchecked box visible.

### `bootstrap-vue-next` styles

`@import 'bootstrap-vue-next/src/styles/styles.scss';` at the position of the old `bootstrap-vue/src/index` line. Verified: package `exports` has `"./src/styles/styles.scss"` and `files` includes `src/**/*.scss`; it `@import`s `bootstrap/scss/functions|variables|mixins` (bare specifiers) and 22 component partials; compiles with **zero warnings** under the silence list below via both the Sass JS API (`loadPaths: ['node_modules']`) and Vite (no `loadPaths` needed, Vite's importer resolved the bare specifiers). Output grew 506,230 -> 555,803 bytes versus the plain-CSS import because it is real CSS in the right place. Order in the built CSS: Bootstrap (`.btn-default` at byte 156,672) -> BVN (`.b-avatar` 352,081) -> theme (`.input-transparent` 479,095). The prebuilt `dist/bootstrap-vue-next.css` imported with a plain `@import` is hoisted by Sass above all generated CSS (verified: it appeared *before* Bootstrap), which would let Bootstrap/theme override BVN rather than the reverse.

The same hoisting applies to the other plain-CSS imports (`font-awesome.css`, `line-awesome.css`): they stay at the top, which is harmless (icon-font declarations). `@import url('https://fonts.googleapis.com/css?family=Open+Sans:300,400,400i,600,700')` stays the first line of the built CSS (verified: `@import "https://fonts.googleapis.com/..."` is the first bytes of `dist/assets/index-*.css`), which the browser requires for `@import` to apply; `fonts.googleapis.com`/`fonts.gstatic.com` are in the existing CSP.

### Sass warnings gate (UI-SPEC "zero warnings other than @import" is not achievable as written)

With sass 1.107.0 the unmodified-from-BS parts emit **five** deprecation categories, each from Bootstrap 5.3.8's own SCSS and from the theme: `[import]`, `[global-builtin]` (`map-get`, `darken`...), `[color-functions]` (`red()`, `lighten()`...), `[if-function]`, `[slash-div]`; frames: `bootstrap.scss` 8, `_functions.scss` 5, `_root.scss`/`_helpers.scss`/`_buttons.scss` 2 each, plus ours (`theme.scss` 33, `_variables.scss` 10, `_overrides.scss` 3, `_utils.scss` 1). `--quiet-deps` does not hide the Bootstrap ones because the imports are relative paths (`../../node_modules/...`), not load-path dependencies. The Sass migration is DEFER-04. Gate instead: compile with `silenceDeprecations: ['import', 'global-builtin', 'color-functions', 'if-function', 'slash-div']` and assert **zero other warnings** (this is what catches the real `gray`-interpolation WARNING; executed: `css bytes 506230 warnings 0`). Put the same list in `vite.config.js` under `css.preprocessorOptions.scss` (Vite prints these five categories on every build otherwise); the Phase-2 `tests/unit/vite-config.mjs` resolves the real config and asserts only specific keys, so adding `css` and the `Components()` plugin does not break it, but extend it to assert the silence list and the `bootstrap-vue-next/resolvers` plugin.

### Class renames in templates (UI-SPEC allowlist stands)

The `mr-N -> me-N`, `ml-N/ml-auto -> ms-N/ms-auto`, `pl-N -> ps-N`, `float-* -> float-start/end`, `sr-only -> visually-hidden`, `font-weight-* -> fw-*` table and the DO-NOT-RENAME theme utilities in UI-SPEC are correct. Implement as an allowlist codemod over **exact class tokens** inside `class="..."` / `:class` strings of the Phase-3 SFCs only, with a `--check` mode that fails if a BS4-only class from the table remains. `mr-xs`, `ml-xs`, `mt-*`/`mb-*` named-suffix helpers stay (defined by `_utils.scss:504-518`). Verified in the compiled output: `.mr-xs`, `.d-md-down-none`, `.router-animation-enter-active`, `.input-transparent`, `.widget-auth`, `.abc-checkbox`, `.btn-close`, `.text-bg-*` all present. `router-animation` has only `-enter-active`/`-leave-active` rules (`_utils.scss:572,577`), so the Vue 3 `-enter-from`/`-leave-from` rename does not apply.

### Theme gate (`tests/unit/theme-compile.mjs`, Node, ~2 s)
Compile `src/styles/theme.scss` with the Sass JS API and assert: (1) zero warnings beyond the silenced five; (2) the selector list from UI-SPEC (`.btn-default .alert-default .bg-default .text-default .mr-xs .d-md-down-none .abc-checkbox .router-animation-enter-active`) plus `.btn-close .input-transparent .widget-auth`; (3) the string `theme-color(` does not occur; (4) the two media-query strings above; (5) `.btn-default` has `--bs-btn-bg: #474D84`; (6) `a { ... text-decoration: none }` and `.table` colour is not `var(--bs-emphasis-color)`-black (assert `--bs-table-color: rgba(244, 244, 245, 0.6)`); (7) the compiled `.form-check-input` border colour is not `var(--bs-border-color)` (a11y pin, UI-SPEC's unresolved item); (8) the compiled CSS contains none of `breakpoint-max(`, `breakpoint-min(`, `breakpoint-infix(`.

## Suggested Wave Decomposition (D3-01; input to plan-phase, not a plan)

| Wave | Contents | Depends on | Exit gate |
|------|----------|-----------|-----------|
| 0 | Test scaffolding from "Wave 0 Gaps"; new deps + lockfile checkpoint; copy core files (drift-guard green); `env.js` additions; static assets/fonts copy | - | `yarn test:unit` + build + contract green |
| 1 | `main.js` boot, `router.js` (+ placeholder pages), Pinia `auth`/`profile`/`layout` (+ `buildlog` if Q2), `lib/jwt.js`, `hostnames.js`, Rollbar plugin + `rollbar-redaction` spec | 0 | `session.spec`, `boot-contract`, `rollbar-config`, `rollbar-redaction` |
| 2 | `_bs5-pins/_bs5-compat`, ported SCSS, `theme-compile` gate, `BApp` root, `ui/*` (confirm, notify, modal, AppModal, AppAlert, AppTabs, AppCheckbox), Q3 gate fix, harness + contract specs | 1 (root `App.vue`, Pinia not required by `ui/*`) | `confirm/notify/wrappers/app-modal/breakpoints` specs; zero `[Vue warn]` |
| 3 | `Widget`, `Loader`, `AppFooter`, Login/OAuthReturn/PasswordReset/Error, Layout/Header/Sidebar/NavLink/Notifications/ImpersonationBanner (+ `BuildLogDialog`/`IconButton` if Q2), placeholders -> shell specs, shared oracle subset on Vue 3 and Vue 2 | 1, 2 | `shell/shell-routes/impersonation` specs; `login`, `oauth-return`, `auth-extras`, `deep-link` (filtered) on both apps; operator screenshot + canary walk |

Parallelism: Waves 1 and 2 touch disjoint files except `main.js`/`App.vue`; two plans can run in parallel with a single owner for `main.js`.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Modal/dialog, focus trap, Esc/backdrop, stacking | a custom dialog | `useModal().create()` / `BModal` via `confirm.js`/`AppModal` | Focus trap, scroll lock, transitions, id management are in bootstrap-vue-next; verified against 5 open/close cycles with 0 leftover nodes |
| Toasts | a toast container | `useToast().create()` via `notify()` | Orchestrator already provides stack/position/auto-hide; must `destroy()` after hide |
| Dropdown positioning | popper/own CSS | `BDropdown`'s floating-ui (`placement`) | `right` prop no longer exists (F6) |
| CSRF double-submit prime + one retry | a new fetch wrapper | the copied `utils/cookies.js` (`fetchWithCsrf`, `ensureCsrfToken`) under the drift-guard | Shared in-flight prime avoids the divergent-token race (21-REVIEW CR-01) |
| Sass compilation, `@import` of BS/BVN | custom SCSS pipeline or PostCSS tricks | `sass` + Vite, `bootstrap-vue-next/src/styles/styles.scss` | Keeps cascade order and variables |
| Theme shims | blind regex over all SCSS | the exact-token allowlist + `_bs5-compat.scss` + gates on compiled CSS | `mr-xs` etc. are theme utilities; removed functions pass through silently |
| Error reporting | a `window.onerror` shim | plain `rollbar` 4.2.1 + the 40-line plugin (`@rollbar/vue` does not exist per ROADMAP; Rollbar's docs show the same `errorHandler` + `provide` pattern `[CITED: docs.rollbar.com/docs/vue-js]`) | Scrub/redaction behaviour is Rollbar's, proven by SPIKE-02 |
| JWT *verification* | anything | not needed: the console only *reads* `exp`/claims for UX; the API verifies | The helper must stay decode-only and never log the token |
| Kebab `<b-*>` registration | per-file imports or a PascalCase codemod | `unplugin-vue-components` + `BootstrapVueNextResolver` (SPIKE-01 GO) | 38/40 tags resolve; the 2 removed tags are rewritten by hand |
| Request mocking in tests | a new mock server | `cy.intercept` + the existing `cy.stubThinxApi()` / `cy.visitApp()` | The oracle already depends on them |

**Key insight:** the risky parts of this phase are *behavioural differences hidden behind identical-looking APIs* (slots that replace buttons, props that no longer exist, functions that compile to text). Reuse the libraries, but test the behaviour in a browser and the CSS as text.

## Common Pitfalls

### Pitfall 1: Labels as VNodes in `okTitle`/`cancelTitle`
**What goes wrong:** the confirm dialog shows `{"__v_isVNode": true, ...}` as button text and has no `data-cy` hooks (executed). **Why:** props are `string`; the footer buttons are *replaced*, not decorated, by `ok`/`cancel` slots. **Avoid:** custom slot buttons + selector `focus`. **Warning sign:** `cy.confirmOk()` times out on `[data-cy=confirm-ok]`.

### Pitfall 2: `focus: 'cancel'` with replaced buttons
**What goes wrong:** with custom `cancel` slot the internal `_cancelButton` ref is empty, so the focus trap's initial focus falls back and Enter could hit OK. **Avoid:** selector string (`'.confirm-cancel-btn'`). **Detect:** assert `cy.focused()` text before sending keys (SPIKE-01 lesson).

### Pitfall 3: Second modal API call style
`useModal().hide('some-id')` closes the **top** modal (first arg is `trigger`); declarative modals ignore `show(id)`/`hide(undefined, id)` entirely (SPIKE-01 F1/F2). Encode in `ui/modal.js` and in a lint/grep gate for `useModal().show(` outside `ui/`.

### Pitfall 4: Compile-green theme that is wrong
See F5. Guard with assertions on compiled CSS; never rely on exit code or on "unknown things fail".

### Pitfall 5: Breakpoint semantics
`down(X)` moved a whole breakpoint. Without the `bs4-` shims the shell hides/shows at the wrong widths (575.98 vs 767.98; 767.98 vs 991.98). Screenshot at 767/768/991/992 and 459/460 px (UI-SPEC).

### Pitfall 6: Silent BS4->BS5 default drift
Underlined links, black table text, invisible checkbox borders, tall `lg` inputs, narrow dropdown items (pin table). A theme that "looks fine on the login page" can still be wrong for Phases 5-7.

### Pitfall 7: Two `/session/token` posts are part of the observable contract
Logged-out cold load must post twice (guard, then `App.created`). A "cleaner" boot that dedupes them, or one that gates mount on `isReady()`, changes what `deep-link.spec.js` waits for. Likewise: one profile read per Layout mount, two build-log reads (Header + Notifications) - so the Header must fetch exactly once and Notifications must not be remounted per route.

### Pitfall 8: `@dismissed` / `$listeners` / `beforeDestroy` hit the Phase-1 construct gate
The gate scans `vue/next/src` (enforced in `test_vue_next`). `Widget.vue` owns the `$listeners` hits: replace by reading `this.$attrs.onLoad` / `this.$attrs.onClose` (do **not** declare `load`/`close` in `emits`, or Vue removes them from `$attrs`; note undeclared listeners also fall through as native listeners on the root `<section>`, which is harmless because DOM `load`/`close` are never fired there). `ImpersonationBanner` uses `beforeUnmount`; `Layout` adds/removes its `animationend` listener in `mounted`/`beforeUnmount`. See F7 for `@dismissed`.

### Pitfall 9: Dropdowns `right`
`<b-nav-item-dropdown right>` silently renders left-aligned (attribute only). Use `placement="bottom-end"` and screenshot at 1536 px. Keep `menu-class`, `toggle-class="settings-dropdown-toggle"` and `data-cy="settings-dropdown"` so `[data-cy=settings-dropdown] .settings-dropdown-toggle` (profile.spec.js:116) and `[data-cy=settings-dropdown] [data-cy=header-profile]` still resolve; the menu must not be teleported out of the wrapper.

### Pitfall 10: Slots/events with removed forms
`slot="prepend"` on `b-input-group-text` and `b-input-group-append/-prepend` (SPIKE-01 a2: unresolved component, raw element, dev warning). Phase 3 sites: Login x3, PasswordReset x3, Header x1 (all `slot="prepend"`: make the `b-input-group-text` the first child). `<template slot="button-content">` -> `#button-content` (Header x2).

### Pitfall 11: `this.$hostnames`/mixins
The mixin writes `this.$hostnames` on the instance; replace with the global property (Pattern 7). Do not leave `mixins: [hostnameMixin]` in the three pages that use it (`Login`, `OAuthReturn`, `PasswordReset`, `AppFooter`).

### Pitfall 12: `$rollbar` undefined when the token guard rejects
Vue 2 left `this.$rollbar` undefined; `Login`/`PasswordReset` pass it to `reportCsrfRejection(rollbar, route)` which null-checks. In Vue 3 define `globalProperties.$rollbar = null` when disabled so an options-API read can never emit a "property not defined" warning (the warn gate would fail the run).

### Pitfall 13: Relative `to="login"` link
Login's "Create an Account" uses `to="login"`. Use `to="/login"` (identical destination, zero risk of a router warning under the fail-on-`[Vue warn]` hook).

### Pitfall 14: Base64 vs base64url
Cypress forges `btoa` tokens (plain). A "better" base64url decoder would still decode them, but do not change semantics silently: keep plain `atob` (F9), try/catch at call sites as in Vue 2.

### Pitfall 15: `<style src>` import layering
Vue 2 component SCSS imports the light `app.scss` partial. Keep that; import the full `theme.scss` exactly once (from `App.vue`/`main.js`). Importing `theme.scss` from components would re-emit ~500 kB of CSS per component.

### Pitfall 16: Missing assets
`public/` has only `favicon.ico`. Copy `vue/public/assets/thinx/img/logo_white_200.png` -> `vue/next/public/assets/thinx/img/` (Login `<img src="/assets/thinx/img/logo_white_200.png">`) and `vue/src/assets/thinx/default_avatar_sm.png` -> `vue/next/src/assets/thinx/` (Header; use `new URL('../assets/thinx/default_avatar_sm.png', import.meta.url).href`, never `require`), plus `vue/src/fonts/{flaticon,icomoon,glyphicons,font-awesome}` (`glyphicons` only if Q4 keeps it). `[VERIFIED: ls of both trees]`.

## Code Examples

### Rollbar plugin (OBS-01): pure config module + plugin

Verbatim values from `vue/src/main.js` (read this session): token guard `if (!/^[0-9a-f]{32,}$/i.test(rollbarAccessToken || '')) {`; warn text `'[rollbar] disabled, VUE_APP_ROLLBAR_ACCESS_TOKEN was not injected at build time'`; `captureUncaught: true,` `captureUnhandledRejections: true,`; `scrubFields: [ 'api_key', 'apikey', 'authorization', 'jwt', 'owner_api_key', 'refresh_token', 'session_key', 'token' ],` (appended to Rollbar's own defaults, **no** `overwriteScrubFields`); `scrubTelemetryInputs: true,`; `payload: { environment: ..., client: { javascript: { code_version: process.env.VUE_APP_BUILD_HASH, source_map_enabled: false } } }`; error hook `Vue.rollbar.error(error, { vueInfo: info, component: vm && vm.$options && vm.$options.name });`.

```js
// src/plugins/rollbar-config.js  (NO imports -> loadable by a plain Node test)
export const TOKEN_GUARD = /^[0-9a-f]{32,}$/i;           // never length-pinned (main.js comment: 32 and 96 hex tokens exist)
export const SCRUB_FIELDS = ['api_key', 'apikey', 'authorization', 'jwt', 'owner_api_key', 'refresh_token', 'session_key', 'token'];
export function buildRollbarConfig({ accessToken, environment, codeVersion }) {
  return {
    accessToken,
    captureUncaught: true,
    captureUnhandledRejections: true,
    scrubFields: SCRUB_FIELDS.slice(),                    // appended to Rollbar defaults; do NOT set overwriteScrubFields
    scrubTelemetryInputs: true,
    payload: { environment, client: { javascript: { code_version: codeVersion, source_map_enabled: false } } },
  };
}
```
```js
// src/plugins/rollbar.js
import Rollbar from 'rollbar';
import { TOKEN_GUARD, buildRollbarConfig } from './rollbar-config.js';
export default {
  install(app, { accessToken = '', environment, codeVersion } = {}) {
    if (!TOKEN_GUARD.test(accessToken || '')) {
      console.warn('[rollbar] disabled, VUE_APP_ROLLBAR_ACCESS_TOKEN was not injected at build time');
      app.config.globalProperties.$rollbar = null;          // Pitfall 12
      return;                                               // Vue's default errorHandler stays (as in Vue 2: handler only set when enabled)
    }
    const rollbar = new Rollbar(buildRollbarConfig({ accessToken, environment, codeVersion }));
    app.config.globalProperties.$rollbar = rollbar;         // this.$rollbar (Login, PasswordReset)
    app.provide('rollbar', rollbar);                         // Rollbar docs' pattern; inject('rollbar')
    // Vue swallows render/watcher errors before window.onerror (main.js comment); report them.
    app.config.errorHandler = (error, vm, info) => {
      rollbar.error(error, { vueInfo: info, component: vm && vm.$options && vm.$options.name });
      console.error(error);   // Vue 2 logged unless NODE_ENV === 'production'; the prod image builds with NODE_ENV=development, so effectively always
    };
  },
};
```
`main.js`: `app.use(rollbarPlugin, { accessToken: rollbarAccessToken, environment, codeVersion: buildHash });` - `environment` from `env.js` is always set by `build-env.cjs` (`production` only for the exact string), so Vue 2's `|| process.env.NODE_ENV` fallback is dead code and is dropped. Vue docs: `errorHandler(err, instance, info)` covers renders, event handlers, lifecycle hooks, `setup()`, watchers, directive and transition hooks `[CITED: vuejs.org/api/application.html]`.

### Identical-semantics JWT helper (`src/lib/jwt.js`)
```js
// Same behaviour as vue-jwt-decode@0.1.0 decoder.js: header+payload, plain atob (NOT base64url), throws on bad input; callers wrap in try/catch.
export function decode(jwt) {
  if (typeof jwt !== 'string') return null;
  const parts = jwt.split('.');
  if (parts.length < 2) return null;
  return Object.assign({}, JSON.parse(atob(parts[0])), JSON.parse(atob(parts[1])));
}
```
(vue-jwt-decode's own guard `typeof jwt !== 'string' & !jwt instanceof String` never returns `null` for non-strings; callers `try/catch` either way, so returning `null` early is behaviour-compatible.) Never log the token.

### `notify.js`
```js
import { useToast } from 'bootstrap-vue-next';
let toastApi = null;
const VARIANT = { success: 'success', error: 'danger', info: 'info', warning: 'warning' };
export function installNotify(app) { toastApi = app.runWithContext(() => useToast()); }
export async function notify(message, { type = 'success', duration = 10000 } = {}) {
  let ctl = null;
  try {
    ctl = toastApi.create({ body: message, variant: VARIANT[type] || 'success', modelValue: duration });
    await ctl.show();
  } catch (e) { /* never reject: fire-and-forget callers have no catch */ }
  finally { if (ctl) { try { await ctl.destroy(); } catch (_) {} } }
}
export const copied = (message = 'Copied to clipboard') => notify(message, { type: 'success', duration: 2000 });
```
`modelValue` in ms is the auto-hide delay `[VERIFIED: SPIKE-01 (e), A8 confirmed]`.

### App shell root
```vue
<template><BApp><router-view /></BApp></template>   <!-- BApp auto-resolved by the resolver; no composable calls in App.vue -->
```
Layout: `<router-view v-slot="{ Component }"><transition name="router-animation"><component :is="Component" /></transition></router-view>` (UI-SPEC); no `mode`.

### vite.config.js additions
```js
import Components from 'unplugin-vue-components/vite';
import { BootstrapVueNextResolver } from 'bootstrap-vue-next/resolvers';
// plugins: [vue(), Components({ resolvers: [BootstrapVueNextResolver()], dts: false, dirs: [] }), ignoreAmchartsExportDeps]
// css: { preprocessorOptions: { scss: { silenceDeprecations: ['import','global-builtin','color-functions','if-function','slash-div'] } } }
```
`[VERIFIED: bootstrap-vue-next package.json exports "./resolvers"; dist/src/resolvers/index.mjs exports BootstrapVueNextResolver({ aliases, directives, components })]`; `dts: false`/`dirs: []` are `[ASSUMED]` unplugin options from training (verify against its README when wiring).

## State of the Art

| Old Approach (Vue 2.6 console) | Current Approach (Phase 3) | Impact |
|--------------------------------|-----------------------------|--------|
| `$bvModal.msgBoxConfirm(vm, ...)` + `vm.$createElement` labels | module-level `confirm()` over `useModal().create()` with slot buttons | no `vm`, works in guards; hook mechanism differs |
| `vue-toasted` global `Vue.use(Toasted, {duration: 10000})` | `notify()` over `useToast()` | top-end toasts; must `destroy()` |
| `vue-rollbar` plugin (`Vue.rollbar`) | hand-written plugin over `rollbar@4.2.1` | same scrub contract (SPIKE-02) |
| `vue-jwt-decode` plugin package | 8-line helper | one fewer SUS package |
| Vuex `store.$api` | Pinia plugin property `store.$api = markRaw(api)` | stays `this.$api` in actions |
| `router.onReady(cb)` / `*` | `await router.isReady()` / `/:pathMatch(.*)*` | duplicate pushes no longer throw |
| `bootstrap-vue` SCSS (`bootstrap-vue/src/index`) | `bootstrap-vue-next/src/styles/styles.scss` | same cascade slot |
| webpack `require()` for assets | `new URL(..., import.meta.url)` | enforced by `check-source-contract` |

**Deprecated/outdated in this phase's inputs:** `bootstrap-vue` 2.21.2, `vue-toasted`, `vue-moment` (moment -> dayjs in Phase 5), `@dansmaculotte/vue-crisp-chat` (registered with `disabled: true` in Vue 2 `main.js`; DEFER-06 owns re-enabling, so Vue 3 omits it), `Vue.config.productionTip`.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `BNavItemDropdown` forwards `placement` to its inner `BDropdown` (so `placement="bottom-end"` replaces `right`) | Findings F6 / Pitfall 9 | Header menus misaligned; fix in the Wave-3 screenshot check |
| A2 | `AppAlert` can be built from `BAlert` `modelValue` + `@close` exactly as sketched (re-show on `show` false->true) | Pattern 5 | wrapper needs a different event; caught by the contract test written first |
| A3 | Pinia `mapState(store, ['getProfile'])` placed in `methods:` returns the getter value when called | Pattern 2 table | Header/Sidebar read `undefined` profile; caught by the Header contract test |
| A4 | A manual `window.location.hash = '#/login'` is picked up by vue-router 4 hash history | Pattern 3 | `auth-extras` AUTH-03 and `composeOptions` expiry path fail to render login; first oracle run shows it |
| A5 | `@cypress/grep` 7.0.0 works with the Vue-3 wrapper config for external test selection (name is from training; seam says OK) | Standard Stack / Q1 | fall back to whole-file specs + deferring 6 `deep-link` tests |
| A6 | `unplugin-vue-components` options `dts: false`, `dirs: []` | Code Examples | auto-generated `components.d.ts` / local components auto-registered; trivial to adjust |
| A7 | The Cypress 16.3.0 binary is present in the CI image / cache when `test_vue_next` runs a Cypress step (it installs with `--ignore-scripts`, which skips the binary download) | Environment | oracle step must run `npx cypress install` or live in the `test_vue` job |
| A8 | Dropping `glyphicons-halflings` changes nothing visible (no template references `glyphicon`) | Q4 | a latent icon disappears; operator ack requested |
| A9 | Pinning the BS4 values listed in the drift table is what the operator wants (vs treating them as P2 deltas) | Theme | restyling later; the plan records each decision per variable |
| A10 | The Phase 7 `securitypolicyviolation` smoke will find no CSP issue from BVN/floating-ui inline styles (style-src already has `'unsafe-inline'`; scripts have none) | Security | caught in Phase 7 |

## Open Questions

1. **Q1 - How does SC1's "`deep-link` passes on Vue 3 unmodified" get satisfied in Phase 3?** *(operator/planner decision; F3)*
   - Known: 6 of 8 tests need pages from Phases 5-6 and their exact request counts (`@getStats`, `@getAuditLog`, `@getDevices`, ...). Tests 4 and 8 (logged-out) are guard-level and pass with route placeholders. `login` test 1 and `auth-extras` AUTH-03 pass with a placeholder whose `.page-title` is "Dashboard" and which makes no API call.
   - Options: **A (recommended)** run the shared oracle on Vue 3 with an *external* title filter (`@cypress/grep`, `CYPRESS_grep="logged-out hard load"`) via a Vue-3 wrapper `cypress.config.js`/support file in `vue/next/`, leaving the frozen specs untouched, and record the other 6 as "closes in Phase 5/6" in the traceability table. **B** whole-file only (login, oauth-return, auth-extras) and defer `deep-link` entirely. **C** amend SC1 in ROADMAP.
   - Recommendation: A, with the SC1 wording clarified by the operator.
2. **Q2 - Scope of the Header's Notifications dropdown** *(F4)*
   - Known: Header `mounted` dispatches `buildlog/fetchBuildLog`; Notifications reads `buildlog/getItems`, embeds `<BuildLogDialog ref="buildLogDialog" />` and `utils/buildLog.js` (already in the drift set). `BuildLogDialog` (144 lines) imports `IconButton` and uses one `b-modal`.
   - Recommendation: pull forward `stores/buildlog.js` (+ `logPaging.js` byte copy), `BuildLogDialog` and `IconButton`. It makes the Header row-click work, exercises `AppModal`/`showModal` for real, and keeps request counts at parity (two build-log reads). Phase 4 then converts the other 10 stores (STATE-01) and Phase 5 verifies DEV-03's Devices/Device-Detail openings. If the operator refuses, ship Notifications without the dialog and record the parity gap.
3. **Q3 - The `dismissed-event` construct pattern vs `<app-alert @dismissed>`** *(F7)*
   - Known: `vue/scripts/check-vue2-constructs.cjs` is in the frozen tree (edits need a `Vue2-Freeze: parity-fix <reason>` trailer). It already runs against `vue/next/src` in `test_vue_next`. Nothing in Phase 3 uses `@dismissed` (Login passes no handler), so Phase 3 is not blocked; Phases 5-7 are.
   - Recommendation: in Phase 3 (Wave 2) narrow the pattern to the Vue-2 tags (`<b-alert|<b-modal ... @dismissed`) with updated seed fixtures, one commit, trailer `Vue2-Freeze: parity-fix gate must allow the AppAlert wrapper event used by vue/next`; alternative: name the wrapper event `close`, which departs from UI-SPEC C3.
4. **Q4 - Drop `glyphicons-halflings`?** No `.vue`/`.js` file in `vue/src` references `glyphicon`; the package is `SUS no-repository`. UI-SPEC lists it as "unchanged". Recommendation: drop it (and the three `$glyphicons-*` variables) with a one-line operator acknowledgement; otherwise add a `checkpoint:human-verify` before installing.
5. **Q5 - P2 classification of the BS drift table** (A9). Recommendation: pin all rows not marked "Genuinely permitted"; the executor records each in SUMMARY.
6. **Q6 - Where does the Vue 3 Cypress oracle run in CI?** (A7) `test_vue_next` installs with `--ignore-scripts` (no Cypress binary). Recommendation: add the Vue 3 oracle as a step in the `test_vue` job after `yarn install` there (Cypress + `start-server-and-test` already present in `vue/`), launching `vue/next`'s Vite dev server via `scripts/run-oracle.sh`; also provide the local equivalent through `bash vue/scripts/ci-image-run.sh`.
7. **Q7 - Canary walk (AUTH-04)** needs the operator: OAuth round trip and a password-reset email through `thx_console=next` on the real URL (D3-08). It cannot be automated.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | build, gates | yes | v25.1.0 local; CI image Node 24 (SPIKE-04); `engines >=22.13` | - |
| yarn classic | install | yes | 1.22.22 | - |
| Docker | `ci-image-run.sh`, dual-dist image | yes | 29.9.3 | - |
| Google Chrome | headless verification used in this research | yes (`/Applications/Google Chrome.app`) | - | Electron via Cypress in CI |
| Cypress 16.3.0 binary | oracle + contract specs | **local: only 9.7.0 cached** (`~/Library/Caches/Cypress`) | CI image / docker volume | run through `bash vue/scripts/ci-image-run.sh` (installs 16.3.0 into the volume) |
| sass | theme | not in `vue/next/package.json` yet; `vue/node_modules` has 1.107.0 | add `1.108.2` | - |
| unplugin-vue-components | kebab tags | not installed in `vue/next` | add `32.1.0` | PascalCase codemod (rejected by SPIKE-01) |
| `@amcharts/*`, `chart.js`, `codemirror`, `dayjs` | later phases | not needed here | - | - |

**Missing with no fallback:** none. **Missing with fallback:** local Cypress 16 (use the docker helper).

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Node `assert` scripts (`.cjs`/`.mjs`, the Phase-2 pattern; no new framework) + Cypress 16.3.0 (e2e only; no component testing: `vue/cypress.config.js` removed the `component` block) |
| Config files | `vue/next/package.json` (`test:unit` chain), `vue/cypress.config.js` (shared oracle, CJS), **new** `vue/next/cypress.config.js` (ESM; `export default defineConfig`, required because `vue/next/package.json` has `"type": "module"` per SPIKE-01), **new** `vue/next/contract/index.html` + `contract/main.js` (dev-server-only harness; not a Vite build input, so `dist/` stays clean) |
| Quick run | `cd vue/next && yarn test:unit` (existing gates + drift-guard, theme-compile, rollbar-config, hostnames, jwt, boot-contract; all < 30 s) |
| Full suite | quick + `NODE_ENV=production yarn build && yarn test:contract` + `bash scripts/run-oracle.sh` (starts `vite` on 127.0.0.1:3000 with `VUE_APP_API_HOSTNAME=`, runs the contract specs and the shared specs with `--config baseUrl=http://127.0.0.1:3000`) + the Vue 2 suite `cd vue && yarn test:ci` |
| Warn gate | `vue/cypress/support/vue-warn.js` already wraps `console.error` and `console.warn` (Vue 3 warns via `console.warn`); the Vue-3 wrapper support file must `import` it so **every** Vue 3 spec fails on `[Vue warn]` |

### Phase Requirements -> Test Map
| Req ID / SC | Behavior | Test Type | Automated Command | File Exists? |
|-------------|----------|-----------|-------------------|-------------|
| AUTH-01 / SC2 | copies byte-identical, completeness, no env tripwire, seeded red | node | `node tests/contract/drift-guard.cjs && node tests/contract/drift-guard.cjs --selftest` | no, Wave 0 |
| AUTH-01 | copied files pass `check-source-contract` + `check-vue2-constructs --enforce` | node | `yarn test:src` and `node ../scripts/check-vue2-constructs.cjs` (already in `test_vue_next`) | yes (proven in scratch: 0 violations) |
| AUTH-02 | exactly one `PUBLIC_PATHS =` in `src/`; catch-all present; `createWebHashHistory` | node (source scan) | `node tests/unit/boot-contract.mjs` | no, Wave 0 |
| AUTH-02/04 / SC1 | login (2 stubbed tests), oauth-return, auth-extras (4) green on Vue 3 and Vue 2 | cypress oracle | `bash scripts/run-oracle.sh login oauth-return auth-extras` and `cd vue && yarn test:ci` | oracle yes; runner no, Wave 0 |
| AUTH-02/04 / SC1 | `deep-link` logged-out tests 4 and 8 on Vue 3 (+ remaining 6 on Vue 2 only until Phases 5-6) | cypress oracle + `@cypress/grep` (Q1-A) | `CYPRESS_grep="logged-out hard load" bash scripts/run-oracle.sh deep-link` | no, Wave 0 |
| AUTH-04 / SC1 | unknown route -> Error page (`.errorCode` 404, text) with the catch-all | cypress (Vue 3) | `cypress/integration/shell-routes.spec.js` | no, Wave 0 |
| AUTH-04 / SC1 | OAuth + reset on the real URL via `thx_console=next` | **manual, operator** (justification: live OAuth provider + real mail; D3-08) | checklist in the VERIFICATION plan | n/a |
| AUTH-03 / SC2 | memory-only tokens (no token key in `localStorage`/`sessionStorage`/`document.cookie` after login), cookie re-hydrate on reload, XSRF prime + one retry on `csrf_token_invalid`, `clearSession` chokepoint (logout / expiry / identity switch each reset the profile where Vue 2 does), admin guard fails closed (profile 500 or `{}` -> `/app/dashboard`) | cypress (Vue 3, stubs) | `cypress/integration/session.spec.js` | no, Wave 0 |
| AUTH-05 / SC3 | shell renders (Header name/badge, Sidebar sections, ADMIN only for `profile.admin === true`, Footer hash/year rules), `variant="default"` computes `rgb(71, 77, 132)` | cypress (Vue 3) | `cypress/integration/shell.spec.js` | no, Wave 0 |
| AUTH-05 / SC3 | impersonation countdown ticks `MM:SS`, auto-exits once at `00:00`, **no live interval after unmount** | cypress (Vue 3) with `cy.clock()` and a `setInterval`/`clearInterval` tracker installed in `onBeforeLoad`; mount via the contract harness, unmount via `v-if`/`app.unmount()`; assert the tracked-live set is empty and the callback count is constant afterwards, plus no `[Vue warn]` | `cypress/integration/impersonation.spec.js` | no, Wave 0 |
| UI-01 / SC4 | the outcome table: OK -> true; Cancel, Esc, backdrop, X -> false; Enter on focused Keep editing -> false; `create()` throws (BApp unmounted) -> false (never rejects); second call while open -> false; 5 open/close cycles leave 0 `.modal` and no duplicate `#confirm-dialog`; `[data-cy=confirm-ok]/[data-cy=confirm-cancel]` inside buttons, `cy.confirmOk()/confirmCancel()` work; focus is on "Keep editing" (`cy.focused().should('contain.text','Keep editing')` before `{esc}`); works from an Options-API `beforeRouteLeave` (cancel stays, OK navigates) | cypress (Vue 3, harness) | `cypress/integration/confirm.spec.js` (executed shape in this research: `cdp.mjs` scenarios) | no, Wave 0 |
| UI-01 | `AppModal` defaults `lazy`+`unmount-lazy`; `showModal(id)/hideModal(id)` open/close a declarative modal (the `useModal().show(id)` no-op trap); `@ok` `preventDefault()` keeps it open | cypress (Vue 3, harness) | `cypress/integration/app-modal.spec.js` | no, Wave 0 |
| UI-02 / SC4 | default toast hides ~10 s, `copied()` ~2 s (use `cy.clock`/`cy.tick`), `.toast.show` visible then 0 `.toast` nodes after hide, never rejects | cypress | `cypress/integration/notify.spec.js` | no, Wave 0 |
| UI-03 / SC4 | `AppAlert`: `dismissed` emitted once on close, `show` false->true re-shows, no close control when not dismissible, `data-cy` passthrough; `AppTabs`: `v-model:index` number vs `v-model:id` string, stable ids with a conditional tab, `title-link-attrs` `data-cy`; `AppCheckbox(Group)`: `change` emits `true`/`false`/array, never an `Event`, `disabled` blocks | cypress (harness) | `cypress/integration/wrappers.spec.js` | no, Wave 0 |
| UI-04 / SC3 | compiled-CSS assertions (list in Theme gate), zero non-silenced Sass warnings | node | `node tests/unit/theme-compile.mjs` | no, Wave 0 |
| UI-04 | boundary parity at 459/460, 767/768, 991/992 px (`.d-sm-down-none`, `.d-md-down-none`, social buttons stack, `.content` padding) and shell screenshots vs Vue 2 | cypress `cy.viewport` + computed `display`; screenshots reviewed by the operator | `cypress/integration/breakpoints.spec.js`; screenshot review is **manual** (justification: visual diff is judged, not asserted; Phase 7 owns the full sweep) | no, Wave 0 |
| OBS-01 / SC5 | config module: guard regex, exactly the 8 `scrubFields`, `scrubTelemetryInputs`, capture flags, `source_map_enabled:false`, `environment`/`code_version` mapping, disabled path sets `$rollbar = null` and no handler | node | `node tests/unit/rollbar-config.mjs` | no, Wave 0 |
| OBS-01 / SC5 | the **redaction oracle**: harness page with the real plugin and a runtime-built 32-hex dummy token; `cy.intercept('POST','https://api.rollbar.com/api/1/item/', stub)`; 15 sentinels (top-level `token jwt api_key apikey authorization owner_api_key refresh_token session_key`, nested `nested.token`, `nested.deep.jwt`, `nested.deep.api_key`, `Token`, typed-input value, `?token=` of page URL and of a `fetch` URL) absent from the serialized body; 3 near-misses (`access_token_x`, `token_x`, `x_token`) **present**; negative control (`scrubFields: []`, `scrubTelemetryInputs: false`) leaks all 15; plus a component that throws on `mounted` reaches the stub with `vueInfo` | cypress (harness) | `cypress/integration/rollbar-redaction.spec.js` | no, Wave 0 (SPIKE-02's scratch test was not committed, so it must be rebuilt) |
| TOOL-06 / AUTH-02 | catch-all, no webpack-isms in new code | node | `yarn test:src` | yes |
| Phase 2 gates | pins (new deps exact), dist contract, CSP, dockerfile shape stay green | node | `yarn test:unit && NODE_ENV=production yarn build && yarn test:contract` | yes (update `pins.cjs`/`vite-config.mjs` for new deps/plugins) |

### Sampling Rate
- **Per task commit:** `cd vue/next && yarn test:unit` (all node gates, < 30 s).
- **Per wave merge:** quick + production build + `yarn test:contract` + the wave's Cypress contract specs (Wave 1: session, boot; Wave 2: confirm, notify, wrappers, app-modal, rollbar-redaction, theme/breakpoints; Wave 3: shell, impersonation, shell-routes, shared oracle subset).
- **Phase gate:** full suite above green on `ci-image-run.sh` (Vue 3 oracle subset + Vue 2 `yarn test:ci` unchanged) before `/gsd-verify-work`; then the operator's canary walk (Q7).

### Wave 0 Gaps
- [ ] `tests/contract/drift-guard.cjs` (+ `--selftest`) - AUTH-01
- [ ] `tests/unit/{theme-compile.mjs, rollbar-config.mjs, hostnames.mjs, jwt.mjs, boot-contract.mjs}`
- [ ] `vue/next/cypress.config.js` (ESM) + support file that imports `../../cypress/support/e2e.js` (and registers `@cypress/grep` if Q1-A) + `scripts/run-oracle.sh` (`VUE_APP_API_HOSTNAME=`, vite on 127.0.0.1:3000, `--config baseUrl=http://127.0.0.1:3000` because `vue/cypress.config.js` says `localhost`)
- [ ] `contract/index.html` + `contract/main.js` harness (real `ui/*`, real plugin, `BApp`, a stub Options-API route with `beforeRouteLeave`)
- [ ] the 9 Cypress specs named above
- [ ] extend `tests/unit/pins.cjs` (new exact deps) and `tests/unit/vite-config.mjs` (resolver plugin, scss silence list)
- [ ] CircleCI: Vue 3 oracle step (Q6); `test_vue_next` already runs `check-vue2-constructs.cjs`
- [ ] Gate fix for Q3 (frozen-tree script, with trailer)

## Security Domain

`security_enforcement` is absent from `.planning/config.json` (treated as enabled).

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes (Login, OAuth return, password reset UIs) | server-side auth only; client ports verbatim; `autocomplete` tokens and `required` preserved; no new credential storage |
| V3 Session Management | yes | memory-only tokens; re-mint from the httpOnly cookie (`POST /session/token`); expiry timer + `composeOptions` pre-flight; explicit logout hits `GET /logout`; single `clearSession` chokepoint |
| V4 Access Control | yes | route guard + admin guard are UX gates that **fail closed**; API enforces admin on every `/api/v2/admin` route (Routes.js comment) |
| V5 Input Validation | yes (light) | Vue text interpolation escapes; no `v-html` in any Phase-3 template; password-reset client checks (min 4, equal) preserved; server authoritative |
| V6 Cryptography | no | no hand-rolled crypto; JWT helper decodes claims for UX only, never verifies, never logs |
| V7 Error handling / logging | yes | Rollbar `scrubFields` (8) + `scrubTelemetryInputs`; `scheduleExpiry` warn logs the error object not the token; never log tokens (AGENTS.md) |
| V13/V14 API & config | yes | CSRF double-submit (copied `utils/cookies.js`); CSP unchanged, runtime-only build, one external module script, no inline script (dist-contract), `script-src-attr 'none'` |

### Known Threat Patterns for this stack
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Token theft via XSS/script injection | Information disclosure | memory-only tokens; CSP `script-src` without `unsafe-inline`/`unsafe-eval` (scratch bundle: 0 `eval(`/`new Function(`); no `v-html` |
| CSRF on mutating calls | Tampering | shared XSRF prime + one retry (copied core); stale-cookie re-prime on `/oauth-return` (oauth-return.spec.js is the regression) |
| Open redirect / OAuth return | Spoofing | `?return=` is `encodeURIComponent(window.location.origin)` (same origin only); API allowlists the origin (Login.vue comment) |
| Sensitive data in error telemetry | Information disclosure | SPIKE-02 redaction test rebuilt as `rollbar-redaction.spec.js`; 15 sentinels + negative control |
| Reverse tabnabbing | Spoofing | add `rel="noopener noreferrer"` to the two footer `target="_blank"` links and the Error page link (UI-SPEC: invisible hygiene) |
| Supply chain (new deps) | Tampering | exact pins (`pins.cjs`), `--ignore-scripts`, seam legitimacy check, SUS packages not installed |
| Stale privileged state after identity switch | Elevation of privilege | profile reset to `{}` on logout, Login, OAuthReturn, AdminUsers impersonate and Banner `exit`; guard fails closed; `session.spec.js` |
| Clickjacking | Spoofing | nginx `frame-ancestors 'self'` (unchanged) |
| Third-party CSS import | Tampering | the one Google Fonts `@import` is existing and in CSP `style-src`; no new origin |

## Sources

### Primary (HIGH confidence)
- Installed sources read this session: `vue/next/node_modules/bootstrap-vue-next@1.2.4/dist` (`BModal-DtQlIFNn.js`, `BApp-DZ9AITOm.js`, `BAlert-DdfFcjWF.js`, `BFormCheckbox-BYNGQgr2.js`, `useShowHide-Dpld86ys.js`, `src/composables/useModal/index.mjs`, `src/composables/orchestratorShared/index.mjs`, `src/resolvers/index.mjs`, `types/ComponentProps.d.ts`, `ComponentOrchestratorTypes.d.ts`, `ComponentEmits.d.ts`, `ComponentSlots.d.ts`), `bootstrap@5.3.8/scss`, `pinia@4.1.0/dist/pinia.js`
- Frozen Vue 2 tree: `core/api.js`, `config.js`, `utils/{cookies,avatar,confirmDialog,confirmLeave}.js`, `store/{index,auth,auth-storage,layout,profile}.js`, `Routes.js`, `App.vue`, `main.js`, `mixins/hostnames.js`, `components/{Layout,Header,Sidebar,NavLink,AppFooter,ImpersonationBanner,Notifications,Widget,Loader}`, `pages/{Login,OAuthReturn,PasswordReset,Error}`, `styles/*.scss`, `Dockerfile`, `vue/cypress/{integration,support}`, `vue/scripts/check-vue2-{constructs,freeze}.cjs`
- `.planning/phases/01-.../01-SPIKES.md` (SPIKE-01..05)
- Executed in this session (scratch, outside the repo): sass 1.107.0 compile ladder and variable diff; Vite 8.3.7 production build + `dist-contract.cjs`; CDP-driven Chrome run of `confirm()` variants A/B
- vuejs.org/api/application.html (`runWithContext`, `errorHandler`); router.vuejs.org/guide/migration/ (`isReady`, catch-all); pinia.vuejs.org plugins + outside-component-usage; docs.rollbar.com/docs/vue-js (Vue 3 pattern)

### Secondary (MEDIUM confidence)
- gsd `package-legitimacy` seam verdicts and `npm view` dates (2026-12-09)

### Tertiary (LOW confidence, marked `[ASSUMED]` above)
- `@cypress/grep` fit, unplugin option names, BNavItemDropdown `placement` forwarding, Pinia `mapState` in `methods:`

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - pins from Phase 2/SPIKEs; new versions checked on the registry
- Architecture (confirm/notify/boot/drift-guard/Rollbar): HIGH - executed or read from installed source; wrappers for alert/tabs/checkbox MEDIUM until their contract tests exist
- Theme: MEDIUM-HIGH - compile + CSS assertions executed; screenshot parity not yet measured
- Pitfalls: HIGH for items marked executed/verified; MEDIUM for A1-A4

**Research date:** 2026-12-09
**Valid until:** 2026-12-14 for version pins (the 14-day cutoff moves daily; re-check `npm view <pkg> time` on the plan date); the design findings stay valid as long as `bootstrap-vue-next` remains pinned at 1.2.4.

