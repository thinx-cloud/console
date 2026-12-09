---
phase: "03"
slug: "shell-auth-ui-primitive-layer"
# status lifecycle: draft (seeded by plan-phase) → validated (set by validate-phase §6)
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-12-09"
---

# Phase 03 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Seeded from 03-RESEARCH.md § Validation Architecture; the planner fills the Per-Task Verification Map.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (unit/logic + drift-guard + theme compiled-CSS assertions) · Vue-3 Cypress wrapper config (ported specs via `@cypress/grep`) |
| **Config file** | `vue/next/` — Wave 0 adds Vitest, the Cypress wrapper config, `sass@1.108.2`, `unplugin-vue-components`, `@cypress/grep` |
| **Quick run command** | `cd vue/next && yarn test:unit` |
| **Full suite command** | `cd vue/next && yarn test:unit && yarn test:contract` (+ the dedicated Cypress stage, D3-14) |
| **Estimated runtime** | ~30–60s unit; Cypress specs separate |

---

## Sampling Rate

- **After every task commit:** `cd vue/next && yarn test:unit`
- **After every plan wave:** full suite + the wave's Cypress specs
- **Before `/gsd-verify-work`:** full suite green; drift-guard green; theme CSS assertions green
- **Max feedback latency:** ~60s (unit); Cypress out-of-band

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| (planner fills) | | | | | | | | | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Key success-criterion → proof mapping (from 03-RESEARCH.md)

- **SC1 (auth flows):** `login` test 1 + `auth-extras` (AUTH-03) run on Vue 3 via the `@cypress/grep` wrapper (D3-09); the 6 cross-phase `deep-link` tests tagged `[ASSUMED]`, deferred to Phases 5-6; frozen specs still green on Vue 2. Boot contract: two `/session/token` POSTs on logged-out cold load, `await router.isReady()` in `App.created`, one profile read per Layout mount.
- **SC2 (session/CSRF parity + drift-guard):** strict byte-equality drift-guard (empty normalizer + `process.env`/`import.meta.env` tripwire) over copied `core/api.js`, `config.js`, pure `utils/*`, in `test:unit`. `clearSession` chokepoint + admin-fails-closed logic specs.
- **SC3 (shell renders in BS5.3 theme):** theme compiled-CSS assertions (BS4 value pins, `variant="default"` renders, breakpoint boundaries restored); impersonation countdown timer-leak test (interval cleared in `beforeUnmount`, single fire at 00:00).
- **SC4 (useConfirm/notify + wrappers):** `useConfirm()` outcome table (OK→true; Esc/backdrop/X/throw/second-call→false; 0 leftover `.modal`; 0 `[Vue warn]`); `notify()` 10s/2s; alert/tabs/checkbox wrapper contract tests.
- **SC5 (Rollbar):** SPIKE-02 redaction test — token guard `/^[0-9a-f]{32,}$/i`, 8-entry `scrubFields`, `scrubTelemetryInputs`, capture flags, `environment`/`code_version`, `source_map_enabled:false`.

---

## Wave 0 Requirements

- [ ] Add to `vue/next`: `sass@1.108.2`, `unplugin-vue-components`, Vitest, `@cypress/grep`, the Vue-3 Cypress wrapper config
- [ ] Copy assets into `vue/next/public`: Login logo (`/assets/thinx/img/logo_white_200.png`), default avatar
- [ ] Drift-guard harness (`test:unit`) + manifest of byte-frozen copies

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| OAuth + password-reset canary on the real URL | AUTH-04 | Live third-party OAuth + email reset through the `thx_console=next` canary cookie; cannot be stubbed in CI | Operator walks login→OAuth-return and request→reset on `console.thinx.cloud` with the canary cookie set, at verify time (D3-15) |
| Theme visual parity vs Vue 2 | UI-04 | Screenshot parity not taken in research; compiled-CSS assertions cover structure, not pixels | Screenshot the ported shell/auth surfaces at 767/768/991/992px against the Vue 2 build; compare |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 60s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
