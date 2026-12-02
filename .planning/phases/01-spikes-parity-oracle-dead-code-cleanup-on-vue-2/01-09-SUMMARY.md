---
phase: 01-spikes-parity-oracle-dead-code-cleanup-on-vue-2
plan: 09
subsystem: console-vue2-test-oracle
tags: [test-01, cypress, data-cy, selector-hardening, history, dashboard, vue2]
requires: [01-06, 01-07, 01-08]
provides:
  - "History.vue: data-cy tab-audit-log (title-link-attributes), pane-audit and pane-build wrappers; tab-build-log from 01-08 kept"
  - "Visits.vue: data-cy=checkins-card (metric-card, recent-audit, recent-builds, dashboard-device-map already existed)"
  - "Login.vue login-error hook, AdminUsers.vue admin-users-title hook"
  - "8 specs (history, dashboard, device-map, login, oauth-return, deep-link, auth-extras, support-smoke) on data-cy / app-owned selectors, scoped banned-selector grep = 0"
affects: [01-10, 01-13, phase-3]
tech-stack:
  added: []
  patterns:
    - "Tabs: :title-link-attributes data-cy on the b-tab title link; pane = a data-cy wrapper div inside the b-tab (never .tab-pane.active)"
    - "Switch checkbox group: [data-cy=flag-filter] input[value=danger] with check/uncheck({ force: true })"
key-files:
  created: []
  modified:
    - vue/src/pages/History/History.vue
    - vue/src/pages/Visits/Visits.vue
    - vue/src/pages/Login/Login.vue
    - vue/src/pages/AdminUsers/AdminUsers.vue
    - vue/cypress/integration/history.spec.js
    - vue/cypress/integration/dashboard.spec.js
    - vue/cypress/integration/login.spec.js
    - vue/cypress/integration/deep-link.spec.js
key-decisions:
  - "Panes are wrapper divs (data-cy=pane-audit / pane-build) inside each b-tab rather than attributes on b-tab itself, so the hook does not depend on BV2 attr forwarding and survives the Vue 3 / BS5 move."
  - "The shared date-from/date-to inputs exist in both panes (one v-model); specs scope them by pane, which makes the previously implicit 'active tab' dependency explicit."
requirements-completed: []
requirements-partial: [TEST-01]
status: complete
estimate:
  tokens: 48000
actuals:
  tokens: 4000
  tasks: 3
  commits: 3
plan_head_before: 2652eb3275481416831e5e0e27d44e4a9dd73dba
plan_head_after: 8d0d4b2fc492961758dd4fe0feca3dca4973a489
duration: "~25 min (one history run, one full-suite run in the CI image)"
completed: 2026-12-02
---

# Phase 1 Plan 09: TEST-01 selector hardening, part B (History, dashboard, device-map, auth) Summary

History tabs, panes and flag filters now carry app-owned `data-cy` hooks and `history.spec.js` selects only through them; the dashboard, device-map and auth specs were already mostly app-owned and needed four small residual fixes. The full suite passes under Cypress 16 in the CI image at 100 tests / 90 passing / 0 failing / 10 pending, and `yarn test:unit` exits 0.

## Tasks

| # | Task | Result | Commit |
|---|------|--------|--------|
| 1 (tracer) | History tab/pane/flag hooks; history.spec.js on data-cy only | `history.spec.js` 15/15 green under Cypress 16 in the CI image | `ef771dd` |
| 2 | Dashboard hook on Visits.vue; device-map untouched | metric cards, recent widgets and map hook already existed; added `checkins-card` for the last `.card` selector | `e0f10db` |
| 3 | Residual framework selectors in login / deep-link | `.alert-danger`, `.table.table-striped`, `.page-top-line h1` replaced by `login-error`, `user-row`, `admin-users-title`; scoped banned grep 0; full suite 100/90/10 | `8d0d4b2` |

## What changed

- **History.vue**: `:title-link-attributes` `tab-audit-log` on the Audit Log tab (01-08's `tab-build-log` kept untouched), plus `pane-audit` / `pane-build` wrapper divs. The flag filter group already had `data-cy=flag-filter`; its inputs are driven via `input[value=...]`.
- **history.spec.js**: 10 `.nav-tabs` lines, 8 `.tab-pane` lines and 3 `.custom-control` lines replaced with `[data-cy=tab-*]`, `[data-cy=pane-*]` and `input[value=danger]` `.check/.uncheck({ force: true })`. The console.error stub stays for 01-10.
- **dashboard.spec.js / Visits.vue**: `contains('.card', 'Device Check-ins')` becomes `[data-cy=checkins-card]`.
- **login.spec.js / Login.vue**, **deep-link.spec.js / AdminUsers.vue**: three framework-class selectors replaced with hooks.
- **device-map.spec.js, oauth-return.spec.js, auth-extras.spec.js, support-smoke.spec.js**: reviewed, no change needed. `[role=img]` and `svg` in device-map.spec.js are left as ARIA/structural selectors. Element-id selectors (`#username`, `#forget-password`, `#reset-email`) and app-owned form classes (`.forget-form`, `.register-form`, `.page-title`) are app-owned and were left.
- `DeviceMap.vue` is unmodified (`git diff --quiet` clean).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Hooks outside the plan's `files_modified`**
- **Found during:** Task 3
- **Issue:** `login.spec.js` and `deep-link.spec.js` select the login error alert, the Users table row and the Users page title by BS4/theme classes, and Login.vue / AdminUsers.vue were not listed in `files_modified`.
- **Fix:** One `data-cy` attribute added to each (`login-error`, `admin-users-title`); the Users rows reuse 01-08's `user-row`. No displayed behaviour changes.
- **Commit:** `8d0d4b2`

## Notes

- The Users-page `deep-link` assertions run only with admin credentials (`CYPRESS_ADMIN_USER`/`CYPRESS_ADMIN_PASS`), so they are among the 10 pending in CI; the rewritten selectors map one-to-one onto the existing hooks.
- TEST-01 stays partial: 01-10 and 01-13 own the remaining specs and the console.error spy conversion.
- `.planning/` ledger note: the plan commit base was recorded from `HEAD` at start (`2652eb3`); the per-plan ledger file was not created because commit 0c was applied by hand.

## Known Stubs

None.

## Threat Flags

None. Test hooks and spec selectors only; no endpoints, auth paths or schema changes.

## Self-Check: PASSED

- FOUND commits: ef771dd, e0f10db, 8d0d4b2 (ancestors of HEAD)
- Scoped banned-selector grep over the 8 specs: 0
- `git diff --quiet -- vue/src/components/DeviceMap/DeviceMap.vue`: clean
- `yarn test:ci` in the CI image: exit 0, 100 tests / 90 passing / 0 failing / 10 pending; `yarn test:unit` exit 0
