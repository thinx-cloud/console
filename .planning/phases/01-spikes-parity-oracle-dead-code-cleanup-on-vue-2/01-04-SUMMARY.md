---
phase: 01-spikes-parity-oracle-dead-code-cleanup-on-vue-2
plan: 04
subsystem: infra
tags: [spike-01, spike-02, bootstrap-vue-next, rollbar, cypress, redaction, vue3-prep]
requires: [01-03]
provides:
  - "01-SPIKES.md: SPIKE-01 verdict GO (bootstrap-vue-next 1.2.4 completeness, modal/toast/kebab layer) with per-component presence and four port findings"
  - "01-SPIKES.md: SPIKE-02 verdict GO (Rollbar 4.x redaction parity), pin rollbar@4.2.1 for OBS-01"
affects: [phase-2, phase-3, phase-7]
tech-stack:
  added: []
  patterns: ["throwaway spikes in CI-image containers with docker volumes, only the verdict file committed"]
key-files:
  created: []
  modified:
    - .planning/phases/01-spikes-parity-oracle-dead-code-cleanup-on-vue-2/01-SPIKES.md
key-decisions:
  - "SPIKE-01 GO: app.use(createBootstrap()) plus <BApp> plus app.runWithContext(() => useModal()) works from a router guard with zero [Vue warn]; 38 of 40 kebab tags resolve with no PascalCase codemod."
  - "useModal().hide(trigger, id): port $bvModal.hide('x') as hide(undefined, 'x'); show(id)/hide(undefined, id) work only for create({id}) modals, declarative <b-modal id> needs get(id).show()/hide() or v-model (exposed id is a ref compared with ===)."
  - "SPIKE-02 GO: rollbar 4.2.0, 4.2.1 and 2.26.5 redact all 15 sentinels identically under the verbatim main.js options and all leak under the negative control; adopt rollbar@4.2.1 exact for OBS-01."
status: complete
requirements-completed: [SPIKE-01, SPIKE-02]
estimate:
  tokens: 60000
actuals:
  tokens: 5500
  tasks: 4
  commits: 3
plan_head_before: a8fa67c5ae589ae5a3e29326870cc3d03a56f6ec
plan_head_after: 307616f722bc841ccfe2abc1075dcfbc36f13708
duration: "~1h 20m (continuation after the Task 1 gate)"
completed: 2026-12-02
---

# Phase 1 Plan 04: SPIKE-01 / SPIKE-02 Summary

`01-SPIKES.md` now carries two more measured, browser-run verdicts. SPIKE-01 is GO: `bootstrap-vue-next@1.2.4` ports the modal/confirm/toast layer and the kebab tags cleanly, with four concrete port rules (one of them, declarative-modal show/hide by id, is a silent no-op in 1.2.4 and was not in the research). SPIKE-02 is GO: Rollbar 4.x redacts exactly like 2.26.5 under the app's verbatim options, the negative control leaks, and the OBS-01 pin is `rollbar@4.2.1`. No repo code changed; only `01-SPIKES.md`.

## Tasks

| Task | Name | Result | Commit |
|------|------|--------|--------|
| 1 | cypress@16.3.0 package-legitimacy gate (blocking-human) | APPROVED by the operator (16.3.0 is the intended pin, official cypress-io release, postinstall binary download allowed in scratch); gate only, no commit | n/a |
| 2 (tracer) | SPIKE-01 thin slice: useModal from a router guard via runWithContext | GREEN: guard opens the dialog, cancel stays, OK navigates, `useModal()` called once, kebab `<b-button>` resolves, `[Vue warn]` 0 | `ebc49cc` |
| 3 | SPIKE-01 full assertions and verdict | `SPIKE-01 verdict: GO`; 11 of 11 Cypress tests green over 4 runs; per-component presence list; `hide(trigger, id)` order and declarative-modal finding | `e5fc2ad` |
| 4 | SPIKE-02 Rollbar 4.2.0 / 4.2.1 redaction | `SPIKE-02 verdict: GO`, pin `rollbar@4.2.1`; negative control leaks 15 of 15; parity on 2.26.5 | `307616f` |

Tracer gate (task 2): the slice passed end to end (verify printed `SPIKE01_SLICE_RECORDED`; human-verify mode is end-of-phase and the verify is automated, so it was re-run rather than stopping). Expansion proceeded.

## Key results

- **SPIKE-01** (Cypress 16.3.0, Electron 150, CI image Node v24.22.3): 38 of 40 kebab tags resolve; `b-input-group-append` (5) and `b-input-group-prepend` (1) warn and render as raw elements; OK resolves true and Esc, backdrop, X, Enter-on-Keep-editing resolve false; no duplicate ids after 5 cycles; toast `modelValue: 2000` auto-hides (A8 confirmed); BApp-only without `createBootstrap()` throws `useModal() must be called within setup()...`. Present and exercised: `BFormTags`, `BFormFile`, `BTabs`/`BTab` (`v-model:index`), `BDropdown` + `BDropdownItem`/`BDropdownItemButton` slots, `BCollapse`, `v-b-tooltip` directive.
- **Port findings:** (1) `hide('m-a')` hides the top modal; port as `hide(undefined, 'm-a')`. (2) `show(id)`/`hide(undefined, id)` work only for `create({ id })` modals; for the 15 declarative `<b-modal id>` tags use `useModal().get(id).show()/hide()` or `v-model`. (3) A toast node stays in the DOM after auto-hide until `destroy()`; wrap in `try { await ctl.show() } finally { await ctl.destroy() }`. (4) Confirm template: cached `app.runWithContext(() => useModal())`, `create({ focus: 'cancel', lazy, unmountLazy })`, `ok === true`, `destroy()` in `finally`.
- **Peers:** `@vueuse/integrations` and `focus-trap` (optional peers) are not needed; the suite and `vite build` pass without them.
- **SPIKE-02:** 15 sentinels (8 scrubFields keys, nested, capital-T `Token`, typed input, two `?token=` queries) all redacted to `********` (27 markers) on 4.2.0, 4.2.1 and 2.26.5; near-miss keys `access_token_x`, `token_x`, `x_token` are not scrubbed; negative control (`scrubFields: []`, `scrubTelemetryInputs: false`) leaks 15 of 15 on all three; the bundle resolves `src/browser/*` (13 files, 0 `src/server`); 4.2.0 and 4.2.1 differ only by the `version` constant; 4.x adds about 4.5 kB (1.9 kB gzip) over 2.26.5.
- **Pin changes versus research, to feed back before Phase 2 planning:** `rollbar` 4.2.1 instead of STACK's 4.2.0. No change for `bootstrap-vue-next` (1.2.4 stays the newest eligible; 1.2.5/1.3.0/1.4.0 are inside the 14-day window) or `cypress` (16.3.0). Newly eligible patch versions: vite 8.3.8, plugin-vue 6.0.11, bootstrap 5.3.9, vue-router 4.6.5. The 14-day cutoff was re-checked at run time (2026-11-18); the research pin table stays valid until 2026-12-14.

## Deviations from Plan

### Auto-fixed Issues

None in repo code (no repo code changed). Scratch-only test-harness fixes during the runs, none affecting a verdict:

- Cypress 16 removed `Cypress.env()`; the SPIKE-02 spec reads the version with `Cypress.expose()` and `--expose RB=<n>`.
- Cypress config had to be ESM because the scratch `package.json` is `"type": "module"`.
- Esc on a transitioning modal needed a focus assertion first (flaky otherwise); toast visibility must target `.toast.show`.

### Notes on process

- The first `git commit` of the Task 3 text was rejected by commitlint (body line over 100 characters); recommitted with shorter lines. No hook was bypassed.
- Scratch cleanup: the three throwaway docker volumes were removed. The scratch sources (no `node_modules`, no secrets; the dummy Rollbar token was built at runtime and exists in no file) remain in the session scratchpad because the permission classifier denied bulk deletion there; nothing is in the repo.

## Authentication gates

Task 1 was the `blocking-human` package-legitimacy gate for `cypress@16.3.0` (flagged SUS, seam reason `too-new` because `latest` is newer than the pin). The operator approved the 16.3.0 pin and the postinstall binary download; this also covers the repo install in 01-07. Cypress package and binary both reported 16.3.0.

## Known Stubs

None.

## Threat Flags

None. The Rollbar payload test stubbed `api.rollbar.com`; no real token or data was sent anywhere (T-01-05 mitigated with a leaking negative control; T-01-06 mitigated, no 32+ hex string in `01-SPIKES.md`; T-01-SC mitigated, scratch installs only, `--ignore-scripts` for everything except `cypress@16.3.0`).

## Self-Check: PASSED

- FOUND: `.planning/phases/01-spikes-parity-oracle-dead-code-cleanup-on-vue-2/01-SPIKES.md` (contains `SPIKE-01 verdict: GO` and `## SPIKE-02 — verdict`)
- FOUND commits (all good-signature `G`): `ebc49cc`, `e5fc2ad`, `307616f`
- `git status --porcelain -- vue` empty; no 32+ hex string in `01-SPIKES.md`
