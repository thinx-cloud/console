---
phase: 01-spikes-parity-oracle-dead-code-cleanup-on-vue-2
plan: 05
subsystem: console-vue2
tags: [clean-01, dead-code, dependencies, guard, vue2]
requires: [01-01, 01-02]
provides:
  - "vue/tests/unit/dead-code-guard.cjs: permanent guard, chained into test:unit"
  - "9 dead Visits/demo files deleted; 4 unused dependencies removed; main.js clean"
affects: [phase-2, phase-5, phase-6]
tech-stack:
  added: []
  removed: [animated-number-vue, apexcharts, vue-apexcharts, v-calendar]
  patterns: ["RED-first guard test that asserts both absence of dead code and presence of live code"]
key-files:
  created:
    - vue/tests/unit/dead-code-guard.cjs
  modified:
    - vue/package.json
    - vue/yarn.lock
    - vue/src/main.js
    - vue/tests/security/csp-browser.cjs
    - vue/tests/security/README.md
  deleted:
    - vue/src/pages/Visits/components/Map/Map.vue
    - vue/src/pages/Visits/components/Map/Map.scss
    - vue/src/pages/Visits/components/Map/mock.js
    - vue/src/pages/Visits/components/Calendar/Calendar.vue
    - vue/src/pages/Visits/components/Calendar/Calendar.scss
    - vue/src/pages/Visits/components/AreaChart/AreaChart.vue
    - vue/src/components/Sparklines/Sparklines.vue
    - vue/src/components/Sparklines/Sparklines.scss
    - vue/src/mixins/layout.js
key-decisions:
  - "Core 9-path list only (operator approve-core). The extra orphans found in research stay DEFERRED and untouched."
  - "amCharts 4 (+ geodata), DeviceMap.vue, utils/deviceGeo.js and the d3-color 3.1.0 override are kept and asserted present by the guard."
  - "layout.js mixin was safe to delete: a fresh grep found no use of appConfig or decodeHtml anywhere in src, cypress or tests."
status: complete
requirements-completed: [CLEAN-01]
estimate:
  tokens: 50000
actuals:
  tokens: 6000
  tasks: 2
  commits: 2
plan_head_before: 99383028c224519b7a9e425b82a782fcc5f09cf5
plan_head_after: 3ece1f2abc78a713d15c1e49929462765f79ef4b
duration: "~25 min"
completed: 2026-12-01
---

# Phase 1 Plan 05: Dead-code cleanup (CLEAN-01) Summary

Deleted the 9 dead Visits demo, Sparklines and layout-mixin files and the 4 dependencies only they used (animated-number-vue, apexcharts, vue-apexcharts, v-calendar) in one atomic commit, with a permanent dead-code guard (RED before, GREEN after) and the live amCharts 4 device map untouched.

## Tasks

| # | Task | Result | Commit |
|---|------|--------|--------|
| 1 (tracer, TDD) | Add `tests/unit/dead-code-guard.cjs`, chain into `test:unit` | Guard written first; 4 of 7 checks failed for the right reasons (dead files, deps in package.json, deps in yarn.lock, main.js registrations) while the 3 keep checks passed | `27ed17c` |
| 2 | Atomic deletion: 9 files, 4 deps, main.js, csp-browser and README | Guard green; full CI-image run green | `3ece1f2` |

### Task 1 detail

The guard has 7 checks: the 9 paths are gone; the 4 deps are absent from package.json; the 4 deps are absent from yarn.lock; both @amcharts deps are present in package.json and yarn.lock; the `d3-color` override pin is 3.1.0; main.js has no reference to the removed libraries; the 4 live files (Visits.vue, CheckinsTimeline.vue, DeviceMap.vue, deviceGeo.js) exist. It goes beyond the RESEARCH sketch by also asserting the d3-color pin and the yarn.lock amCharts entries. `test:unit` is red at the intermediate commit `27ed17c` on purpose (that is the RED gate); it is green at `3ece1f2`.

### Task 2 detail

- `git rm` of exactly the 9 listed files (verified from the commit's deletion list; no unexpected deletions).
- `yarn remove animated-number-vue apexcharts vue-apexcharts v-calendar`: package.json and yarn.lock updated together. The lockfile lost the 4 packages plus their now-orphaned transitives (animejs, svg.js family, @yr/monotone-cubic-spline, and similar) and dropped some now-unneeded multi-range keys (`@babel/runtime`, `core-js`, `date-fns`, `lodash`, `vue`). amCharts entries and `d3-color@3.1.0` remain.
- `src/main.js`: removed the VCalendar, VueApexCharts and layoutMixin imports and the `Vue.use(VCalendar, ...)`, `Vue.component('apexchart', ...)` and `Vue.mixin(layoutMixin)` registrations.
- `tests/security/csp-browser.cjs`: kept the vue-toasted probe, dropped the v-calendar half and retitled the PASS line. `tests/security/README.md`: dropped the `v-calendar 1.1.1` text and the "calendar" rendering mention.

## Verification (CI image, `bash vue/scripts/ci-image-run.sh 'yarn test:unit && yarn build:perf && yarn test:ci'`)

Exit 0, 404 s.

| Check | Baseline (01-BASELINE.md) | After |
|-------|---------------------------|-------|
| `test:unit` (includes the guard) | green | green, `dead-code-guard: all ok` |
| `build:perf` budgets | passed | "All performance budgets passed." |
| JS total | 9.17 MiB raw / 3.23 MiB gzip | 7.76 MiB raw / 2.85 MiB gzip (-1.41 MiB raw, -0.38 MiB gzip) |
| CSS total | 622.07 KiB raw / 90.77 KiB gzip | 622.07 KiB raw / 90.77 KiB gzip (unchanged) |
| `test:ci` (Cypress 9.7.0) | 17 specs, 100 tests / 90 pass / 0 fail / 10 pending | identical: 100 / 90 / 0 / 10 |

Also confirmed locally: `node tests/unit/dead-code-guard.cjs` exits 0 and both @amcharts deps are in package.json.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `yarn remove` re-sorted `husky` in devDependencies**
- **Found during:** Task 2
- **Issue:** yarn alphabetized the `husky` entry, adding unrelated diff noise to package.json.
- **Fix:** Restored `husky` to its original position so the package.json diff is only the 4 removed lines (plus the Task 1 chain edit).
- **Files modified:** vue/package.json
- **Commit:** `3ece1f2`

**2. [Process] commitlint rejected the first commit message (body line over 100 characters)**
- **Fix:** Re-ran the commit with shorter body lines; nothing had been committed by the failed attempt. No hooks were bypassed.

**3. [Process] `rm -rf vue/dist` before the build was denied by the permission system**
- **Impact:** None. `ci-image-run.sh` replaces the host `vue/dist` entirely after the run and builds in a container-local copy, so the pre-delete was redundant.

Otherwise: plan executed as written. The extra orphans identified in research remain deferred by operator decision.

## Auth gates

None.

## Known Stubs

None introduced. No new TODO/placeholder/empty-data patterns in files created or modified.

## Threat Flags

None. T-01-07 (live code deleted) mitigated by the guard's presence assertions and a fresh reachability grep before deletion (no remaining references to the deleted paths, `appConfig`, `decodeHtml`, `apexchart`, `v-calendar` or `AnimatedNumber` outside the deleted files and main.js). T-01-08 (lockfile drift) mitigated: `yarn remove` rewrote both files together and `build:perf` ran under `yarn install --frozen-lockfile` in the CI image. T-01-SC: no package added.

## Notes

- The commit message ledger: `commits: 2` is measured from `plan_head_before` (`99383028`) to HEAD (`3ece1f2`).
- Nothing pushed to origin, per the dispatch instructions.

## Self-Check: PASSED

Found: dead-code-guard.cjs, commits 27ed17c and 3ece1f2; layout.js and Sparklines.vue gone.
