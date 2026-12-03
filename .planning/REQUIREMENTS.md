# Requirements: THiNX Console v2.0 — Vue 3.5 Migration

**Defined:** 2026-11-25
**Core Value:** Device owners can fully manage their IoT fleet through the Vue console without ever needing the legacy AngularJS UI.

**Milestone intent:** Rewrite-at-parity of the Vue 2.6 console onto Vue 3.5 + Vite, built beside the frozen Vue 2 app (Approach C, strangler), cut over via a cookie-gated nginx `map` over a dual-dist image. No new product features. Grounded in `.planning/research/SUMMARY.md` and the approved design doc `docs/superpowers/specs/2026-11-20-vue3-migration-design.md`.

**Parity rule:** "at parity" = the Vue 3 behavior is verified equal to the Vue 2 app by the shared test oracle (Cypress + ported unit specs) or a documented manual walk. For PROF-04 (non-admin negative case) and DASH-04 (zip download, blocked on `OPS-builder-broken`), parity means "no worse than Vue 2".

## v1 Requirements

### Foundations & cleanup (CLEAN)

- [x] **CLEAN-01**: Dead Visits/demo components and their only-consumers are deleted from the Vue 2 tree after a re-grep confirms zero static/dynamic imports (amCharts4 `Map`, `v-calendar` `Calendar`, apexcharts `Sparklines`, `AreaChart`, `animated-number-vue`, unused `layoutMixin`); the Vue 2 app still builds and its tests pass.
- [x] **CLEAN-02**: Vue 2 template filters (`fromNow` etc., 4 pages) are removed/replaced on the Vue 2 app so no `{{ x | filter }}` syntax remains to silently mis-compile under Vue 3.
- [x] **CLEAN-03**: A Vue 2 baseline git tag is created before migration work begins, and `vue/` (Vue 2 tree) changes are review-gated to security-only for the migration window.

### Spikes / de-risking (SPIKE)

- [x] **SPIKE-01**: bootstrap-vue-next 1.2.4 completeness is verified against the app's needs: `useModal` usable outside `setup()` / from a router guard, id-based show/hide, kebab `<b-*>` tag resolution (or a PascalCase codemod decision), `BFormTags`/`BFormFile`/`BTabs`/dropdown slots/`BCollapse`/tooltip directive present, and the `<BApp>` composable caveat documented.
- [x] **SPIKE-02**: Rollbar 2.x→4.x scrubbing parity is proven by a browser payload test that raises an error carrying `token`/`jwt`/`api_key` fields and asserts redaction on the new SDK (and the bundle resolves the browser entry).
- [x] **SPIKE-03**: `pinia@4.1.0` + its `@vue/devtools-api` peer install cleanly in the real yarn-classic Docker build (fallback `pinia@3.0.4` recorded if not).
- [x] **SPIKE-04**: Build/env unknowns are resolved: Vite `loadEnv` picks up Docker `ENV VUE_APP_*`, `NODE_ENV=development` behavior under `vite build`, base-image Node version, and the `plugin-legacy` inline-script claim (confirming ESM-only is viable).
- [x] **SPIKE-05**: Operator sign-off is obtained that the dead Visits components may be deleted under the Vue 2 freeze, and the `d37gvrvc0wt4s1.cloudfront.net` / `cdnjs` CSP host identities are confirmed.

### Toolchain & delivery skeleton (TOOL)

- [ ] **TOOL-01**: A `vue/next/` Vue 3 app scaffold exists with its own `package.json` and tracked `yarn.lock`, pinning the researched stack at exact versions.
- [ ] **TOOL-02**: `vite.config.js` sets `envPrefix` including `VUE_APP_`, hash-router-compatible output, `server.proxy`, `assetsInlineLimit: 0`, and no `@vitejs/plugin-legacy`.
- [ ] **TOOL-03**: A `build-env.cjs` (unit-tested) reproduces the `vue.config.js` derived logic: build-hash precedence (`VUE_APP_BUILD_HASH`→`CIRCLE_SHA1`→git short, 7 chars, `dev` fallback), `ENVIRONMENT`→`VUE_APP_ENVIRONMENT` (only `production` maps to production), and build year.
- [ ] **TOOL-04**: A single `src/env.js` is the only reader of `import.meta.env`; all `process.env.*` reads are migrated and no `process.env` survives in the built dist (asserted by a dist contract test, which also asserts `import.meta.env.PROD` is true).
- [ ] **TOOL-05**: The multi-stage Dockerfile produces a dual-dist image (Vue 2 at `/usr/share/nginx/html`, Vue 3 at `/html-next`) with `NODE_ENV=production` set on the build command only (not globally), named stages, and `.dockerignore` using `**/node_modules`.
- [ ] **TOOL-06**: Webpack-isms are removed in the Vue 3 app: `require.context`→`import.meta.glob`, `require()` assets→`new URL(..., import.meta.url)`, explicit `.vue` extensions, root `index.html`, `/:pathMatch(.*)*` catch-all.
- [ ] **TOOL-07**: Vue 3 ships dark behind an nginx cookie `map` (default = Vue 2); a canary cookie serves the Vue 3 dist on the real URL, and the image carries both dists with no rebuild needed to flip.

### Shell, routing & auth (AUTH)

- [ ] **AUTH-01**: Framework-agnostic core (`core/api.js`, `utils/*`, `config.js`) is copied into the Vue 3 app, with a CI drift-guard that fails if it diverges from the frozen Vue 2 copies.
- [ ] **AUTH-02**: The router uses `createWebHashHistory()` with guards ported verbatim, a single exported `PUBLIC_PATHS`, the catch-all, and `isReady()`-gated boot (deep links like `/#/oauth-return`, `/#/password-reset` work).
- [ ] **AUTH-03**: Session/auth/CSRF behavior is at parity: memory-only tokens, cookie hydrate, XSRF prime+retry, the `clearSession` chokepoint, and profile reset on identity switch (admin guard fails closed).
- [ ] **AUTH-04**: Login, OAuth-return, Password-reset, and Error pages work at parity (verified by the `login`/`oauth-return`/`deep-link`/`auth-extras` Cypress specs plus a canary run on the real URL for OAuth + reset).
- [ ] **AUTH-05**: The app shell (Layout, Header, Sidebar, Footer, ImpersonationBanner) renders at parity, including the impersonation countdown (which depends on a lifecycle hook that changed name in Vue 3).

### State management (STATE)

- [ ] **STATE-01**: All 17 Vuex modules are converted to Pinia options-style stores in one mechanical pass (no store rewrites), with `$api` injected via a Pinia plugin and cross-store calls made lazily inside actions.
- [ ] **STATE-02**: Store action semantics are preserved and proven by ported logic specs (e.g. network error throws; a refused mutation keeps the existing list; the "profile is `{}` until fetched" admin-guard sentinel is preserved).

### UI primitive layer & theme (UI)

- [ ] **UI-01**: A `useConfirm()` service + `AppModal` (defaulting `lazy unmount-lazy`) replaces the `$bvModal`/`msgBoxConfirm` layer across all 41 call sites; it resolves true only on explicit OK, treats Esc/backdrop/throw as cancel, keeps the "Keep editing" focus contract, and works from `beforeRouteLeave` (outside `setup()`).
- [ ] **UI-02**: A `notify()` helper over bootstrap-vue-next `useToast()` covers all `$toasted` call sites at parity (10s default, 2s copy confirmations).
- [ ] **UI-03**: Alert/tabs/checkbox contract wrappers absorb the Vue3/BS5 event+prop drift (`@dismissed` removal, `b-tabs` id-vs-index `v-model`, checkbox `@change` native Event) so pages keep parity behavior.
- [ ] **UI-04**: The Bootstrap 5.3 SCSS theme is ported variable-by-variable (allowlist codemod, not blind regex), with `$theme-colors` including `default` so `variant="default"` renders; `awesome-bootstrap-checkbox` is audited against BS5 `.form-check`.

### Device management (DEV)

- [ ] **DEV-01**: The Devices list is at parity: category filter, sort, search, grid/list toggle, per-row + bulk Revoke/Transfer/Push-Config/Build, with destructive bulk actions guarded by `useConfirm()` and selection-prune preserved.
- [ ] **DEV-02**: The Device Detail page (`/app/device/:udid`) is at parity: metadata, repository, build history, enviros, transformer assignment, logs, actions, confirm-on-leave, and relative times via dayjs.
- [ ] **DEV-03**: The Build-Log dialog is at parity.

### Management CRUD pages (MGMT)

- [ ] **MGMT-01**: API Keys page is at parity (list, create with one-time key display modal, revoke).
- [ ] **MGMT-02**: Repositories page is at parity (auto-alias, duplicate detection, device count, CRUD).
- [ ] **MGMT-03**: RSA Keys page is at parity (server-side generate, one-time private-key modal, revoke).
- [ ] **MGMT-04**: Environment Globals page is at parity (CRUD).
- [ ] **MGMT-05**: Mesh Channels page is at parity (CRUD).

### Transformers (XFORM)

- [ ] **XFORM-01**: The Transformers page and `/app/transformer/:utid` route are at parity (dedicated endpoints, base64 round-trip, unsaved-changes guard).
- [ ] **XFORM-02**: A hand-rolled CodeMirror 6 `CodeEditor.vue` provides JS editing at parity: `v-model` via update listener, dirty only on user transactions (not programmatic load), `indentWithTab`, 2-space indent, a small theme.

### History (HIST)

- [ ] **HIST-01**: History is at parity: Build Log / Audit Log tab split with URL state (`/app/history/builds`, `/audit`), inline log expand, date-range + flag filters with deep-link hydration (tab bound by id, not index).

### Dashboard (DASH)

- [ ] **DASH-01**: The dashboard is at parity: 6 metric cards from `/stats` with today/week/month breakdowns, Recent Builds and Recent Audit Events widgets.
- [ ] **DASH-02**: The Checkins Timeline chart is ported to chart.js 4 + vue-chartjs 5 with explicit registration and the 7/31/365-day range selector, rendering at parity (DASH-04 zip-download remains blocked on `OPS-builder-broken`; parity = no worse than Vue 2).

### Profile & admin (PROF)

- [ ] **PROF-01**: Profile/account page is at parity (Profile/Avatar/Notifications/Admin tabs, account-delete flow with teardown, header dropdown access).
- [ ] **PROF-02**: Admin Users page (`/app/admin/users`) is at parity (paginated plain-`<table>` user list, session revocation, impersonation with sticky banner + MM:SS countdown + Exit, conditional sidebar nav). PROF-04 non-admin negative case = no worse than Vue 2.

### Observability (OBS)

- [ ] **OBS-01**: A hand-written Vue 3 Rollbar plugin (plain `rollbar` 4.x) sets `app.config.errorHandler`, provides `$rollbar`, and carries over verbatim the token guard (`/^[0-9a-f]{32,}$/i`, never length-pinned), the 8-entry `scrubFields`, `scrubTelemetryInputs`, capture flags, `payload.environment`/`code_version`, and `source_map_enabled:false` — proven by SPIKE-02's redaction test.

### Security surfaces & CSP (SEC)

- [ ] **SEC-01**: CSP is unchanged at cutover: the Vue 3 dist runs runtime-only (no `unsafe-eval`), needs no new origins (everything bundled), and a `securitypolicyviolation` browser smoke passes under the exact prod CSP across login/dashboard/devices/transformer-editor/modal.
- [ ] **SEC-02**: Any CSP change is applied in lockstep across the 4 files (gluster canonical, `console-default.conf.prod` snapshot, `vue/default.conf`, `src/default.conf`) and keeps the parent `check-console-headers.js` gate green; no per-`location` `add_header` is introduced (would drop HSTS/CSP).

### Test oracle (TEST)

- [x] **TEST-01**: Cypress is upgraded to 16 on the Vue 2 app first (config→`cypress.config.js`, `testIsolation`), with selectors hardened to `data-cy`, so the same specs run against both apps.
- [ ] **TEST-02**: Logic-level unit specs are ported from the Vue-2-bound `tests/unit/*.cjs` harness to Vitest; the `.cjs` suite stays green on the frozen Vue 2 tree.
- [ ] **TEST-03**: A Vue-warning-fails-test gate and a CI grep gate for Vue-2 constructs are in place; `csp-browser.cjs` is updated for Vue 3 (`__vue_app__`), and `table-row-contrast.cjs` is replaced by a browser computed-style contrast test; `perf-budget.json` patterns are re-baselined against Vite output.

### Cutover & retirement (CUT)

- [ ] **CUT-01**: A parity sweep passes: the same Cypress specs green on both apps, screenshot diff of every route, Rollbar redaction test, dist contract test, and manual walks (OAuth, reset, laptop-sleep expiry, impersonation).
- [ ] **CUT-02**: Production is cut over by swapping the nginx `map` default to Vue 3 (gluster CSP files edited in lockstep per the D-15 procedure), with a `legacy` cookie escape hatch and a rollback rehearsed on staging first; a rollback window (operator-set, suggested ≥7 days / one release) is honored before retirement.
- [ ] **CUT-03**: After the rollback window, Vue 2 is retired: remove the Vue 2 stage/dist/map, promote `next/`→`vue/`, drop `--openssl-legacy-provider`, and update README/AGENTS/runbooks.

## Future Requirements (deferred — post-cutover)

### Deferred

- **DEFER-01**: Rename `VUE_APP_*`→`VITE_*` (with CircleCI + Dockerfile changes).
- **DEFER-02**: TypeScript adoption.
- **DEFER-03**: `<script setup>` / Composition API conversion.
- **DEFER-04**: Sass `@import`→`@use` conversion.
- **DEFER-05**: Tighten the in-image CSP (SEC-CSP-05) — tied to retiring the legacy console.
- **DEFER-06**: Re-enable Crisp chat (`crisp-sdk-web`) if the product decision changes.
- **DEFER-07**: Device map feature (library choice pending; amCharts5 has license strings).

## Out of Scope

| Feature | Reason |
|---------|--------|
| Port amCharts 5 / apexcharts / v-calendar | Dead code in the Vue 2 app — deleted, not ported |
| `@vue/compat` migration build | BootstrapVue can't run under it; clean rebuild chosen instead |
| `useLayout` composable | `layoutMixin` has zero consumers — deleted outright |
| Switch plain `<table>` → `BTable` | App uses plain tables everywhere; consistency over convenience |
| Persist auth tokens | Memory-only token model is a security property to preserve |
| Enable `unsafe-eval` / full compiler build | CSP forbids it; runtime-only build required |
| Rename `VUE_APP_*` / Docker ARGs now | Would force lockstep CircleCI+Dockerfile change; deferred post-cutover |
| v1.x backlog items (ADMIN-search, AUTH signup, etc.) | Not parity; separate milestone |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| CLEAN-01 | Phase 1 | Complete |
| CLEAN-02 | Phase 1 | Complete |
| CLEAN-03 | Phase 1 | Complete |
| SPIKE-01 | Phase 1 | Complete |
| SPIKE-02 | Phase 1 | Complete |
| SPIKE-03 | Phase 1 | Complete |
| SPIKE-04 | Phase 1 | Complete |
| SPIKE-05 | Phase 1 | Complete |
| TEST-01 | Phase 1 | Complete |
| TOOL-01 | Phase 2 | Pending |
| TOOL-02 | Phase 2 | Pending |
| TOOL-03 | Phase 2 | Pending |
| TOOL-04 | Phase 2 | Pending |
| TOOL-05 | Phase 2 | Pending |
| TOOL-06 | Phase 2 | Pending |
| TOOL-07 | Phase 2 | Pending |
| AUTH-01 | Phase 3 | Pending |
| AUTH-02 | Phase 3 | Pending |
| AUTH-03 | Phase 3 | Pending |
| AUTH-04 | Phase 3 | Pending |
| AUTH-05 | Phase 3 | Pending |
| UI-01 | Phase 3 | Pending |
| UI-02 | Phase 3 | Pending |
| UI-03 | Phase 3 | Pending |
| UI-04 | Phase 3 | Pending |
| OBS-01 | Phase 3 | Pending |
| STATE-01 | Phase 4 | Pending |
| STATE-02 | Phase 4 | Pending |
| TEST-02 | Phase 4 | Pending |
| MGMT-01 | Phase 5 | Pending |
| MGMT-02 | Phase 5 | Pending |
| MGMT-03 | Phase 5 | Pending |
| MGMT-04 | Phase 5 | Pending |
| MGMT-05 | Phase 5 | Pending |
| DEV-01 | Phase 5 | Pending |
| DEV-02 | Phase 5 | Pending |
| DEV-03 | Phase 5 | Pending |
| HIST-01 | Phase 6 | Pending |
| PROF-01 | Phase 6 | Pending |
| PROF-02 | Phase 6 | Pending |
| XFORM-01 | Phase 6 | Pending |
| XFORM-02 | Phase 6 | Pending |
| DASH-01 | Phase 6 | Pending |
| DASH-02 | Phase 6 | Pending |
| TEST-03 | Phase 7 | Pending |
| SEC-01 | Phase 7 | Pending |
| CUT-01 | Phase 7 | Pending |
| SEC-02 | Phase 8 | Pending |
| CUT-02 | Phase 8 | Pending |
| CUT-03 | Phase 8 | Pending |

**Ownership notes** (each requirement has exactly one owning phase; the owner is where it is verified complete):
- TEST-03 is owned by Phase 7. Its Vue-warning gate and Vue-2-construct grep gate are scaffolded in Phase 1 and enforced against Vue 3 from Phase 3; `csp-browser.cjs`, the contrast test and the perf-budget re-baseline land in Phase 7.
- SEC-01 is owned by Phase 7 (browser CSP smoke under the prod CSP). Its groundwork (runtime-only build, bundled assets, dist contract) lands in Phases 2-3.
- STATE-01 is owned by Phase 4. Phase 3 converts the few stores the shell needs (auth, profile, layout) with the same mapping.
- TOOL-06's `/:pathMatch(.*)*` catch-all also appears in AUTH-02; it is verified in Phase 3 when the router lands.
- STATE-01 says "17 Vuex modules", but `vue/src/store/index.js` registers 14. The 17 are the files in `vue/src/store/` (14 modules, `index.js`, and the plain helpers `auth-storage.js` and `logPaging.js`). Acceptance bar: all 14 registered modules converted; helpers copied as-is.

**Coverage:**
- v1 requirements: 50 total (the earlier "39" figure was a miscount: CLEAN 3, SPIKE 5, TOOL 7, AUTH 5, STATE 2, UI 4, DEV 3, MGMT 5, XFORM 2, HIST 1, DASH 2, PROF 2, OBS 1, SEC 2, TEST 3, CUT 3)
- Mapped to phases: 50 (Phase 1: 9, Phase 2: 7, Phase 3: 10, Phase 4: 3, Phase 5: 8, Phase 6: 7, Phase 7: 3, Phase 8: 3)
- Unmapped: 0 ✓

---
*Requirements defined: 2026-11-25*
*Last updated: 2026-11-25 after roadmap creation (traceability populated)*
