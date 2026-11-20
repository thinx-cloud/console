# Vue 3.5 Migration — Design

**Date:** 2026-11-20
**Status:** Draft, pending approval
**Scope:** `services/console/vue` (the Vue console at `https://console.thinx.cloud/`)

---

## 1. Intent and why

The Vue console is the go-forward THiNX UI (the legacy AngularJS console at
`rtm.thinx.cloud` is under deprecation). It currently runs on **Vue 2.6.14**, which
has been **end-of-life since 31 Dec 2023** — no upstream security patches, and a
growing wall of dependencies that are frozen because they only support Vue 2.

The operator has split the work into two tracks:

- **Tactical (done separately):** keep the current Vue 2 app patchable — build-image
  CVE remediation (undici/libnotify/npm/Node 24 LTS). Not covered here.
- **Strategic (this document):** migrate the console to **Vue 3.5** so it sits on a
  supported framework with a modern, maintained dependency set and a modern build
  toolchain. This is the long-term target, not an emergency.

The driver is **longevity and supportability**, not a feature request. Success is a
console that is functionally at parity with today's, running entirely on Vue 3.5 +
maintained dependencies, with EOL/Vue-2-only packages eliminated.

## 1a. Operator decisions (resolved 2026-11-20)

- **D1 — Toolchain: Vite.** (Operator chose Vite over webpack despite the "latest webpack"
  phrasing.) The build moves to Vite 5+; `vue.config.js` is deleted and its derived logic
  relocated into the Vite config/build script (§6.8); `VUE_APP_*` is bridged to
  `import.meta.env` with stable arg names at the build boundary.
- **D2 — Freeze Vue 2 to security-only.** For the migration window the Vue 2 app takes
  **security/critical fixes only — no new features**. This fixes the parity target and
  keeps the Approach C strangler plan clean. (Enforced as a constraint, §3.)

## 2. Goals / non-goals / anti-goals

**Goals**
- App runs on Vue 3.5 (Composition API available; Options API still allowed).
- Every Vue-2-only dependency replaced with a maintained Vue-3 equivalent.
- Modern, maintained build toolchain; `--openssl-legacy-provider` and other legacy
  crutches gone.
- **Functional parity** with the current console — same views, same behavior, same
  API contract against `rtm.thinx.cloud/api`.
- Production stays shippable throughout (no long-lived unreleasable branch).
- Security posture improves: fewer runtime dependency CVEs than the Vue 2 tree.

**Non-goals**
- No redesign / restyling beyond what swapping Bootstrap 4 → 5 forces.
- No new features, no new views, no API changes.
- No TypeScript conversion of existing JS logic (allowed later, not required here).
- Not touching the legacy AngularJS console.

**Anti-goals (would make this a failure even if it "works")**
- A big-bang cutover that freezes production for weeks.
- Swapping the UI library in a way that silently changes behavior of forms, modals,
  validation, or tables (this console manages real devices, keys, and builds).
- Re-introducing an unmaintained dependency just because it was a drop-in.
- Losing the existing security hardening (CSP tests, Rollbar scrubbing, token
  redaction, CORS/CSRF posture).

## 3. Constraints

- **Parity is non-negotiable** — this is an operational console; regressions in
  device/key/build management are high-impact.
- **BootstrapVue must go entirely.** It has no Vue 3 release and uses Vue 2 internals,
  so it cannot run under `@vue/compat` either. ~400+ `b-*` component usages across
  templates (80 `b-button`, 44 `b-form-group`, 37 `b-alert`, 36 `b-form-input`,
  15 `b-modal`, …) must be ported.
- **Existing test + security scaffolding must survive:** Cypress specs, the `test:unit`
  CommonJS harness (~17 `tests/unit/*.cjs`), CSP tests (`test:csp*`), Rollbar scrubbing
  config in `main.js`, and the build-env security rules in AGENTS.md.
- **Build/deploy pipeline (corrected after review):** `vue/Dockerfile` is **multi-stage**.
  Stage 0 uses `thinxcloud/console-build-env:vue` as the builder base but then installs
  its **own Node via nvm, pinned to `NODE_VERSION="22.15"`**, and runs `yarn install
  --frozen-lockfile && yarn build && yarn test:csp:dist`. Stage 1 is **`nginx:1.31.3-alpine`**
  serving the static `dist/`. So: the console is **built on Node 22.15 LTS** (not the base
  image's Node, and not `server.js`), and **served by nginx** (`server.js`/express is unused
  in prod). CircleCI `thinx-staging` push is the production deploy. The new toolchain must
  slot into this multi-stage flow.
- **CSP lives in nginx `default.conf`, not the app.** It pins specific external origins
  (`cdnjs.cloudflare.com`, `d37gvrvc0wt4s1.cloudfront.net`, `*.crisp.chat`, rollbar,
  google-analytics, gravatar, github avatars) in `default-src`/`script-src`/`style-src`/
  `connect-src`. **Production bind-mounts a canonical CSP from gluster over this file**
  (Phase 25 SEC-CSP-04); `default.conf` is the in-image copy that `tests/security/csp.cjs`
  checks. Swapping chart/editor/calendar libs can change which CDN/connect origins are
  needed, so **`default.conf` AND the canonical gluster CSP are a parity surface** the plan
  must touch in lockstep.
- **Env var surface:** the app reads `VUE_APP_*` env vars injected at **build time**
  (baked via `--build-arg → ENV → webpack-inlined`; images are per-environment, not
  runtime-repointable except the CSP host). A toolchain change (Vite) renames this
  convention (`import.meta.env` / `VITE_*`) and **deletes `vue.config.js`**, which carries
  non-trivial derived logic that must be reproduced (see §6.8) — must be handled without
  breaking the deploy.
- Team capacity: single-maintainer cadence; favor a path that is reviewable in slices.
- **Vue 2 freeze (D2):** during the migration window the Vue 2 app is **security/critical
  fixes only, no new features** — so parity is a fixed target.

## 4. Current state (what exists, measured)

- **Framework:** Vue 2.6.14, Options API, global `Vue.mixin(layoutMixin)`.
- **Build:** `@vue/cli-service` 5 on **webpack 5** (already webpack 5, but vue-cli is in
  maintenance). `--openssl-legacy-provider` + `sass-loader@7` are legacy cruft.
- **State:** Vuex 3, ~15 modules under `src/store/` (`devices`, `auth`, `apikeys`,
  `buildlog`, `stats`, …). Store logic is mostly framework-agnostic JS + `store.$api`.
- **Routing:** vue-router 3, single `src/Routes.js`.
- **~41 `.vue` files** under `src/components`, `src/pages`, `App.vue`.
- **Non-framework logic that ports as-is:** `src/core/api` (ThinxApi), `src/utils/*`,
  most of `src/store/*` (Vuex→Pinia is mechanical), styles/assets.

**Vue-2-only dependency wall (must each be replaced):**

| Current (Vue 2) | Vue 3 target | Notes / risk |
|---|---|---|
| `bootstrap-vue` 2.21 + `bootstrap` 4 | `bootstrap-vue-next` + `bootstrap` 5 | **Largest cost.** API + class differences (BS4→5); validation/modal/table semantics differ. |
| `vuex` 3 | **Pinia** (preferred) or vuex 4 | ~15 modules; Pinia is the maintained default. |
| `vue-router` 3 | `vue-router` 4 | Mechanical; guard/API changes. |
| `vue-toasted` 1 (unmaintained) | `vue-toastification` (v3) or small custom | Notifications used app-wide. |
| `v-calendar` 1 | `v-calendar` 3 | API changed. |
| `vue-apexcharts` 1 + `apexcharts` 3 | `vue3-apexcharts` + apexcharts 4 | Wrapper swap. |
| `vue-chartjs` 3 + `chart.js` 2 | `vue-chartjs` 5 + `chart.js` 4 | Chart config changes. |
| `vue-codemirror` 4 + `codemirror` 5 | `vue-codemirror` 6 + `codemirror` 6 | CM6 is a rewrite; config differs. |
| `@amcharts/amcharts4` | `@amcharts/amcharts5` | amCharts 5 is a different API. |
| `vue-moment` + `moment` | `dayjs` or native `Intl` | Drop moment; replace filters. |
| `vue-rollbar` 1 | `@rollbar/vue` (Vue 3) | Preserve existing scrubbing/errorHandler config. |
| `@dansmaculotte/vue-crisp-chat` | maintained Crisp embed or direct SDK | Currently `disabled:true`; low urgency. |
| global `layoutMixin` | composable (`useLayout`) | `Vue.mixin` global pattern is discouraged in Vue 3. |

## 5. Approaches considered

### A. Incremental via `@vue/compat` (migration build)
Flip the app to the Vue 3 compat runtime, fix core-API deprecations, keep vue-cli,
migrate components piecemeal.
- **Pro:** Vue-team-recommended for core-API churn; smallest conceptual leap.
- **Con (decisive):** `@vue/compat` only smooths **Vue core** deprecations. It does
  **not** let Vue-2-only *plugins* run — and BootstrapVue is used in nearly every
  template. You cannot keep the app running while BootstrapVue is half-removed, so the
  UI-library swap is a coordinated big change no matter what. Compat buys little here
  and leaves you shipping a half-migrated app on a dead toolchain.

### B. Clean rebuild, big-bang cutover
New Vite + Vue 3 app, port everything, flip the deploy once when done.
- **Pro:** cleanest end state, no dual maintenance.
- **Con:** violates the "stays shippable" constraint — a long unreleasable branch, one
  high-risk cutover of an operational console. Rejected as the primary plan.

### C. Parallel rebuild with strangler cutover  ← **recommended**
Build the Vue 3.5 app **in the same repo** on a fresh Vite toolchain, reusing the
framework-agnostic logic (api/utils/store→Pinia). Port view-by-view. Keep the Vue 2
app shipping. Cut production over **once, when parity is verified** — optionally
route-group by route-group behind `server.js` if we want progressive exposure, but the
default is a single verified flip with the old app kept one release for rollback.
- **Pro:** production never freezes; work lands in reviewable slices; clean end state
  (no compat shims, no dead toolchain); the risky UI-library swap happens in the new
  app where it can be tested in isolation before cutover.
- **Con:** a transition period where both trees exist; shared logic must be kept in
  sync if the Vue 2 app keeps changing (mitigated by freezing Vue 2 to security-only
  during the migration window).

**Decision: Approach C.** It is the only one that satisfies both "latest framework +
toolchain" and "production stays shippable," given the BootstrapVue wall forces a
coordinated UI swap regardless.

## 6. Decided "how" (calls made in this design)

These are my calls as the author, flagged so they can be checked on review. The one I
most want confirmed is the toolchain (§6.1), because the request said "webpack."

1. **Toolchain — Vite 5+ (DECIDED, D1).** vue-cli is EOL; Vite is the Vue 3 maintained
   default (`create-vue`). `vue.config.js` is removed and its logic relocated (§6.8).
2. **UI library — `bootstrap-vue-next` + Bootstrap 5.** Keeps the Bootstrap design
   language (least visual churn vs. switching to PrimeVue/Vuetify/Element), and is the
   closest migration path for existing `b-*` markup. Accept that BS4→5 class/behavior
   differences require a deliberate pass, not find-replace.
3. **State — Pinia.** Maintained default; Vuex modules convert mechanically. (Vuex 4 is
   the lower-effort fallback if we want to minimize store churn in v1.)
4. **Router — vue-router 4.**
5. **Charts/editor/calendar/dates:** per the table in §4 (amCharts 5, chart.js 4 +
   vue-chartjs 5, apexcharts 4 + vue3-apexcharts, v-calendar 3, codemirror 6 +
   vue-codemirror 6, dayjs).
6. **Error reporting:** `@rollbar/vue`, carrying over the existing scrub fields,
   `scrubTelemetryInputs`, and `errorHandler` wiring verbatim (security-relevant).
7. **Global mixin → composable.** Replace `Vue.mixin(layoutMixin)` with a `useLayout`
   composable (or `app.config.globalProperties` only where a true global is needed).
8. **Env vars + `vue.config.js` logic (expanded after review):** map `VUE_APP_*` → Vite's
   `import.meta.env` with a shim so the Dockerfile build-arg injection keeps working.
   **Keeping the `VUE_APP_*`/ARG names stable at the build boundary is my call** (a rename
   would force a CircleCI + Dockerfile change in lockstep; not worth it). When
   `vue.config.js` disappears under Vite, three pieces of derived logic it holds **must be
   reproduced in the Vite config or build script**, or prod breaks silently:
   (a) **build-hash precedence** `VUE_APP_BUILD_HASH → CIRCLE_SHA1 → git short`, cut to 7
   chars (footer + Rollbar `code_version`);
   (b) **`ENVIRONMENT → VUE_APP_ENVIRONMENT` re-export** — required because the Dockerfile
   pins `NODE_ENV=development` for the whole build, so without this every Rollbar item is
   mislabeled `development`;
   (c) **`VUE_APP_BUILD_YEAR`** (footer copyright range).
   The CircleCI side lives outside this repo dir; the plan must confirm the exact build-args
   CI passes before assuming the shim is sufficient.
9. **Tests:** Cypress specs ported (Cypress 9 → current); the `tests/unit/*.cjs`
   harness and `test:csp*` kept working against the new build output; parity asserted by
   the existing device-list/device-settings/login unit specs before cutover.
10. **Repo layout:** new app built alongside the current one (e.g. a `vue/` rework on a
    long-lived feature branch, or a sibling dir) — exact placement decided in the plan.

## 7. What's left to the builder (the plan)

Out of scope for this design; to be settled in `superpowers:writing-plans`:

- Exact repo layout and branch strategy for the parallel app.
- Phase/slice breakdown and ordering (suggested: toolchain+shell+auth+layout first,
  then store→Pinia, then view groups by risk — login/devices/keys/builds/stats/admin —
  then charts/editor, then cutover).
- Per-view parity checklist and how parity is verified (Cypress + unit specs).
- Cutover mechanics in **nginx `default.conf`** (single flip vs. route-group strangler via
  the `location` blocks) and the rollback window — *not* `server.js`.
- **Early-plan verification (do first, before sizing the UI slice):** pin a specific
  `bootstrap-vue-next` version and confirm it ships working equivalents for the load-bearing
  components here — `b-modal`, form validation (`b-form-group`/`b-form-input` states),
  tables, breadcrumbs — rather than assuming drop-in parity. bootstrap-vue-next has
  historically lagged on completeness; if any must be hand-built, the estimate and slice
  ordering shift materially. This is the item most likely to blow the plan if guessed.
- Whether Vuex→Pinia happens in one pass or module-by-module behind an adapter.
- Crisp chat: re-enable decision (currently disabled for GDPR) — defer.

## 8. Risks

- **UI-library swap is the real cost**, not Vue core. BS4→5 + bootstrap-vue-next
  behavior differences (form validation, modals, tables, breadcrumbs) are where
  regressions hide. Mitigation: port forms/modals view-by-view with the parity specs.
- **Dual-tree drift** during the window. Mitigation: freeze Vue 2 app to security-only.
- **amCharts 5 / codemirror 6** are rewrites, not upgrades — isolate and budget them.
- **Env-var/deploy contract** break is a silent-prod-breakage risk. Mitigation: keep
  the `VUE_APP_*` names at the build boundary; verify a staging build end-to-end.
- **Security scaffolding regression** (CSP, Rollbar scrubbing, token redaction).
  Mitigation: these are listed as parity items, not "nice to have."

---

### Appendix — measured inputs (2026-11-20)
- 41 `.vue` files; ~15 Vuex store modules; single `Routes.js`; global layout mixin.
- `b-*` usage (top): button 80, form-group 44, alert 37, form-input 36,
  list-group-item 29, card 19, modal 15, form-checkbox 14, input-group 13,
  breadcrumb(-item) 24, form 10, tab 7, badge 7, tooltip 6, spinner 5.
- Current build: `@vue/cli-service` 5 / webpack 5 / sass-loader 7 /
  `NODE_OPTIONS=--openssl-legacy-provider`.
