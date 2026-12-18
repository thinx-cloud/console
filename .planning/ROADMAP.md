# Roadmap: THiNX Console — Vue Migration

## Milestones

- ✅ **v1.999 Feature-Parity GA** — 11 phases (shipped 2026-05-27)
- 🚧 **v2.0 Vue 3.5 Migration** — Phases 1-8 (in progress)

Archives: [v1.999-ROADMAP.md](./milestones/v1.999-ROADMAP.md), [v1.999-REQUIREMENTS.md](./milestones/v1.999-REQUIREMENTS.md)
Full shipped scope: [MILESTONES.md](./MILESTONES.md)

## Overview

v2.0 is a rewrite-at-parity, not a feature milestone. The Vue 2.6 console is frozen to security-only changes while a clean Vue 3.5 + Vite app is built beside it in `vue/next/`, with no `@vue/compat`. The Vue 3 app ships inside the same production image from Phase 2 onward, **dark** behind a cookie-gated nginx `map`, so every phase leaves `thinx-staging` shippable. The Vue 2 tests and Cypress suite (hardened first, on Vue 2) are the parity oracle. A single verified flip, a rollback window, and then retirement of Vue 2 close the milestone.

Source design: `docs/superpowers/specs/2026-11-20-vue3-migration-design.md` (corrected by `.planning/research/SUMMARY.md`).

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)
- v2.0 numbering restarts at 1. Phases 1-11 of v1.999 are archived and must not be confused with these.

<details>
<summary>✅ v1.999 Feature-Parity GA (11 phases) — SHIPPED 2026-05-27</summary>

All 11 v1.999 phases are complete and archived. Per-phase detail lives in [`milestones/v1.999-ROADMAP.md`](./milestones/v1.999-ROADMAP.md).

</details>

- [x] **Phase 1: Spikes, Parity Oracle & Dead-Code Cleanup (on Vue 2)** - Resolve the riskiest unknowns, delete dead code, harden Cypress/selectors on Vue 2 ✓ 2026-12-03
- [x] **Phase 2: Toolchain & Dark Delivery Skeleton** - Vue 3 app builds at pinned versions and rides dark in the production image behind a canary cookie (completed 2026-12-09)
- [x] **Phase 3: Shell, Auth & UI Primitive Layer** - Login/OAuth/reset, session core, app shell, BS5 theme, modal/toast/alert layer, Rollbar plugin (completed 2026-12-10)
- [x] **Phase 4: Pinia Stores & Ported Logic Tests** - Remaining Vuex modules converted mechanically; logic specs ported to Vitest (completed 2026-12-11)
- [x] **Phase 5: Fleet Management Views** - CRUD pages, Devices list, Device Detail, Build-Log dialog at parity (completed 2026-12-12)
- [x] **Phase 6: History, Account, Transformers & Dashboard Views** - Remaining views at parity, incl. the CodeMirror 6 editor and chart.js 4 dashboard (completed 2026-12-12)
- [ ] **Phase 7: Parity Sweep & Hardening** - Same specs green on both apps, CSP smoke under prod CSP, Rollbar redaction, screenshot diff, manual walks
- [ ] **Phase 8: Cutover & Retirement** - Flip the nginx map default with a rehearsed rollback, honor the rollback window, retire Vue 2

## v2.0 — Vue 3.5 Migration

**Milestone Goal:** Migrate the console off EOL Vue 2.6 to Vue 3.5 on a modern, maintained toolchain at functional parity, eliminating the Vue-2-only dependency wall (BootstrapVue, Vuex, vue-router 3, chart.js 2, CodeMirror 5, moment, vue-rollbar), while preserving the security scaffolding (nginx/gluster CSP, Rollbar scrubbing, build-time env contract, CSP/unit/Cypress tests).

**Hard constraints (apply to every phase):**
- **Vue 2 is frozen to security-only** during the migration window. The only sanctioned non-security edits to `vue/` are Phase 1's CLEAN-01/CLEAN-02/TEST-01 prep, made after the baseline tag.
- **Hash router; no nginx `location` strangling.** nginx only ever sees `GET /`, and OAuth-return and reset links are hard-coded `/#/...`. Cutover is a whole-app swap via a cookie-gated `map` over one dual-dist image.
- **`NODE_ENV=production` on the build command only** (the Dockerfile pins `ENV NODE_ENV=development` and Vite honours it). Never set it globally, or `yarn install` drops devDependencies. The dist contract test asserts `import.meta.env.PROD` is true.
- **`envPrefix` includes `VUE_APP_`** (never `''`). Dockerfile ARG/ENV names and the parent CI `--build-arg` list stay byte-identical. `src/env.js` is the only reader of `import.meta.env`.
- **CSP unchanged, 4-file lockstep.** Any edit to the gluster `default.conf` (the file production actually reads, shared with legacy `thinx_console`), the `console-default.conf.prod` snapshot, `vue/default.conf`, and `src/default.conf` happens in all four together, keeping the parent `check-console-headers.js` gate green. Never add a per-`location` `add_header` (it drops HSTS/CSP). Runtime-only Vue build; no `unsafe-eval`.
- **Pinned, spike-gated versions:** `bootstrap-vue-next@1.2.4` (exact, never a caret; bump to 1.3.0+ only after the 14-day age rule and a green parity suite) and `pinia@4.1.0` plus explicit `@vue/devtools-api@8.2.1` (fallback `pinia@3.0.4`). Phase 1 spikes confirm or change both before Phase 2 is planned.
- **Libraries that do not exist:** `@rollbar/vue` and `vue-toastification` v3. Use plain `rollbar` 4.x with a hand-written plugin, and bootstrap-vue-next `useToast()` behind one `notify()` helper. `vue-codemirror` 6 is stale: hand-roll `CodeEditor.vue`.
- **Stay on Options API** and plain `<table>` until after cutover. No store rewrites, no `<script setup>`, no TypeScript, no `VUE_APP_*` rename (all deferred).
- **Every phase leaves `thinx-staging` shippable** (a push there is the production deploy). Vue 3 is dark from Phase 2, so partial Vue 3 pages never reach users.

### Phase 1: Spikes, Parity Oracle & Dead-Code Cleanup (on Vue 2)
**Goal**: The riskiest unknowns are resolved with evidence, the Vue 2 app is a clean, tagged, security-only baseline, and the parity oracle (Cypress 16 on `data-cy` selectors) runs against Vue 2 before any Vue 3 code exists.
**Depends on**: Nothing (first phase)
**Requirements**: CLEAN-01, CLEAN-02, CLEAN-03, SPIKE-01, SPIKE-02, SPIKE-03, SPIKE-04, SPIKE-05, TEST-01
**Success Criteria** (what must be TRUE):
  1. A spike report records an evidence-backed go/no-go verdict for each of SPIKE-01..04: bootstrap-vue-next 1.2.4 covers the app's needs (including `useModal` from outside `setup()` and a router guard, and kebab `<b-*>` tag resolution or a codemod decision); a browser payload test shows Rollbar 4.x redacts `token`/`jwt`/`api_key`; `pinia@4.1.0` plus its `@vue/devtools-api` peer installs in the real yarn-classic Docker build (or the `3.0.4` fallback is recorded); and the Vite env / `NODE_ENV` / base-image Node / `plugin-legacy` unknowns are answered. Any pin that changes is fed back before Phase 2 is planned.
  2. The operator has signed off on deleting the dead components and the `d37gvrvc0wt4s1.cloudfront.net` / `cdnjs` CSP host identities are confirmed. After a fresh `git grep` (static and dynamic imports, CSS references), the dead `Map`, `Calendar` and `AreaChart` children, the apexcharts `Sparklines`, `animated-number-vue` and the unused `layoutMixin` are gone. `Visits.vue` (the live Dashboard) and `CheckinsTimeline` remain. The Vue 2 app still builds and its unit and Cypress suites pass.
  3. No `{{ x | filter }}` syntax remains in `vue/src` (a page that showed "Last seen" text still shows the same text), a Vue 2 baseline git tag exists from before any migration work, and `vue/` changes are review-gated to security-only from here on.
  4. The existing Cypress specs run green on the Vue 2 app under Cypress 16 (`cypress.config.js`, `testIsolation` on) and select via `data-cy` only: no `.custom-control-label`, `.nav-tabs .nav-link`, `b-pane` or `.modal-footer .btn-danger` selectors remain, so the identical specs can later run against Vue 3.
  5. A fail-on-`[Vue warn]` Cypress hook and a CI grep gate for Vue 2 constructs (filters, `beforeDestroy`, `$listeners`, `.sync`, `slot=`, `Vue.set`, `@dismissed`) are wired in and demonstrably fail on a seeded violation. (Groundwork for TEST-03, which Phase 7 closes.)
**Plans:** 13/13 plans complete

Plans:
**Wave 1**
- [x] 01-01-PLAN.md — Baseline record + `vue2-baseline` tag on ff1c41c, rollback anchor (CLEAN-03)
- [x] 01-02-PLAN.md — SPIKE-05 operator sign-off packet + decisions; confirms CSP hosts (blocks CLEAN-01) (approve-core signed off 2026-12-01)

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 01-03-PLAN.md — SPIKE-03 (pinia) + SPIKE-04 (Vite env/NODE_ENV/plugin-legacy) + amCharts-under-Vite addendum
- [x] 01-05-PLAN.md — CLEAN-01: delete 9 dead files + 4 deps + `main.js` atomically; dead-code guard (keep amCharts)

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 01-04-PLAN.md — SPIKE-01 (bootstrap-vue-next 1.2.4) + SPIKE-02 (Rollbar 4.x redaction) browser spikes
- [x] 01-06-PLAN.md — CLEAN-02: template filters → methods; filter-removal equivalence guard

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 01-07-PLAN.md — TEST-01a: Cypress 16.3.0, `cypress.config.js`, `.ts`→`.js`, env rewrite (legitimacy gate)

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 01-08-PLAN.md — TEST-01 `data-cy` hardening A1 (wave 5): shared confirm helper + confirm-on-leave + Devices/DeviceDetail/Rsakeys/Profile/Admin/build-log specs
- [x] 01-09-PLAN.md — TEST-01 `data-cy` hardening B (wave 5): History tabs, dashboard, device-map, auth specs

**Wave 6** *(blocked on Wave 5 completion)*
- [x] 01-10-PLAN.md — Gates (wave 6): fail-on-`[Vue warn]` hook + Vue-2-construct gate + seeded self-tests (TEST-03 groundwork)
- [x] 01-13-PLAN.md — TEST-01 `data-cy` hardening A2 (wave 6; split from 01-08): Repositories/Apikeys/Channels/Enviros/Transformers specs (consumes 01-08's confirm helper)

**Wave 7** *(blocked on Wave 6 completion)*
- [x] 01-11-PLAN.md — CLEAN-03 freeze (wave 7): freeze guard, `.husky/pre-push`, `FREEZE.md`, `vue2-frozen` tag

**Wave 8** *(blocked on Wave 7 completion)*
- [x] 01-12-PLAN.md — Ship (wave 8): production deploy (Vue 2) + served-bundle symbol proof

**Notes:**
- Spikes are throwaway scratch work; only their verdicts are recorded (in the phase directory). Nothing from a spike ships.
- Suggested internal order: SPIKE-05 sign-off, then the CLEAN-03 baseline tag (so the exact v1.999 production state is the rollback anchor), then CLEAN-01 deletion, CLEAN-02 filter removal, TEST-01. The security-only review gate takes effect when this phase closes.
- This phase *is* the research (`/gsd-plan-phase --research-phase`). Run the `eslint-plugin-vue` Vue-3-migration rules over the Vue 2 source as a read-only scan to produce the construct inventory behind the grep gate.
- Unlike every later phase, this one ships to production (Vue 2 only). Cypress parity confirms the cleaned Vue 2 app renders as before.
- `eslint-plugin-cypress` 7.x releases were all under 14 days old at research time: pick the newest release that is at least 14 days old.

### Phase 2: Toolchain & Dark Delivery Skeleton
**Goal**: A Vue 3 app builds in CI at pinned versions and ships inside the production image **dark** (reachable only via a canary cookie on the real URL), with the build/env contract preserved and production behavior unchanged.
**Depends on**: Phase 1
**Requirements**: TOOL-01, TOOL-02, TOOL-03, TOOL-04, TOOL-05, TOOL-06, TOOL-07
**Success Criteria** (what must be TRUE):
  1. `vue/next/` builds in CircleCI from its own `package.json` and tracked `yarn.lock` at exact pins, with a `vite.config.js` (`envPrefix` including `VUE_APP_`, `assetsInlineLimit: 0`, `server.proxy`, no `plugin-legacy`) and a unit-tested `build-env.cjs`.
  2. The Vue 3 placeholder page shows the same 7-hex build hash, environment label and build year as the Vue 2 build of the same commit (precedence `VUE_APP_BUILD_HASH`, `CIRCLE_SHA1`, git short, `dev` fallback; only the exact string `production` maps to production).
  3. The dist contract test passes: `import.meta.env.PROD` is true despite the Dockerfile's `ENV NODE_ENV=development`, no `process.env` survives in the dist, `src/env.js` is the sole `import.meta.env` reader, and no webpack-isms (`require`, `require.context`, extensionless `.vue` imports) exist in `vue/next/src`, with a gate that stops them returning. The adapted static CSP check passes on both dists.
  4. One image carries both dists from named Dockerfile stages (Vue 2 at `/usr/share/nginx/html`, Vue 3 at the `html-next` sibling root), `NODE_ENV=production` appears only on the Vue 3 build command, `.dockerignore` uses `**/node_modules`, and flipping which dist is served needs no image rebuild.
  5. On the real URL, a request with no cookie still gets Vue 2 unchanged, and a request carrying the canary cookie gets the Vue 3 dist with the same build hash. `nginx -t` also passes against the legacy `thinx_console` image (no `html-next` present), and `check-console-headers.js` stays green.
**Plans:** 4/4 plans complete

Plans:
**Wave 1**
- [x] 02-01-PLAN.md — Tracer: `vue/next/` scaffold builds and renders the build hash end-to-end via `src/env.js` (TOOL-01/02/03/04; D-01/D-09; yarn.lock legitimacy checkpoint)

**Wave 2** *(blocked on Wave 1)*
- [x] 02-02-PLAN.md — Gate suite: source/dist contract, pins, resolved-config, amCharts predicate, adapted CSP (TOOL-04/06)

**Wave 3** *(blocked on Wave 2)*
- [x] 02-03-PLAN.md — Dual-dist multi-stage Dockerfile + cookie `map` 4-file lockstep + standalone dark-delivery proof (TOOL-05/07; D-05/D-06/D-07/D-08)

**Wave 4** *(blocked on Wave 3)*
- [x] 02-04-PLAN.md — CircleCI `test_vue_next` (console + parent) + operator-gated staging ship with Vue-2-unchanged proof (TOOL-01/05/07; D-02/D-03/D-04)

**Scope note (D-08 vs this entry):** criterion 5's "on the real URL" and the gluster-edit note below are satisfied in Phase 2 **on the built image / standalone** per CONTEXT D-07/D-08; the LIVE gluster `map` write and the live-URL proof move to Phase 8. This CONTEXT decision is authoritative for planning; the ROADMAP wording is intentionally left unedited (an operator/handler change).

**Notes:**
- Gluster edit #1 (the `map` plus root variable) happens here, not later: production reads the gluster bind-mount, not the in-image conf. Follow the D-15 procedure (commit the live file as a rollback point, `nginx -t`, in-place write, `docker service update --force --no-resolve-image`, `console-live-headers.sh`). The 4-file lockstep applies to this map edit too, not only to CSP edits. Name who edits the file and test the map with a cookie-bearing request against the legacy image.
- Use one `default.conf` for both dists so the parent header-parity gate keeps working. Cookie `thx_console` (host-only) per research; default = Vue 2.
- Vue 3 stage Node floor is 22.13 (ESLint 10); never Node 20. `--openssl-legacy-provider` and the global `@vue/cli-service` install stay in the Vue 2 stage only.
- TOOL-06's catch-all (`/:pathMatch(.*)*`) is exercised when the router lands in Phase 3 (AUTH-02). Phase 2 covers the build-level webpack-ism removal and the guard.
- Standard Vite/Docker patterns, apart from the spiked items. Pins come from the research stack table as adjusted by the Phase 1 spikes.

### Phase 3: Shell, Auth & UI Primitive Layer
**Goal**: A user on the canary cookie can authenticate and move around the Vue 3 shell, and every later page-porting phase has a tested modal, toast, alert and theme layer to build on.
**Depends on**: Phase 2
**Requirements**: AUTH-01, AUTH-02, AUTH-03, AUTH-04, AUTH-05, UI-01, UI-02, UI-03, UI-04, OBS-01
**Success Criteria** (what must be TRUE):
  1. A user can log in, return from OAuth, reset a forgotten password, and land on the Error page for an unknown route. Deep links `/#/oauth-return` and `/#/password-reset` work, and the `login`, `oauth-return`, `deep-link` and `auth-extras` Cypress specs pass on Vue 3 unmodified (and still on Vue 2), with a canary walk of OAuth and reset on the real URL.
  2. Session behavior matches Vue 2: tokens live in memory only, a reload re-hydrates from the session cookie, XSRF prime and retry work, and logout, expiry and identity switch all pass through the single `clearSession` chokepoint and reset the profile (the admin guard fails closed). A CI drift-guard fails if the copied `core/api.js`, `utils/*` or `config.js` diverge from the frozen Vue 2 copies.
  3. The shell (Layout, Header, Sidebar, Footer, ImpersonationBanner) renders in the ported Bootstrap 5.3 theme: `variant="default"` renders, checkboxes look right, and the impersonation countdown ticks and stops when the banner unmounts (no leaked timer).
  4. `useConfirm()` resolves true only on an explicit OK and treats Esc, backdrop and a thrown error as cancel, keeps the "Keep editing" focus contract, and works from a `beforeRouteLeave` guard outside `setup()`. `notify()` toasts appear at 10 s by default and 2 s for copy confirmations, and the alert, tabs and checkbox wrappers pass contract tests. No `[Vue warn]` is emitted.
  5. An error thrown in a Vue 3 component reaches Rollbar through the hand-written plugin with `token`/`jwt`/`api_key` fields redacted, and the token guard, `scrubFields`, `scrubTelemetryInputs`, capture flags, `environment`/`code_version` and `source_map_enabled:false` are unchanged from Vue 2.
**Plans**: 9/9 plans complete
- [x] 03-01-PLAN.md
- [x] 03-02-PLAN.md
- [x] 03-03-PLAN.md
- [x] 03-04-PLAN.md
- [x] 03-05-PLAN.md
- [x] 03-06-PLAN.md
- [x] 03-07-PLAN.md
- [x] 03-08-PLAN.md
- [x] 03-09-PLAN.md
**UI hint**: yes

**Notes:**
- Heaviest phase (10 requirements, tightly coupled). Plan-phase may sequence it as waves: (1) core, router, early stores, Rollbar plugin; (2) theme, `<BApp>`, primitives; (3) pages and shell. Split at the AUTH/UI boundary if planning shows it is too large.
- Research flags (run `--research-phase`): the `useConfirm` / `app.runWithContext` design (`useModal()` throws outside `setup()`, `create()` needs `<BApp>` mounted, and the root component that renders `<BApp>` cannot call the composables); the Bootstrap 5.3 theme port variable by variable (allowlist codemod, never a blind regex, since `mr-xs`-style classes are theme utilities; `$theme-colors` must include `default`; audit `awesome-bootstrap-checkbox` against `.form-check`); Pinia and router init order with `isReady()`.
- The shell needs a few stores before Phase 4 (at least `auth`, `profile`, `layout`). Convert them here with the same mechanical Vuex-to-Pinia mapping as the first slice of STATE-01 (Phase 4 owns completion).
- `process.env.*` reads inside the copied core cannot stay verbatim: route them through `src/env.js` and decide in plan-phase how the drift-guard normalizes that difference.
- Lifecycle: `beforeDestroy` becomes `beforeUnmount` (the countdown timer). `AppModal` defaults `lazy unmount-lazy`, `@dismissed`, `b-tabs v-model` (id vs index) and checkbox `@change` drift are absorbed by the wrapper layer, not by each page.
- Single exported `PUBLIC_PATHS`, guards ported verbatim, `createWebHashHistory()`, `/:pathMatch(.*)*` catch-all.

### Phase 4: Pinia Stores & Ported Logic Tests
**Goal**: Every remaining store exists as a Pinia options-style store with preserved action semantics, proven by logic specs that run under Vitest while the `.cjs` suite stays green on the frozen Vue 2 tree.
**Depends on**: Phase 3
**Requirements**: STATE-01, STATE-02, TEST-02
**Success Criteria** (what must be TRUE):
  1. Every registered Vuex module (`layout`, `auth`, `repositories`, `apikeys`, `rsakeys`, `enviros`, `channels`, `profile`, `transformers`, `devices`, `buildlog`, `auditlog`, `stats`, `admin`) has a Pinia options-style equivalent, with no `vuex` import or `Vue.set` left in `vue/next/src`, `$api` injected through a Pinia plugin, and cross-store calls made lazily inside actions only.
  2. Ported Vitest logic specs pass in CI and prove the preserved semantics: a network error throws, a refused mutation keeps the existing list, and "profile is `{}` until fetched" still makes the admin guard fail closed.
  3. Both suites run in CI side by side: the `tests/unit/*.cjs` suite is green on the frozen Vue 2 tree (no `.cjs` spec edited to make it pass) and the Vitest suite is green on Vue 3.
**Plans**: 6/6 planned (0 complete)

Plans:
**Wave 1**
- [x] 04-01-PLAN.md — Tracer: Vitest harness installed + apikeys ported end-to-end with a green logic spec (STATE-01/02, TEST-02; vitest legitimacy checkpoint T-04-SC)

**Wave 2** *(blocked on Wave 1)*
- [x] 04-02-PLAN.md — CRUD list stores: channels, repositories, enviros (STATE-01/02)
- [x] 04-03-PLAN.md — devices + rsakeys (the `{...item, id}` family) (STATE-01/02)
- [x] 04-04-PLAN.md — transformers + admin (STATE-01/02)
- [x] 04-05-PLAN.md — auditlog + stats (never-throw loaders + cross-store `fetchDashboard`) (STATE-01/02)

**Wave 3** *(blocked on Wave 2)*
- [x] 04-06-PLAN.md — Structure gate (V11), admin-guard fail-closed proof (V6), dual-suite integration + `Notifications.vue` comment reword (STATE-01/02, TEST-02)

**Notes:**
- Requirement-count discrepancy to resolve in plan-phase: STATE-01 says "17 Vuex modules", but `vue/src/store/index.js` registers 14. The 17 are the files in `vue/src/store/`: 14 modules, `index.js` (replaced by `createPinia()`), and two plain helpers (`auth-storage.js`, `logPaging.js`) that are framework-agnostic and are copied as-is under the drift-guard. Treat "all 14 modules converted" as the real acceptance bar.
- One mechanical pass using a Vuex-to-Pinia mapping table. No store rewrites and no adapter. Standard pattern (skip research-phase).
- Keep rendering parity out of Vitest: logic specs live here, rendering parity is carried by Cypress in Phases 5-7.
- Fallback only under schedule pressure and only by operator decision: Vuex 4 for the first cutover candidate, convert afterwards. Do not mix the UI-library swap and the store swap in one diff.

### Phase 5: Fleet Management Views
**Goal**: Device owners can manage their fleet on Vue 3: the five CRUD pages, the Devices list with bulk actions, Device Detail and the Build-Log dialog behave as they do on Vue 2.
**Depends on**: Phase 3, Phase 4
**Requirements**: MGMT-01, MGMT-02, MGMT-03, MGMT-04, MGMT-05, DEV-01, DEV-02, DEV-03
**Success Criteria** (what must be TRUE):
  1. On the API Keys, Repositories, RSA Keys, Environment Globals and Mesh Channels pages a user can list, create, edit and delete or revoke entries. The one-time API-key and private-key modals appear exactly once per creation without duplicate ids on re-open, and repository auto-alias, duplicate detection and device count are preserved.
  2. On the Devices list a user can filter by category, sort, search and toggle grid/list, and can Revoke, Transfer, Push Config and Build per row and in bulk. Destructive bulk actions need an explicit confirm (Esc or backdrop cancels), and the selection is pruned after a revoke.
  3. On Device Detail (`/app/device/:udid`) a user sees metadata, repository, build history, enviros, transformer assignment, logs and actions, and leaving with unsaved changes prompts a confirm with "Keep editing" focused. Relative times such as "Last seen" show text (via dayjs), never `0`.
  4. The Build-Log dialog opens from both Devices and Device Detail and renders at parity. The Cypress specs for all of these pages pass on Vue 3 with zero `[Vue warn]` and no CSP violations.
**Plans:** 0/9 complete (03-01..03-09; shell/auth/UI-primitive, waves 1-8)
**UI hint**: yes

**Notes:**
- Sub-slices, in order: **5a** simple CRUD pages plus the shared `List`, `IconButton` and `PlatformBullet` components, which prove the modal and form patterns on low-stakes pages; **5b** Devices, Device Detail and `BuildLogDialog`.
- Research flag for 5b (`--research-phase`): DeviceDetail is 937 LOC with the densest `b-*` usage, `BFormTags`, modal-heavy flows and confirm-on-leave. Also `require.context` becomes `import.meta.glob`, and moment becomes dayjs `relativeTime` with the same buckets.
- Rules for every page port: stay on Options API; use an allowlist codemod plus hand review of events, `v-model` and slots; keep plain `<table>` (no `BTable`); `mapGetters` stays in `methods:` (v1.999 Phase 6 convention).
- Devices list Actions labels (Vue 2 parity-fix 2026-12-10): per-row/-card actions are **Build**, **Log** (`fa fa-file-text-o`, opens the build log; `data-cy` row-log/card-log), **View** (`fa fa-eye`, opens Device Detail; `data-cy` row-detail/card-detail) and **Revoke** — NOT the former "View log"/"Edit (pencil)". The Vue 3 port must match; the oracle `device-list-parity.cjs` already asserts Log/View.
- Permitted non-parity changes are only those forced by the swap: Bootstrap 5 visual deltas, toast look, Chart.js 4 rendering and dayjs wording.

### Phase 6: History, Account, Transformers & Dashboard Views
**Goal**: The remaining views reach parity (activity history, profile and admin tooling, transformer editing and the dashboard), so all user-facing capability exists on Vue 3.
**Depends on**: Phase 4, Phase 5
**Requirements**: HIST-01, PROF-01, PROF-02, XFORM-01, XFORM-02, DASH-01, DASH-02
**Success Criteria** (what must be TRUE):
  1. On History a user can switch between Build Log and Audit Log tabs with URL state (`/app/history/builds`, `/app/history/audit`), opening a deep link lands on the right tab (bound by id, not index) with date-range and flag filters hydrated, and logs expand inline.
  2. A user can use the Profile, Avatar, Notifications and Admin tabs and the account-delete flow (with teardown). An admin can use the paginated Admin Users table, revoke sessions and impersonate with the sticky banner, MM:SS countdown and Exit. The Admin tab and nav stay hidden or blocked for non-admins, no worse than Vue 2 (PROF-04's negative case remains unverified at v1.999).
  3. On `/app/transformer/:utid` the CodeMirror 6 editor edits JavaScript with `indentWithTab` and 2-space indent. Opening a transformer does not mark it dirty and a user edit does, leaving with unsaved changes prompts a confirm, and save and load round-trip base64.
  4. The dashboard shows 6 metric cards with today/week/month breakdowns plus Recent Builds and Recent Audit Events widgets, and the Checkins Timeline renders via chart.js 4 and vue-chartjs 5 with a working 7/31/365-day selector and no CSP violation. DASH-04 zip download stays blocked on `OPS-builder-broken` (parity means no worse than Vue 2).
**Plans:** 11/10 complete (06-01..06-10 across waves 1-4, + 06-11 WR-01 impersonation-residue gap-closure)
**Wave 1**
- [x] 06-01-PLAN.md — 6a History tracer (tabs by id) + Phase-6 CI oracle gate [wave 1]
- [x] 06-06-PLAN.md — 6c CodeMirror 6 dependency legitimacy checkpoint + resolve.dedupe + pins P6 (autonomous:false) [wave 1]

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 06-02-PLAN.md — 6a History expansion: filter hydration, inline expand, per-table paging [wave 2]
- [x] 06-03-PLAN.md — 6b tracer: Profile 5-tab frame + AdminUsers table + route swaps + non-admin block [wave 2]
- [x] 06-09-PLAN.md — 6d chart.js 4 + vue-chartjs 5 dependency legitimacy checkpoint + pins P6 (autonomous:false) [wave 2]

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 06-04-PLAN.md — 6b Profile expansion: notifications, avatar (inline b-form-file), account-delete teardown, GitHub token [wave 3]
- [x] 06-05-PLAN.md — 6b AdminUsers + impersonation ENTER flow + D-04 no-residue spec [wave 3]
- [x] 06-07-PLAN.md — 6c CodeEditor.vue (CM6) + TransformerEditor (base64, confirm-on-leave) + routes [wave 3]

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 06-08-PLAN.md — 6c Transformers list: typed-confirm bulk delete + create modal [wave 4]
- [x] 06-10-PLAN.md — 6d Dashboard (Visits) + CheckinsTimeline chart.js-4 rewrite + DASH-04 verbatim-inert [wave 4]
**UI hint**: yes

**Notes:**
- Four independent sub-slices, reorderable or parallelisable: **6a** History; **6b** Profile and Admin (impersonation, identity-reset invariant); **6c** Transformers and CodeMirror 6; **6d** Dashboard and chart.js 4. The two library rewrites (CM6, chart.js 4) are isolated with no dependents, so they go last.
- Research flag for 6c (`--research-phase`): hand-rolled `CodeEditor.vue` (about 40 lines around `EditorView`): `v-model` via update listener, dirty only on user transactions (`tr.isUserEvent`) never on the programmatic load, `indentUnit` 2 spaces, a small `EditorView.theme` (no first-party material theme), explicit `@codemirror/state` and `@codemirror/view` pins plus `resolve.dedupe`, and a note for `EditorView.cspNonce` if SEC-CSP-05 is ever done.
- 6d: chart.js 4 needs explicit registration and has option renames. The dashboard page is `vue/src/pages/Visits/Visits.vue` (imported as `Dashboard` in `Routes.js`), so it is live code, not part of the Phase 1 deletion.
- Standard patterns after Phase 5, so 6a, 6b and 6d can skip research-phase.

### Phase 7: Parity Sweep & Hardening
**Goal**: Prove with the shared oracle, not by eye, that Vue 3 is at parity with Vue 2 and safe under the production CSP, before anything is flipped.
**Depends on**: Phase 6
**Requirements**: TEST-03, SEC-01, CUT-01
**Success Criteria** (what must be TRUE):
  1. The same Cypress specs, unmodified between runs, are green against both the Vue 2 and Vue 3 apps with zero `[Vue warn]`, and the CI grep gate for Vue 2 constructs is clean over `vue/next/`.
  2. Under the exact production CSP, a `securitypolicyviolation` browser smoke across login, dashboard, devices, the transformer editor and a modal reports zero violations. The Vue 3 dist is runtime-only (no `unsafe-eval`), needs no new origins, and `csp-browser.cjs` is updated for `__vue_app__`.
  3. The Rollbar redaction payload test, the dist contract test, the browser computed-style contrast test (replacing `table-row-contrast.cjs`) and a re-baselined `perf-budget.json` all pass in CI.
  4. A screenshot diff of every route has been reviewed with only the permitted Bootstrap 5 deltas, and the manual walks (OAuth, password reset, laptop-sleep expiry, impersonation) are signed off on the canary cookie against the real URL, along with the "looks done but isn't" checklist.
**Plans**: 9/8 plans completened (07-01..07-08 across waves 1-3). Criteria 1-3 built + locally verified; criterion 4 review, the real CI run, the manual walks and 3 operator decisions deferred to the consolidated operator checkpoint 07-08.
- [x] 07-01-PLAN.md — TEST-03 both-apps parity oracle (dual-run tracer + run-parity.sh + PARITY.md) [wave 1] — 18 shared specs green on Vue 2 AND Vue 3
- [x] 07-02-PLAN.md — D-03(a) Rollbar redaction payload-shape assertion [wave 1] — authorization fully masked, no real leak
- [x] 07-03-PLAN.md — D-04 pixelmatch@8.0.0 + pngjs@7.0.0 legitimacy checkpoint + pins P7 (autonomous:false) [wave 1] — operator-approved 2026-12-13
- [x] 07-04-PLAN.md — SEC-01 Cypress CSP smoke under prod CSP + __vue_app__ + dist-contract entry-origin [wave 1] — 5 scenes, zero securitypolicyviolation
- [x] 07-05-PLAN.md — D-03(c) browser computed-style contrast Cypress spec [wave 1] — + FIX: real BS4→BS5 striped-flagged-row AA regression fixed (operator-approved)
- [x] 07-06-PLAN.md — D-03(d) vue/next/perf-budget.json rewrite + re-baseline to Vite layout [wave 1] — test:perf green
- [x] 07-07-PLAN.md — D-04 screenshot-diff harness (ESM, pixelmatch/pngjs) + per-route capture [wave 2, dep 07-03] — 27 routes diffed, 0 hard failures
- [x] 07-08-PLAN.md — D-05 consolidated operator checkpoint (deferred sign-offs + 3 decisions) (autonomous:false) [wave 3] — **AWAITING OPERATOR**

**Notes:**
- Closes TEST-03: the warning gate and grep gate were scaffolded in Phase 1 and enforced against Vue 3 from Phase 3 onward. This phase delivers the rest (`csp-browser.cjs`, contrast test, perf budget re-baseline) and the final sign-off.
- SEC-01 groundwork is carried earlier by the runtime-only build and dist contract (Phase 2) and by Phase 3's primitives. It is verified and owned here.
- Resolve before Phase 8 and record here: rollback window length (operator decision, suggested at least 7 days or one release), who edits the gluster file and when, and the browser target now that `-legacy` bundles are gone (ESM-only recommended).
- `perf-budget.json` patterns match nothing in Vite output today, so rewrite and re-baseline them rather than adjusting thresholds.
- **Buildable work complete 2026-12-13** (Waves 1-2, all locally green, nothing pushed). Halted at the 07-08 operator checkpoint. Deferred operator gates: (a) the real `oracle_vue_next` CI run — a `thinx-staging` push = production deploy; also wires the new browser smokes/contrast into `oracle_vue_next` and `node scripts/perf-regression-spotter.cjs` into `test-vue-next` in the parent `.circleci/config.yml`; (b) the manual walks (OAuth, password reset, laptop-sleep expiry, impersonation) on the canary; (c) the screenshot-diff visual review (`vue/next/scripts/run-screenshot-diff.sh`); (d) the "looks done but isn't" checklist.
- **Phase-8 operator DECISIONS (recorded 2026-12-13):**
  - Rollback-window length: **one full release cycle** — the legacy-cookie escape hatch to Vue 2 stays open until the next release ships, then Vue 2 may be retired (CUT-02/CUT-03).
  - Gluster `default.conf` edit owner + window: **operator pre-stages the edit repo-first in `thinx-swarm`, then applies it at the flip via `docker service update`** (never restart.sh / docker stack deploy).
  - Browser target: **ESM-only, with a documented minimum-browser note in README/AGENTS** (matches the no-nomodule-fallback Vite dist; csp.cjs forbids a nomodule shim).
- **07-07 visual-review flags for the operator:** `transformer-editor` (32.5% diff) — Vue 2 shows a spurious "You have unsaved changes." banner on a freshly-loaded, unedited transformer; Vue 3 does not (parity call: replicate the Vue 2 bug, or accept Vue 3's cleaner behavior?), plus CodeMirror 6 gutter/syntax styling. Also review `rsakeys` (9.7%), `modal-rsakey-rename` (7.0%), `dashboard` (6.7% outside masks).

### Phase 8: Cutover & Retirement
**Goal**: Production serves Vue 3 by default with a rehearsed rollback, and after the operator-set rollback window Vue 2 is retired and the repo is simplified.
**Depends on**: Phase 7
**Requirements**: SEC-02, CUT-02, CUT-03
**Success Criteria** (what must be TRUE):
  1. A flip and rollback have been rehearsed on staging (swap the map default and back, no image rebuild) before the production flip is attempted.
  2. After the production flip the real URL serves Vue 3 by default, the `legacy` cookie still serves Vue 2, and the live CSP and security headers are unchanged (verified with `console-live-headers.sh`). The gluster file, `console-default.conf.prod`, `vue/default.conf` and `src/default.conf` were edited in lockstep, `check-console-headers.js` is green, and no per-`location` `add_header` exists.
  3. The rollback window (operator-set, suggested at least 7 days or one release) has recorded start and end dates and elapses with the `legacy` escape hatch intact and no unresolved parity regression.
  4. After the window, the Vue 2 stage, dist and map are removed, `next/` is promoted into `vue/`, `--openssl-legacy-provider` is dropped, and README, AGENTS and the runbooks are updated. The image builds in CI and production serves Vue 3 from the new layout.
**Plans:** 4 plans (1 autonomous now, 3 operator-gated across the calendar gap)

Plans:
**Wave 1** *(autonomous — the only no-production slice, landed now)*
- [ ] 08-01-PLAN.md — ESM-only supported-browser note in README + AGENTS (CUT-03; D-08-04)

**Wave 2** *(operator-gated, pre-flip prereqs; blocking-human)*
- [ ] 08-02-PLAN.md — Q2 shared-mount fix (html-next→html symlink) + reset-console-host fix prep (owner.js + console_url) (CUT-02; D-08-01)

**Wave 3** *(operator-gated, the flip; blocking-human)*
- [ ] 08-03-PLAN.md — staging rehearsal + 4-file lockstep map flip via docker service update + rollback (criteria 1-2) (SEC-02, CUT-02; D-08-01/02/03)

**Wave 4** *(window-gated retirement — window CONFIRMED ELAPSED, see rollback-window record below)*
- [ ] 08-04-PLAN.md — window-elapsed go/no-go + Vue 2 retirement/simplification + deferred CSP subtraction (criteria 3-4) (CUT-03, SEC-02; D-08-01/02)

**Rollback window record (criterion 3, D-08-02 — 08-04 Task 1):**
- **START:** 2026-12-17 (production flip went live; Vue 3 default at console.thinx.cloud, `thx_console=legacy` → Vue 2).
- **END:** 2026-12-18 (operator-confirmed window close / next release).
- **Go/no-go:** operator chose **PROCEED** to retirement (2026-12-18) — the `legacy` escape hatch was intact for the whole window and no unresolved parity regression remained. This records the calendar gate (criterion 3) that unlocks the irreversible Task 2 retirement.
- **CSP (Task 3):** SEC-CSP-05 kept **DEFERRED** (DEFER-05) — no CSP origin subtraction at retirement.

**Notes:**
- This phase straddles a calendar gap. Sequence it as plan 1 = flip (criteria 1-2), then plan 2 = retirement (criteria 3-4) gated on the end of the window. If that is awkward to track, split retirement into its own phase.
- Research flag (`--research-phase`): the D-15 gluster edit procedure, the shared-file safety for `thinx_console`, and rollback ownership.
- CSP stays unchanged in the flip release. Any CSP subtraction (origins only Vue 2 needed) happens only after the window and follows the same 4-file lockstep. Broader CSP tightening (SEC-CSP-05) stays deferred (DEFER-05).
- Deployment flow: push `services/console` to `thinx-staging`, bump the parent submodule pointer, push the parent to `thinx-staging`; CircleCI builds and Swarmpit rolls out. Edge or nginx changes on the gluster side are manual `docker service update` only, never `restart.sh` or `docker stack deploy`.
- Vue 3 password-reset link host (deferred from Phase 3, 03-09 canary): `owner.js:548` builds the reset link from a single `app_config.public_url` and redirects `reset_console="vue"` to `/#/password-reset` on that host. Production has two hosts (`rtm.thinx.cloud` = legacy/API, `console.thinx.cloud` = Vue), so a `client:"vue"` reset currently points at the wrong host. When Vue 3 becomes the default, the vue reset-console redirect must target the Vue console host. The Vue 3 reset page itself is correct (`auth.js` sends `client:"vue"`).

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 1. Spikes, Parity Oracle & Dead-Code Cleanup | v2.0 | 13/13 | Complete    | 2026-12-03 |
| 2. Toolchain & Dark Delivery Skeleton | v2.0 | 4/4 | Complete    | 2026-12-09 |
| 3. Shell, Auth & UI Primitive Layer | v2.0 | 9/9 | Complete    | 2026-12-10 |
| 4. Pinia Stores & Ported Logic Tests | v2.0 | 6/6 | Complete    | 2026-12-11 |
| 5. Fleet Management Views | v2.0 | 10/10 | Complete    | 2026-12-12 |
| 6. History, Account, Transformers & Dashboard Views | v2.0 | 11/10 | Complete    | 2026-12-12 |
| 7. Parity Sweep & Hardening | v2.0 | 9/8 | Complete    | 2026-12-13 |
| 8. Cutover & Retirement | v2.0 | 0/4 | Planned | - |

## Backlog (not scheduled in v2.0)

- **v1.x candidates** (ADMIN-search, AUTH-04 signup, ADMIN-devcount, HIST-flags, OPS-swarmpull, OPS-builder-broken, CY-loginargs, AUTH-bearer-null): see `.planning/v1.x-backlog.md`. Out of scope for v2.0 (not parity work).
- **SEC-DEP-02 (carried from the superseded "v1.x Operational Hygiene" schedule):** two high-severity Dependabot alerts on `thinx-cloud/console` (#54 grunt < 1.5.3 / GHSA-rm36-94g8-835r, #52 grunt < 1.3.0 / GHSA-m5pj-vjjf-4m3h) sit in the vendored bundle `src/assets/global/plugins/jquery-validation-1.19.5/package.json`. Effective exposure is zero unless a build step ever runs grunt against it. Preferred fix: delete that vendored `package.json` (metadata only; the compiled JS/CSS is what loads). Acceptable: dismiss both alerts with the rationale "vendored asset; grunt not in services/console build path". Parent roll-up: `thinx-device-api/.planning/dep-triage.md` (Phase 10 / SEC-DEP-02 cross-project roll-up). It is not a v2.0 requirement and has no phase; schedule it with `/gsd-new-milestone` or `/gsd-quick` when wanted.

---

*Roadmap created: 2026-11-25 for milestone v2.0. Next: `/gsd-plan-phase 1` (with `--research-phase`).*
