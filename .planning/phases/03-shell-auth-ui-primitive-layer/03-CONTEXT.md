<domain>
# Phase 3: Shell, Auth & UI Primitive Layer — Context

**Domain:** Port the Vue 2 application shell, authentication/session layer, framework-agnostic core, and the shared UI primitive layer (modal/toast/alert/tabs/checkbox wrappers + Bootstrap 5.3 theme) into the `vue/next/` Vue 3 app, at behavioral parity with Vue 2, running dark behind the canary cookie. This gives every later page-porting phase (5–7) a tested shell + primitive layer to build on.

**Governing principle:** This is a **parity port**, not a redesign. The "what" is locked by REQUIREMENTS (AUTH-01..05, UI-01..04, OBS-01) and the ROADMAP's 5 success criteria. There are no look/feel choices — match Vue 2 behavior and appearance exactly. Discussion was limited to how to structure and de-risk the work.
</domain>

<decisions>
## D3-01 — One phase, planned as internal waves
Keep Phase 3 whole; `plan-phase` sequences it as waves, the ROADMAP's suggested split:
  1. core/router/early stores (auth, profile, layout) / Rollbar plugin
  2. BS5.3 theme port / `<BApp>` / UI primitives (modal, toast, alert, tabs, checkbox wrappers)
  3. auth pages + app shell (Layout/Header/Sidebar/Footer/ImpersonationBanner)
Split into separate 3a/3b phases **only** if plan-phase shows it is too large. (Operator decision, 2026-12-09.)

## D3-02 — Full research + UI-SPEC before planning
Run **gsd-phase-researcher** for the ROADMAP-flagged hard designs, then **gsd-ui-phase** (UI-SPEC) before `plan-phase`:
  - `useConfirm()` / `app.runWithContext()` design — `useModal()` throws outside `setup()`; `create()` needs `<BApp>` mounted; the root that renders `<BApp>` cannot call the composables; must work from `beforeRouteLeave`.
  - BS5.3 theme port **variable-by-variable** via an allowlist codemod (never a blind regex — `mr-xs`-style classes are theme utilities); `$theme-colors` MUST include `default` so `variant="default"` renders; audit `awesome-bootstrap-checkbox` against BS5 `.form-check`.
  - Pinia + router init order with `isReady()`.
  - UI-SPEC covers the modal/toast/alert/tabs/checkbox wrapper contracts + the theme contract. (Operator decision, 2026-12-09.)

## D3-03 — Parity + frozen-core drift-guard (AUTH-01, AUTH-03)
The framework-agnostic core (`core/api.js`, `utils/*`, `config.js`) is **copied** into `vue/next` and held byte-identical to the frozen Vue 2 copies by a CI drift-guard. The ONE allowed divergence: `process.env.*` reads inside the copied core route through `src/env.js` (Phase-2 chokepoint) — `plan-phase` decides exactly how the drift-guard normalizes that single difference. Session/CSRF behavior at parity: memory-only tokens, cookie re-hydrate on reload, XSRF prime+retry, the single `clearSession` chokepoint, profile reset on identity switch, admin guard fails closed.

## D3-04 — Convert only the shell's stores now (STATE-01 first slice)
Convert `auth`, `profile`, `layout` to Pinia options-style here with the mechanical Vuex→Pinia mapping; **Phase 4 owns the remaining 11 modules**. No store rewrites, no adapter.

## D3-05 — Router (AUTH-02)
`createWebHashHistory()`, guards ported verbatim, a single exported `PUBLIC_PATHS`, the `/:pathMatch(.*)*` catch-all (also closes TOOL-06's deferred catch-all check), `isReady()`-gated boot. Deep links `/#/oauth-return`, `/#/password-reset` must work.

## D3-06 — Lifecycle + wrapper layer absorbs Vue3/BS5 drift (AUTH-05, UI-03)
`beforeDestroy`→`beforeUnmount` for the impersonation countdown timer (no leaked timer; stops on unmount). The wrapper layer — not each page — absorbs: `AppModal` defaults `lazy unmount-lazy` + `@dismissed`, `b-tabs` `v-model` id-vs-index drift, checkbox `@change` native Event drift.

## D3-07 — Hand-written Rollbar plugin (OBS-01)
Plain `rollbar` 4.x, Vue 3 plugin: sets `app.config.errorHandler`, provides `$rollbar`. Carry over **verbatim**: token guard `/^[0-9a-f]{32,}$/i` (never length-pinned), the 8-entry `scrubFields`, `scrubTelemetryInputs`, capture flags, `payload.environment`/`code_version`, `source_map_enabled:false`. Proven by SPIKE-02's redaction test.

## D3-08 — Dark; Vue 2 stays frozen
All Phase 3 work is in `vue/next/` and reaches users only via the `thx_console=next` canary cookie (dark). The Vue 2 tree stays frozen (freeze guard). The AUTH-04 **canary walk of OAuth + password-reset on the real URL** is a validation step at execute/verify time — surface to the operator (it exercises live OAuth/reset through the canary cookie; no production default change).
</decisions>

<open_items>
For research / plan-phase to resolve (not user decisions):
- **UI-01 call-site count:** REQUIREMENTS says 41 modal call sites; a quick scout found ~9 files with `$bvModal`/`msgBoxConfirm` under `vue/src`. Reconcile — likely counts individual call sites plus the `utils/confirmDialog.js` / `utils/confirmLeave.js` wrappers. Researcher enumerates exact sites.
- **Auth page components:** `login`/`oauth-return`/`password-reset`/`error` views are NOT under `vue/src/views`; locate their actual paths (likely `vue/src/components/` or a pages dir).
- **env.js drift normalization:** how the AUTH-01 drift-guard treats the one `process.env`→`src/env.js` difference in copied core.
</open_items>

<canonical_refs>
- `.planning/ROADMAP.md` — Phase 3 section (goal, 5 success criteria, Notes/research flags). MUST read before planning.
- `.planning/REQUIREMENTS.md` — AUTH-01..05, UI-01..04, OBS-01.
- `.planning/phases/02-toolchain-dark-delivery-skeleton/02-CONTEXT.md` — carried Phase-2 decisions (env.js chokepoint D-09, dark delivery, pins D-01).
- `.planning/phases/01-spikes-parity-oracle-dead-code-cleanup-on-vue-2/` — SPIKE-02 (Rollbar redaction) findings for OBS-01.
- Vue 2 parity source (frozen): `vue/src/core/api.js`, `vue/src/config.js`, `vue/src/utils/*`, `vue/src/store/{auth,profile,layout,...}.js`, `vue/src/components/{Layout,Header,Sidebar,Footer,ImpersonationBanner}`, `vue/src/styles/*.scss`.
- Phase-2 Vue 3 foundation: `vue/next/src/{main.js,App.vue,router.js,env.js,stores/build.js}`, `vue/next/vite.config.js`.
- `AGENTS.md` (parent) — deploy flow; note: a NEW console hostname would need `CORS_ALLOWED_ORIGINS` — N/A here (dark canary on the same host).
</canonical_refs>

<code_context>
**Reusable assets (scouted 2026-12-09):**
- **Shell components** (`vue/src/components/`): `Layout`, `Header`, `Sidebar`, `AppFooter`, `ImpersonationBanner` — port to Vue 3 SFCs at parity.
- **Core/auth** (`vue/src/core/`): `api.js` (+ `screenHelper.js`); `vue/src/config.js`; `vue/src/utils/*` incl. `confirmDialog.js`, `confirmLeave.js`, `cookies.js`, `avatar.js` — copied under the drift-guard.
- **Stores** (`vue/src/store/`): 14 Vuex modules + `index.js` + framework-agnostic helpers `auth-storage.js`, `logPaging.js` (copied as-is). Convert `auth`/`profile`/`layout` now.
- **UI call sites:** `$bvModal`/`msgBoxConfirm` ~9 files; `$toasted` 4 files — reconcile exact counts in research.
- **Theme:** `vue/src/styles/_variables.scss`, `_mixins.scss`, `_overrides.scss`, `_general.scss`, `_utils.scss`, + page-specific partials — ported variable-by-variable (UI-04).
- **Phase-2 gates the new code must keep green:** `vue/next/tests/*` (check-vue2-constructs, source-contract, csp), the build-env parity oracle, the dual-dist Dockerfile.
- **New pattern to build:** the AUTH-01 CI drift-guard comparing copied core/utils/config against the frozen Vue 2 copies.
</code_context>

<deferred>
- Live production default flip (serve Vue 3 by default) — Phase 8, not here.
- Remaining 11 Pinia store conversions — Phase 4 (STATE-01 completion).
- Page ports (fleet, history, account, dashboard, transformers) — Phases 5–7.
</deferred>

<research_resolved_decisions>
## Research-Resolved Decisions (2026-12-09, operator-confirmed after 03-RESEARCH.md)

These resolve the researcher's Q1–Q7 and adopt its corrections. They BIND the planner alongside D3-01..D3-08.

- **D3-09 (Q1 — SC1/deep-link):** Satisfy success criterion 1 via an **external `@cypress/grep` title filter on a Vue-3 wrapper Cypress config**; the 6 cross-phase `deep-link` tests needing Phase 5-6 pages are tagged `[ASSUMED]` and complete in Phases 5-6. The frozen `.cjs`/Cypress specs are NOT edited. Preserve the observable boot contract (two `/session/token` POSTs on logged-out cold load; mount then `await router.isReady()` in `App.created`; one profile read per Layout mount).
- **D3-10 (Q2 — Header scope):** PULL the `buildlog` store, `BuildLogDialog`, and `IconButton` forward into Phase 3. `BuildLogDialog` is the first real `AppModal` consumer (proves the primitive end-to-end).
- **D3-11 (Q3 — freeze gate):** Narrow the Phase-1 construct gate so `@dismissed` is allowed on the new Vue 3 wrappers. This edits the FROZEN Vue 2 tree, so that commit MUST carry a `Vue2-Freeze: parity-fix` trailer.
- **D3-12 (Q5 — theme parity):** PIN the BS4.6.2 values for the drifted theme variables (the researcher's variable-pin list) for exact Vue 2 parity. Do not accept BS5.3 defaults where they drift (underlined links, table text/bg, checkbox borders, `$info` cyan-vs-teal, z-index shifts).
- **D3-13 (Q4):** DROP `glyphicons-halflings` (unused, SUS no-repository) — a deliberate UI-SPEC deviation.
- **D3-14 (Q6):** The Vue-3 Cypress oracle runs in a **dedicated CI stage**, NOT `test_vue_next` (which installs `--ignore-scripts`, so no Cypress binary). Planner designs the job.
- **D3-15 (Q7):** The AUTH-04 OAuth + password-reset canary walk on the real URL is a MANUAL operator step at verify time.

**Research corrections the planner MUST honor (from 03-RESEARCH.md — supersede the UI-SPEC where they conflict):**
- `useConfirm()`/C1: the UI-SPEC's VNode `okTitle`/`cancelTitle` hook does NOT work. Use **custom footer slot buttons** (functional components calling `scope.ok`/`scope.cancel`), `focus: '.confirm-cancel-btn'` selectors, a module-level single-flight flag, and `app.runWithContext(() => useModal())` cached once after `createBootstrap()`.
- AUTH-01 drift-guard: there is **no** `process.env` in the copied files (`core/api.js`, `config.js`, pure `utils/*`) — use **strict byte-equality** with an empty normalizer list and a tripwire if any guarded copy ever contains `process.env`/`import.meta.env`. Do NOT copy `utils/confirmDialog.js`/`confirmLeave.js` (Vue-2-bound) or `core/screenHelper.js` (orphan). Run the guard in `test:unit` (the Docker stage has no `vue/src`).
- Theme compile: compile `bootstrap-vue-next/src/styles/styles.scss` in cascade order (Bootstrap → BVN → theme), add the BS4-compat shims (`theme-color()`, `hover-focus`/`bg-variant`/`text-emphasis-variant` mixins, `$form-check-input-gutter`, quoted `"gray"` key), restore BS4 breakpoint boundaries with `bs4-`-compat helpers (8 token edits), silence BS5.3's 5 deprecation categories and assert zero others, and gate on **compiled-CSS assertions**, not the exit code. Leave the dead `.input-group-addon` rules dead.
- Pin **`sass@1.108.2`** (newest 1.109.0 is inside the 14-day rule). Replace `vue-jwt-decode` with a ~10-line `atob` helper. `<b-nav-item-dropdown right>` is a no-op → use `placement="bottom-end"`.
</research_resolved_decisions>
