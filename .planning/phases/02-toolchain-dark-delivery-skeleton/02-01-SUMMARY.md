---
phase: 02-toolchain-dark-delivery-skeleton
plan: 01
subsystem: toolchain
tags: [vite, vue3, toolchain, build-env, scaffold]
status: complete
requires: []
provides:
  - vue/next Vite 8 + Vue 3 scaffold installable from exact D-01 pins against a tracked yarn.lock
  - src/env.js as the sole import.meta.env reader (named-property reads only)
  - build-env.cjs deriveBuildEnv(), proven equal to the frozen vue/vue.config.js
  - dist-contract gate (tests/contract/dist-contract.cjs)
affects: [02-02, 02-03, 02-04]
tech-stack:
  added: [vue 3.5.45, vite 8.3.7, "@vitejs/plugin-vue 6.0.10", vue-router 4.6.4, pinia 4.1.0, "@vue/devtools-api 8.2.1", bootstrap-vue-next 1.2.4, bootstrap 5.3.8, rollbar 4.2.1, cypress 16.3.0]
  patterns:
    - single env-reader chokepoint (src/env.js)
    - Object.assign(process.env, deriveBuildEnv(process.env)) at vite.config.js top so VUE_APP_* reach import.meta.env
    - plain Node assert test scripts (no test framework until Phase 4)
key-files:
  created:
    - vue/next/package.json
    - vue/next/yarn.lock
    - vue/next/vite.config.js
    - vue/next/vite-plugins/ignore-amcharts-export-deps.js
    - vue/next/build-env.cjs
    - vue/next/index.html
    - vue/next/src/env.js
    - vue/next/src/main.js
    - vue/next/src/App.vue
    - vue/next/src/router.js
    - vue/next/src/stores/build.js
    - vue/next/public/favicon.ico
    - vue/next/tests/unit/build-env.cjs
    - vue/next/tests/contract/dist-contract.cjs
  modified:
    - .gitignore
decisions:
  - "Ten D-01 pins installed exactly (no caret), including the unused Phase-3 pins (operator decision 6); no @vitejs/plugin-legacy."
  - "vue/next/yarn.lock is git-tracked via the !vue/next/yarn.lock whitelist in .gitignore (operator decision 9)."
  - "Raw environment label (including dev) is rendered; no derived is-development flag exported from env.js in Phase 2."
  - "Task 3 consolidated lock legitimacy checkpoint approved by the operator (operator decision 10)."
metrics:
  tasks: 3
  commits: 2
plan_head_before: 33a45a6b2a424708bb0bca4342f620b6d2eddbe5
plan_head_after: 0442cd1f12f2ca654d20a884effced328abf9e63
commits: 2
actuals:
  tasks: 3
  commits: 2
completed: 2026-12-09
---

# Phase 2 Plan 1: vue/next Vite 8 tracer scaffold Summary

Hand-written `vue/next/` Vue 3 + Vite 8 scaffold that installs from exact D-01 pins against a tracked `yarn.lock` and renders the 7-hex build hash, raw environment label and UTC build year end to end through the single `src/env.js` chokepoint, with a parity oracle proving the derivation equals the frozen Vue 2 `vue.config.js`.

## What was built

- **Scaffold (Task 1, tracer).** `package.json` (`type: module`, `engines.node >=22.13`, no install hooks, exact pins), `vite.config.js` (`envPrefix: ['VUE_APP_']`, `base: '/'`, `assetsInlineLimit: 0`, no sourcemaps, `@` alias, dev proxy for `/api` and `/device`), an inert amCharts export-deps `resolveId` plugin ported from `vue.config.js`, `build-env.cjs` (`deriveBuildEnv`), and a mounted placeholder app (`createApp` + minimal Pinia store + `createWebHashHistory()` router with the `/:pathMatch(.*)*` catch-all). `src/env.js` is the only module that touches `import.meta.env`, reading named properties one at a time. `.gitignore` gained `!vue/next/yarn.lock` so the lock is tracked.
- **Dist contract gate.** `tests/contract/dist-contract.cjs` scans `dist/`: production marker present and dev marker absent, no surviving env-object access, derived hash/env/year present as literals (quote-agnostic, including backtick literals emitted by the oxc minifier), 7-hex hash unless `dev`, and `index.html` has exactly one external module script with an empty body and no `nomodule`.
- **Unit test + parity oracle (Task 2).** `tests/unit/build-env.cjs` is a plain `assert` script. The oracle spawns a clean child (`env = { PATH, ...vars }`) with a stubbed `webpack`, executes the real `vue/vue.config.js`, and compares `{ hash, year, environment }` against `deriveBuildEnv` across the env tables and the no-git `dev` case (run from an `os.tmpdir()` working directory).
- **Lock legitimacy gate (Task 3).** Consolidated, blocking human checkpoint on the generated `yarn.lock`; approved (see below).

## Task ledger

| Task | What | Commit |
|---|---|---|
| 1 | Scaffold vue/next Vite 8 tracer; production build renders hash/env/year through `src/env.js`; dist contract test | `51da236` |
| 2 | Unit-test `build-env.cjs` with a parity oracle against the frozen `vue/vue.config.js` (18/18 cases) | `0442cd1` |
| 3 | Consolidated `yarn.lock` pin + legitimacy checkpoint (T-02-SC); gate only | no code commit |

## Requirements satisfied

- **TOOL-01** `vue/next` installs from exact pins against a tracked lock (`git ls-files --error-unmatch vue/next/yarn.lock` succeeds; Task 3 verified the ten resolved versions).
- **TOOL-02** Vite 8 + `@vitejs/plugin-vue` toolchain builds the placeholder app; ESM-only, no `plugin-legacy`.
- **TOOL-03** Build hash, raw environment and UTC year render from `src/env.js`; parity-proven against `vue/vue.config.js`.
- **TOOL-04** `import.meta.env.PROD` is true in the built dist under a development `NODE_ENV`; `src/env.js` is the sole reader.

## Task 3: legitimacy gate decision (T-02-SC)

- **Checkpoint:** `checkpoint:human-verify`, `gate="blocking-human"`, never auto-approved.
- **Operator response:** `approved`. RESOLVED.
- **What the operator verified:** the generated, git-tracked `vue/next/yarn.lock` resolves all ten top-level pins exactly to the D-01 list (vue 3.5.45, vite 8.3.7, @vitejs/plugin-vue 6.0.10, vue-router 4.6.4, pinia 4.1.0, @vue/devtools-api 8.2.1, bootstrap-vue-next 1.2.4, bootstrap 5.3.8, rollbar 4.2.1, cypress 16.3.0); no `@vitejs/plugin-legacy` present.
- **Install warnings:** the only one is bootstrap's optional `@popperjs/core` peer, recorded as benign.
- **SUS flags:** the eight `too-new` flags from the Package Legitimacy Audit were acknowledged as benign (actively released projects; pinned releases are 14+ days old and exercised in the Phase 1 spikes). `[SLOP]`: none.
- **Node version:** the lock was generated and verified under Node v24.15.0 (CI's version). The workstation default, Node v25.1.0, is outside cypress 16.3.0's `engines`.

## Verification outcomes (must_haves)

| Truth | Outcome |
|---|---|
| `yarn install --frozen-lockfile --ignore-scripts` against tracked lock with the ten D-01 pins | Verified at execution (Task 1/3); lock tracked (`git ls-files --error-unmatch` OK); ten pins confirmed by operator |
| Production build renders 7-hex hash, raw env label, UTC year, equal to frozen `vue.config.js` logic | Pass. `dist-contract OK: 1 js files, hash=abcdef0 env=production year=2026`; parity oracle 18/18 |
| `import.meta.env.PROD` true in dist under `NODE_ENV=development` Dockerfile setting | Pass (production marker present, dev marker absent); the contract exits 1 on a development-mode check (`dev-exit=1`), proving the gate is live |
| `src/env.js` is the sole `import.meta.env` reader, named properties only | Pass. `grep -rln 'import.meta.env' vue/next/src` outside `env.js` prints nothing |
| Placeholder mounts, no webpack-isms, no extensionless `.vue` imports | Pass. No `require(` / `module.exports` / `__webpack` / `require.context` in `vue/next/src` |

## Deviations from Plan

### Auto-fixed Issues

None. The plan executed as written. Notes:

- The unit test reports 18 cases against the plan's "15/15" estimate; the plan's number was an approximation, and all cases pass.
- **Node-version caveat (environmental, not a code deviation):** the lock was generated and verified under Node v24.15.0 rather than the workstation default v25.1.0, because v25.1.0 is outside cypress 16.3.0's `engines`. CI uses v24.15.0, so the committed lock is consistent with CI. Later plans that run `yarn install` locally should use Node 24.

## Auth gates

None.

## Known Stubs

The placeholder `App.vue`, the single route in `router.js` and the minimal `stores/build.js` are intentional placeholders (D-09: real mounted skeleton); they are replaced in Phase 3 and later. They do not block this plan's goal. The amCharts `resolveId` plugin is inert until amCharts is added (Phase 5/6). The Phase-3 pins (`pinia`, `vue-router`, `bootstrap*`, `rollbar`, `cypress`, `@vue/devtools-api`) are installed but unused by design (operator decision 6) and tree-shake out of the dist.

## Threat Flags

None. The threat register was covered: T-02-01 (`envPrefix: ['VUE_APP_']`, named-property-only reads, dist-contract asserts no env-object access), T-02-02 (no plugin-legacy; dist-contract asserts a single external module script, empty body, no `nomodule`), T-02-SC (`--ignore-scripts`, exact pins, tracked lock, blocking human checkpoint approved).

## Self-Check: PASSED

- Files tracked in git under `vue/next/` (14): `build-env.cjs`, `index.html`, `package.json`, `public/favicon.ico`, `src/{App.vue,env.js,main.js,router.js,stores/build.js}`, `tests/contract/dist-contract.cjs`, `tests/unit/build-env.cjs`, `vite-plugins/ignore-amcharts-export-deps.js`, `vite.config.js`, `yarn.lock`.
- Commits `51da236` and `0442cd1` are present (`git log --oneline 33a45a6..HEAD`); `git rev-list --count` from `plan_head_before` = 2.
- Re-run at close-out: `node tests/unit/build-env.cjs` 18/18 pass; `dist-contract` OK on the existing production dist and exits 1 under `NODE_ENV=development`; `src/env.js` grep gate clean; no webpack-isms.
