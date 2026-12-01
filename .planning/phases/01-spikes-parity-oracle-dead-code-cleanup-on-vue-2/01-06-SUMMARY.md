---
phase: 01-spikes-parity-oracle-dead-code-cleanup-on-vue-2
plan: 06
subsystem: console-vue2
tags: [clean-02, filters, vue3-readiness, guard, vue2]
requires: [01-05]
provides:
  - "vue/tests/unit/filter-removal.cjs: permanent guard, chained into test:unit"
  - "Devices, DeviceDetail, History, Visits templates filter-free (8 pipe usages go to 0, 4 filters: blocks deleted)"
affects: [phase-4, phase-5]
tech-stack:
  added: []
  patterns: ["Vue 2 filter converted to a same-body method; RED-first guard that compiles every SFC template and checks for _f() calls"]
key-files:
  created:
    - vue/tests/unit/filter-removal.cjs
  modified:
    - vue/package.json
    - vue/src/pages/Devices/Devices.vue
    - vue/src/pages/Devices/DeviceDetail.vue
    - vue/src/pages/History/History.vue
    - vue/src/pages/Visits/Visits.vue
    - vue/tests/unit/milestone-v116.cjs
key-decisions:
  - "Methods, not computed: the argument varies per row."
  - "Bodies copied verbatim from the filters, including the '—' empty handling; `import moment from 'moment'` kept in Devices.vue and DeviceDetail.vue."
  - "The guard detects filters through the compiled render function (`_f(\"name\")`) rather than a regex over the source, so it catches any filter, not just these three."
status: complete
requirements-completed: [CLEAN-02]
estimate:
  tokens: 46000
actuals:
  tokens: 5000
  tasks: 2
  commits: 2
plan_head_before: ebce6e07039132ae6ff690fcd64230dc1ecfbf61
plan_head_after: 6c3cfc9b758350eeb8be87e8ed1c614b34c49b7d
duration: "~20 min"
completed: 2026-12-01
---

# Phase 1 Plan 06: Template filter removal (CLEAN-02) Summary

The three Vue 2 template filters (fromNow, formatDate, shortDate) are now methods with the same bodies. All 8 `{{ x | filter }}` usages across 4 pages use the method call form, and a permanent guard in `test:unit` keeps pipe filters out.

## Tasks

| # | Task | Result | Commit |
|---|------|--------|--------|
| 1 (tracer, TDD) | Add `tests/unit/filter-removal.cjs`, chain into `test:unit` | Guard written first; 6 of 6 checks failed on the unconverted tree (RED) | `049e0db` |
| 2 | Convert 8 usages / 4 pages, update milestone-v116.cjs | Guard green; full CI-image run green | `6c3cfc9` |

### Task 1 detail

The guard has 6 checks: no template under `src/` compiles to a render function containing `_f("...")` (any filter); no `.vue` script declares a `filters:` option; `fromNow` (Devices and DeviceDetail), `formatDate` (History) and `shortDate` (Visits) are extracted from each component's `methods:` block (balanced-brace scan) and evaluated, asserting '—' for `''`, `null`, `undefined`, `0` and the exact old-filter string for a fixed ISO date (moment stubbed); the 8 call sites use the method form.

### Task 2 detail

Each page lost its `filters:` block and gained the same-named method at the top of `methods:`. Call sites: `fromNow(device.lastupdate)` (Devices x2, DeviceDetail Last seen), `fromNow(build.date)` (DeviceDetail), `formatDate(item.date)` (History x2), `shortDate(item.date)` (Visits x2). Nothing else in the templates changed (no data-cy edits; those stay in 01-08/01-09).

**milestone-v116.cjs edit (recorded for Phase 4):** the `filters: { fromNow: ... }` stub became a `fromNow` entry in the component `methods` (merged before the overrides), and mutation (d) now anchors on `<td>{{ fromNow(build.date) }}</td>`. Phase 4's "no .cjs spec edited" bar must be measured against `vue2-frozen`, not against the 01-BASELINE commit.

## Verification (CI image, `bash vue/scripts/ci-image-run.sh 'yarn test:unit && yarn build:perf && yarn test:ci'`)

Exit 0, 483 s.

| Check | Baseline | After |
|-------|----------|-------|
| `test:unit` | green | green; `filter-removal: all ok`, `dead-code-guard: all ok` |
| pipe-filter grep over `vue/src` | 8 | 0 |
| `build:perf` budgets | passed | "All performance budgets passed." JS 7.76 MiB raw / 2.85 MiB gzip, CSS 622.07 KiB / 90.77 KiB (unchanged from 01-05) |
| `test:ci` (Cypress 9.7.0) | 100 tests / 90 pass / 0 fail / 10 pending | identical: 100 / 90 / 0 / 10 |

## Deviations from Plan

**1. [Process] `sed -i` edit of package.json failed on BSD sed**
- Replaced with the Edit tool; nothing was written by the failed call.

Otherwise: plan executed as written.

## Auth gates

None.

## Known Stubs

None introduced.

## Threat Flags

None. T-01-09 (displayed date text drift) mitigated: the guard asserts text equivalence per method and the full Cypress suite passes unchanged. T-01-SC: no package installs.

## Notes

- `commits: 2` measured from `plan_head_before` (`ebce6e0`) to HEAD (`6c3cfc9`).
- The pre-existing "Method buildHistory has already been defined as a data property" warning in milestone-v116.cjs's collision check is unrelated and was not touched.
- Nothing pushed to origin, per the dispatch instructions.

## Self-Check: PASSED

Found: filter-removal.cjs, commits 049e0db and 6c3cfc9.
