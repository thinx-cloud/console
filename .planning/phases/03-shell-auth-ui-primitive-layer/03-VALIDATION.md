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
| 03-01-T1 | 03-01 | 1 | AUTH-01 | T-03-SC | `--ignore-scripts`, exact pins, legitimacy gate; SUS pkgs not installed | checkpoint + node | `cd vue/next && yarn install --frozen-lockfile --ignore-scripts && node tests/unit/pins.cjs` | pins.cjs (extend) | ⬜ pending |
| 03-01-T2 | 03-01 | 1 | AUTH-01 | T-03-01 | Strict byte-equality copies + env-object tripwire + completeness | node | `cd vue/next && node tests/contract/drift-guard.cjs --selftest && node tests/contract/drift-guard.cjs && yarn test:src` | Wave 1 (drift-guard.cjs) | ⬜ pending |
| 03-01-T3 | 03-01 | 1 | AUTH-01 | — | Kebab `<b-*>` resolver wired (no per-file imports) | node + build | `cd vue/next && node tests/unit/vite-config.mjs && yarn build` | vite-config.mjs (extend) | ⬜ pending |
| 03-02-T1 | 03-02 | 2 | AUTH-01, AUTH-03 | T-03-02 | env.js sole reader, named reads; pure hostnames | node | `cd vue/next && node tests/unit/hostnames.mjs && test -z "$(grep -rln 'import.meta.env' vue/next/src | grep -v 'vue/next/src/env.js')"` | Wave 1 (hostnames.mjs) | ⬜ pending |
| 03-02-T2 | 03-02 | 2 | AUTH-03 | T-03-03 | Decode-only JWT, never logs token | node | `cd vue/next && node tests/unit/jwt.mjs` | Wave 1 (jwt.mjs) | ⬜ pending |
| 03-02-T3 | 03-02 | 2 | AUTH-04 (SC1 infra) | — | Dedicated CI stage (not test_vue_next); warn hook reused | node (esm load) | `node --input-type=module -e "import('./vue/next/cypress.config.js').then(m=>process.exit(m&&m.default?0:1)).catch(()=>process.exit(1))"` | Wave 1 (cypress.config.js) | ⬜ pending |
| 03-03-T1 | 03-03 | 3 | AUTH-02, AUTH-03 | T-03-04, T-03-05, T-03-06 | Memory-only token, two-POST contract, admin fail-closed | cypress + node | `cd vue/next && node tests/unit/boot-contract.mjs && yarn build && bash scripts/run-oracle.sh session` | Wave 1 (boot-contract.mjs, session.spec.js) | ⬜ pending |
| 03-03-T2 | 03-03 | 3 | AUTH-03 | T-03-06 | profile `{}` sentinel; network-error-only throw | node | `cd vue/next && yarn test:unit` | Wave 1 (store logic spec) | ⬜ pending |
| 03-03-T3 | 03-03 | 3 | OBS-01 | T-03-07 | Verbatim token guard, 8 scrubFields appended, disabled→null | node | `cd vue/next && node tests/unit/rollbar-config.mjs && yarn build` | Wave 1 (rollbar-config.mjs) | ⬜ pending |
| 03-04-T1 | 03-04 | 4 | UI-04 | T-03-08 | BS4 value pins recorded; cascade order; no plain-CSS hoist | node | `cd vue/next && node scripts/bs-var-diff.cjs >/dev/null && grep -q 'bootstrap-vue-next/src/styles/styles.scss' src/styles/theme.scss` | Wave 1 (bs-var-diff.cjs) | ⬜ pending |
| 03-04-T2 | 03-04 | 4 | UI-04 | T-03-08 | Gate asserts compiled CSS, not exit code; zero non-silenced warnings | node | `cd vue/next && node tests/unit/theme-compile.mjs && node tests/unit/vite-config.mjs && yarn build && yarn test:contract` | Wave 1 (theme-compile.mjs) | ⬜ pending |
| 03-05-T1 | 03-05 | 5 | UI-01, UI-02 | T-03-10 | Slot buttons, single-flight, cached controllers; 0 leaked nodes | cypress | `cd vue/next && yarn build && bash scripts/run-oracle.sh confirm notify` | Wave 1 (confirm/notify specs, harness) | ⬜ pending |
| 03-05-T2 | 03-05 | 5 | UI-01 | T-03-10 | AppModal lazy/unmount-lazy, @ok preventDefault, showModal/hideModal | cypress | `cd vue/next && bash scripts/run-oracle.sh confirm notify app-modal` | Wave 1 (app-modal.spec.js) | ⬜ pending |
| 03-05-T3 | 03-05 | 5 | OBS-01 | T-03-09 | 15 sentinels scrubbed, 3 near-misses kept, negative control leaks | cypress | `cd vue/next && bash scripts/run-oracle.sh rollbar-redaction` | Wave 1 (rollbar-redaction.spec.js) | ⬜ pending |
| 03-06-T1 | 03-06 | 6 | UI-03 | — | change emits value not Event; dismissed re-emit; id-vs-index | cypress | `cd vue/next && bash scripts/run-oracle.sh wrappers` | Wave 1 (wrappers.spec.js) | ⬜ pending |
| 03-06-T2 | 03-06 | 6 | UI-03 | T-03-11 | @dismissed narrowed to b-alert/b-modal; frozen-tree parity-fix trailer | node | `cd vue && node scripts/check-vue2-constructs.cjs --selftest` | check-vue2-constructs.cjs (narrow) | ⬜ pending |
| 03-08-T1 | 03-08 | 7 | AUTH-05 | T-03-14 | Footer env via env.js + validators + rel=noopener; leak-free listener | node + build | `cd vue/next && yarn build && test -z "$(grep -rln 'import.meta.env' vue/next/src/components)"` | Wave 1 (Layout/AppFooter/Widget/Loader) | ⬜ pending |
| 03-08-T2 | 03-08 | 7 | AUTH-05 | T-03-14 | ADMIN nav fails closed on `{}`/non-admin (`admin === true`) | cypress | `cd vue/next && bash scripts/run-oracle.sh shell` | Wave 1 (shell.spec.js) | ⬜ pending |
| 03-07-T1 | 03-07 | 8 | AUTH-04 | T-03-13 | ref-read inputs; rel=noopener; frozen strings; catch-all→Error | cypress | `cd vue/next && bash scripts/run-oracle.sh login shell-routes` | Wave 1 (shell-routes.spec.js); frozen login.spec.js | ⬜ pending |
| 03-07-T2 | 03-07 | 8 | AUTH-04, AUTH-03 | T-03-12 | same-origin OAuth return, forced XSRF re-prime; consent gate | cypress | `cd vue/next && bash scripts/run-oracle.sh oauth-return auth-extras && CYPRESS_grep="logged-out hard load" bash scripts/run-oracle.sh deep-link` | frozen oauth-return/auth-extras/deep-link | ⬜ pending |
| 03-09-T1 | 03-09 | 8 | AUTH-05 | T-03-15 | `placement="bottom-end"`; one profile fetch/mount; reactive name/avatar; failed fetch swallowed; Notifications caps at 10 + Loading/empty states; row-click opens BuildLogDialog | cypress + build | `cd vue/next && yarn build && bash scripts/run-oracle.sh header` | Wave 1 (header.spec.js, Header/Notifications/buildlog/BuildLogDialog/IconButton) | ⬜ pending |
| 03-09-T2 | 03-09 | 8 | AUTH-05 | T-03-15 | beforeUnmount clears interval; exit() resets profile `{}` once | cypress (fake timers) | `cd vue/next && bash scripts/run-oracle.sh impersonation` | Wave 1 (impersonation.spec.js) | ⬜ pending |
| 03-09-T3 | 03-09 | 8 | AUTH-04 | — | Live OAuth + reset through canary cookie; no prod default change | manual (operator) | n/a — operator canary walk at verify time (D3-15) | n/a | ⬜ pending |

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
