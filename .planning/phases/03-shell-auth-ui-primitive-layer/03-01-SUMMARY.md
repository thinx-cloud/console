---
phase: "03"
plan: 01
subsystem: vue3-migration-foundation
tags: [vue3, drift-guard, dependencies, bootstrap-vue-next, parity, migration]
requires: []
provides:
  - "Seven exact Phase-3 deps in package.json + tracked yarn.lock; pins.cjs enforces 17 exact pins"
  - "13 framework-agnostic core files byte-copied into vue/next/src behind a strict drift-guard"
  - "Kebab <b-*> auto-resolution via unplugin-vue-components + BootstrapVueNextResolver"
affects: [03-02, 03-03, 03-04, 03-05, 03-06, 03-07, 03-08, 03-09]
tech-stack:
  added:
    - "sass 1.108.2"
    - "unplugin-vue-components 32.1.0"
    - "awesome-bootstrap-checkbox 1.0.1"
    - "animate.css 4.1.1"
    - "font-awesome 4.7.0"
    - "line-awesome 1.3.0"
    - "@cypress/grep 7.0.0"
  patterns:
    - "Strict byte-equality drift-guard with empty normalizer list and fail-closed env tripwire"
    - "Exemption list with recorded reasons so a new Vue 2 util forces a classification"
key-files:
  created:
    - vue/next/tests/contract/drift-guard.cjs
    - vue/next/src/core/api.js
    - vue/next/src/config.js
    - vue/next/src/utils/avatar.js
    - vue/next/src/utils/buildLog.js
    - vue/next/src/utils/cookies.js
    - vue/next/src/utils/deviceGeo.js
    - vue/next/src/utils/deviceSettings.js
    - vue/next/src/utils/envJson.js
    - vue/next/src/utils/keyNames.js
    - vue/next/src/utils/platforms.js
    - vue/next/src/utils/transformerUsage.js
    - vue/next/src/stores/auth-storage.js
    - vue/next/src/stores/logPaging.js
  modified:
    - vue/next/package.json
    - vue/next/yarn.lock
    - vue/next/vite.config.js
    - vue/next/tests/unit/pins.cjs
    - vue/next/tests/unit/vite-config.mjs
decisions:
  - "sass pinned at 1.108.2, not the too-new 1.109.0 (clears the 14-day rule)"
  - "Drift-guard is strict bytes, no normalizer: the copied core has zero env-object reads"
  - "confirmDialog.js, confirmLeave.js, core/screenHelper.js are exemptions, not copies"
  - "unplugin-vue-components runs with dts:false and dirs:[] (JS project, explicit local imports)"
  - "Drift-guard runs in test:unit only, never test:contract (Docker build-vue3 stage has no vue/src)"
metrics:
  duration: n/a
  completed: 2026-12-09
status: complete
requirements-completed: [AUTH-01]
commits: 3
plan_head_before: c22644f
plan_head_after: d03e7aa
actuals:
  tokens: 14600
  tasks: 3
  commits: 3
---

# Phase 03 Plan 01: Foundation (deps, drift-guard, b-* resolver) Summary

Seven exact Phase-3 deps behind one operator-approved legitimacy checkpoint, 13 framework-agnostic core files byte-copied from the frozen Vue 2 tree and held identical by a strict drift-guard, and the kebab `<b-*>` resolver wired into `vite.config.js`.

## Task Ledger

| Task | What | Commit |
|------|------|--------|
| 1 | Add 7 exact Phase-3 deps, extend `pins.cjs` to 17 pinned; `glyphicons-halflings` and `vue-jwt-decode` kept out | `236c3de` |
| 2 | Byte-copy 13 framework-agnostic files behind the strict drift-guard (empty normalizer + env tripwire, selftest 10/10); exempt `confirmDialog`, `confirmLeave`, `screenHelper` | `ab9e0ef` |
| 3 | Wire `BootstrapVueNextResolver` (`dts:false`, `dirs:[]`) into `vite.config.js`; extend `vite-config.mjs` assertions | `d03e7aa` |

## AUTH-01

Satisfied. The CSRF/session/auth core (`core/api.js`, `utils/cookies.js`, `stores/auth-storage.js`, the rest of the 13) is byte-identical to the frozen Vue 2 copies and CI-enforced through `test:unit`. A security fix in the frozen tree now turns the guard red until the copy is updated.

## Drift-guard design

`tests/contract/drift-guard.cjs` holds an explicit source->destination manifest and an exemption list, and runs four checks that each feed the exit code:

1. Byte equality of every manifest pair via `Buffer.compare`. It reports the destination path and first differing offset, never file contents.
2. Completeness: the `readdir` of `vue/src/utils` and `vue/src/core` must be a subset of manifest sources plus exemptions, so a new Vue 2 util fails until classified.
3. Fail-closed env tripwire: no guarded destination may contain an env-object read. The normalizer list is empty on purpose.
4. Destination-exists: a deleted copy fails rather than passes.

`--selftest` seeds a one-byte divergence, an `import.meta.env` read and a missing frozen tree, asserts each goes red, then restores. Success prints `drift-guard OK: 13/13 byte-identical`.

### 13 frozen files

`core/api.js`, `config.js`, nine utils (`avatar`, `buildLog`, `cookies`, `deviceGeo`, `deviceSettings`, `envJson`, `keyNames`, `platforms`, `transformerUsage`), and the stores `auth-storage.js` and `logPaging.js` (from `vue/src/store/` to `vue/next/src/stores/`).

### Exemptions (not copied)

| File | Reason |
|------|--------|
| `utils/confirmDialog.js` | Vue-2-bound (`vm.$bvModal`, `vm.$createElement`); replaced by `src/ui/*` |
| `utils/confirmLeave.js` | Vue-2-bound; replaced by `src/ui/*` |
| `core/screenHelper.js` | Orphan, no importer |

## Dependency legitimacy decision (T-03-SC mitigated)

The blocking-human checkpoint (never auto-approved) was resolved by the operator with `approved`. The operator signed off on the 7 new exact pins:

- sass 1.108.2, chosen over the too-new 1.109.0
- unplugin-vue-components 32.1.0
- awesome-bootstrap-checkbox 1.0.1
- animate.css 4.1.1
- font-awesome 4.7.0
- line-awesome 1.3.0
- @cypress/grep 7.0.0, which had been `[ASSUMED]` (name taken from training knowledge) and was verified by the operator

The 10 Phase-2 D-01 pins are unchanged. `glyphicons-halflings` (D3-13, no repository) and `vue-jwt-decode` (F9, replaced by a local helper in 03-02) are absent from `package.json` and `yarn.lock`, and `pins.cjs` enforces that. Installs use `--ignore-scripts`, with no `prepare` or `postinstall` script, and `yarn.lock` is tracked.

## must_haves outcomes

| Truth | Outcome |
|-------|---------|
| Frozen-lockfile install against a tracked lock with 7 exact pins; `pins.cjs` fails on non-exact spec | Met. `pins OK: 9 checks, 17 pinned`; lock resolves each pin exactly |
| Core byte-identical; selftest goes red on seeded divergence; fails closed on env read | Met. `drift-guard OK: 13/13`; selftest OK |
| `confirmDialog`, `confirmLeave`, `screenHelper` not copied and recorded as exemptions | Met. All three absent from `vue/next/src` |
| Resolver wired in `vite.config.js` and asserted | Met. `vite-config OK` |

## Deviations from Plan

### Deferrals

**1. [Scope] Vitest not installed.** Plan 03-01 has no Vitest task, and TEST-02 (Phase 4) owns it. Phase-3 validation runs on the drift-guard plus the Vue-3 Cypress oracle. The orchestrator confirmed this deferral.

### Benign install warnings (no action)

- bootstrap's optional `@popperjs/core` peer.
- A `@babel/core` transitive peer under the test-only `@cypress/grep`.

Otherwise the plan was executed as written. No auth gates beyond the planned checkpoint.

## Known Stubs

None.

## Threat Flags

None. No new network endpoints, auth paths or trust-boundary schema changes beyond the plan's `<threat_model>`.

## Self-Check: PASSED

- Commits `236c3de`, `ab9e0ef`, `d03e7aa` present in `c22644f..HEAD` (3 commits, HEAD `d03e7aa`).
- `node tests/contract/drift-guard.cjs --selftest` and the plain run both pass (13/13 byte-identical).
- `node tests/unit/pins.cjs` passes (17 pinned); `node tests/unit/vite-config.mjs` passes.
- `vue/next/yarn.lock` is tracked; `glyphicons-halflings` and `vue-jwt-decode` have 0 matches in `package.json` and `yarn.lock`.
- The three exempt files are absent from `vue/next/src`.
- `yarn install --frozen-lockfile` and `yarn build` were not re-run at close-out (heavy); they are the Task 1 and Task 3 automated verifies.
