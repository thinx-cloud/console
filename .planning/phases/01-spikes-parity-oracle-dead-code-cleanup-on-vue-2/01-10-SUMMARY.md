---
phase: 01-spikes-parity-oracle-dead-code-cleanup-on-vue-2
plan: 10
subsystem: console-vue2-test-oracle
tags: [test-01, test-03-groundwork, cypress, vue-warn, construct-gate, selftest, vue2]
requires: [01-07, 01-08, 01-09]
provides:
  - "vue/scripts/check-vue2-constructs.cjs: anchored Vue 2 construct grep gate (10 patterns), report mode on --root src, enforce on default next/src, --selftest"
  - "vue/scripts/fixtures/vue2-constructs-seed.vue: one seeded instance of every pattern plus a $api.$delete negative control"
  - "vue/cypress/support/vue-warn.js: fail-on-[Vue warn] hook (console.error + console.warn), cy.vueWarnings() and cy.clearVueWarnings()"
  - "vue/cypress/support/vue-warn-assert.js: pure assertNoVueWarnings with a node --selftest (the gate's failing path)"
  - "vue/cypress/integration/_gate-selftest.spec.js: 4 tests proving a seeded [Vue warn] is collected through both console levels and behind a cy.spy"
  - "7 specs switched from cy.stub(win.console, 'error') to cy.spy"
affects: [01-13, phase-2, phase-7]
tech-stack:
  added: []
  patterns:
    - "Gate with a seeded fixture selftest chained into test:unit (red-then-clean), same shape as check-bundle-symbols.cjs"
    - "Pure assert module required from both the Cypress bundle and node, so the failing path is proven outside the browser"
key-files:
  created:
    - vue/scripts/check-vue2-constructs.cjs
    - vue/scripts/fixtures/vue2-constructs-seed.vue
    - vue/cypress/support/vue-warn.js
    - vue/cypress/support/vue-warn-assert.js
    - vue/cypress/integration/_gate-selftest.spec.js
  modified:
    - vue/cypress/support/e2e.js
    - vue/package.json
    - vue/cypress/integration/auth-extras.spec.js
    - vue/cypress/integration/device-map.spec.js
    - vue/cypress/integration/dashboard.spec.js
    - vue/cypress/integration/device-detail.spec.js
    - vue/cypress/integration/devices.spec.js
    - vue/cypress/integration/profile.spec.js
    - vue/cypress/integration/history.spec.js
key-decisions:
  - "The warn gate ships ENFORCING (FAIL_ON_VUE_WARN unset enforces; only an explicit false is report-only). The full suite surfaced zero pre-existing [Vue warn] messages, so no report-only baseline override was needed."
  - "Construct gate modes: default root next/src enforces (notice + exit 0 until Phase 2); an explicit --root is report-only unless --enforce is added. This keeps the frozen src from ever failing while still giving the selftest an enforcing path."
  - "native-modifier is anchored to a v-on listener (@evt.native / v-on:evt.native) rather than the bare .native\\b of the research sketch, so ordinary property access like x.native cannot trip it on the Vue 3 tree."
requirements-completed: []
requirements-partial: [TEST-01]
status: complete
estimate:
  tokens: 50000
actuals:
  tokens: 6500
  tasks: 3
  commits: 2
plan_head_before: f72c2fa9c668f941045d2981851c54aed56e02e3
plan_head_after: ef3ff1f63f8db48b8858c9f4a762a4b1d34fc7c9
duration: "~40 min (one unit run, one full unit+build+suite run, one RED probe in the CI image)"
completed: 2026-12-02
---

# Phase 1 Plan 10: TEST-03 groundwork gates (fail-on-[Vue warn] hook and Vue 2 construct grep gate) Summary

Two gates now exist that can demonstrably fail: a Cypress hook that fails any test emitting a `[Vue warn]`, and a CI grep gate for Vue 2 constructs. Both self-test red-then-clean, both are quiet on the frozen Vue 2 tree, and the full suite passes under Cypress 16 in the CI image at 104 tests, 0 failing, 10 skipped.

## Tasks

| # | Task | Result | Commit |
|---|------|--------|--------|
| 1 (tracer) | check-vue2-constructs.cjs, seed fixture, `--selftest`, chained into test:unit | selftest 20/20: seed fixture exits 1 naming all 10 patterns with exact counts, clean fixture exits 0, `$api.$delete` / `$api.$set` not counted, report mode exits 0, default `next/src` prints "no Vue 3 tree yet" and exits 0 | `8cda727` |
| 2 | vue-warn.js, vue-warn-assert.js, `_gate-selftest.spec.js`, e2e.js import, 7 stub-to-spy conversions | assert selftest 4/4 (throws on non-empty, passes on `[]`), chained into test:unit; `grep cy.stub(win.console, 'error')` is now 0 | `ef3ff1f` |
| 3 | Prove both gates end to end in the CI image | `yarn test:unit && yarn build:perf && yarn test:ci` exit 0; verification only, no file changes, so no commit | n/a |

## Gate evidence

- **Construct gate, seeded violation (RED):** the selftest scans `scripts/fixtures/vue2-constructs-seed.vue` with `--enforce` and asserts exit 1 plus exact per-pattern counts (filters 1, mustache-pipe 1, destroy-lifecycle 1, dollar-listeners-scopedslots 2, v-bind-sync 1, slot-attrs 2, vue-set-delete 2, dismissed-event 1, events-api 3, native-modifier 1). The fixture also holds `this.$api.$delete(...)`, `this.$api.$set(...)`, `{{ a || b }}` and commented-out violations; none are counted.
- **Construct gate, real tree (report only):** `node scripts/check-vue2-constructs.cjs --root src` exits 0 and reports 36 hits: destroy-lifecycle 4 (BuildLogDialog, DeviceMap:58, ImpersonationBanner, DeviceDetail), dollar-listeners 3 (Widget:127,151,152), slot-attrs 8, vue-set-delete 3 (List:74, Notifications:85,92), dismissed-event 18. filters, mustache-pipe, v-bind-sync, events-api, native-modifier are 0. This matches the research inventory after CLEAN-01.
- **Warn gate, failing path at node level:** `node cypress/support/vue-warn-assert.js --selftest` proves `assertNoVueWarnings` throws on a non-empty list (message carries the test title and the warning) and does not throw on `[]`.
- **Warn gate, seeded violation end to end (RED):** a temporary probe spec (never committed) emitted `console.error('[Vue warn]: seeded RED probe')` and did not clear it. The CI-image run exited 1 with 1 failing test, the failure being `-- after each hook (failed)` raised by the gate's afterEach. The probe file was deleted before the commit.
- **Warn gate, collection (GREEN):** `_gate-selftest.spec.js` (4 tests) passes: a seeded warn through `console.error` and through `console.warn` is collected exactly once and then cleared; non-Vue console output is ignored; a warn raised behind a `cy.spy(win.console, 'error')` is still collected, so the stub-to-spy conversion and either ordering of `onBeforeLoad` and `window:before:load` are covered.

## Pinned suite total

Adding `_gate-selftest.spec.js` (4 tests) moves the baseline from 100 to **T = 104**. The invariant from here is **104 tests, 0 failing, 10 skipped** (94 passing). Measured from `cypress/results/junit-*.xml`: 104 testcases, 0 failures, 0 errors, 10 skipped (4 of them in `admin.spec.js`, the rest credential-gated, unchanged from the 100/90/10 baseline). `01-13` and any later plan should check against 104, not 100.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical functionality] Added `cy.clearVueWarnings()`**
- **Found during:** Task 2
- **Issue:** The plan has `_gate-selftest.spec.js` "clear" the seeded warning, but names only `cy.vueWarnings()`, which returns a copy. Without a way to clear the module-level array the gate's own afterEach would fail the self-test spec.
- **Fix:** Added a small `clearVueWarnings` command beside `vueWarnings` in `vue-warn.js`.
- **Files modified:** vue/cypress/support/vue-warn.js
- **Commit:** ef3ff1f

**2. [Rule 1 - Bug] Tightened the `.native` pattern**
- **Found during:** Task 1
- **Issue:** The research sketch `\.native\b` matches any property access such as `x.native`, which would give false positives once the gate enforces on the Vue 3 tree.
- **Fix:** Anchored to a v-on listener: `(?:@|v-on:)[\w:-]+(?:\.\w+)*\.native\b`. The seed fixture still trips it exactly once.
- **Files modified:** vue/scripts/check-vue2-constructs.cjs
- **Commit:** 8cda727

**3. [Extra evidence, not a deviation of scope] RED probe run**
- The plan's `_gate-selftest.spec.js` can only show collection (it clears the warning). To show the afterEach really fails a Cypress test, a temporary uncleared probe spec was run once in the CI image and then deleted. Recorded above.

No architectural changes. No package installs. No auth gates.

## Known Stubs

None.

## Threat Flags

None. T-01-16 (a gate that cannot fail) is mitigated by the seeded selftests above plus the 7 stub-to-spy conversions; T-01-17 (construct gate failing the frozen tree) is mitigated by report-only mode on `src`.

## Notes for later plans

- **Phase 2:** creating `vue/next/src` flips the construct gate from the "no Vue 3 tree yet" notice to enforcing, automatically.
- **Phase 7 (TEST-03):** the warn hook already wraps `console.warn`, so it covers Vue 3 without change. `DeviceMap.vue:58` `beforeDestroy` is still pinned by `device-geo.cjs`; the Vue 3 port must rename it and update that assertion (TEST-02).
- The warn gate is enforcing, so a new `[Vue warn]` in any Vue 2 spec now fails that test. A failing afterEach makes Mocha skip the rest of that suite; if a warning ever appears, set `FAIL_ON_VUE_WARN: false` in `cypress.config.js` `config.expose` for a report-only baseline first.
- TEST-01 is not marked complete: 01-13 still remains for the requirement.

## Self-Check: PASSED

Files verified present: check-vue2-constructs.cjs, vue2-constructs-seed.vue, vue-warn.js, vue-warn-assert.js, _gate-selftest.spec.js. Commits 8cda727 and ef3ff1f verified as ancestors of HEAD.
