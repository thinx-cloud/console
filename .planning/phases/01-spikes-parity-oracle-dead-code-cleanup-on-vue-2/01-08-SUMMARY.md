---
phase: 01-spikes-parity-oracle-dead-code-cleanup-on-vue-2
plan: 08
subsystem: console-vue2-test-oracle
tags: [test-01, cypress, data-cy, selector-hardening, confirm-dialog, vue2]
requires: [01-06, 01-07]
provides:
  - "vue/src/utils/confirmDialog.js: shared $bvModal.msgBoxConfirm wrapper (id confirm-dialog, VNode OK/Cancel titles with data-cy=confirm-ok / confirm-cancel)"
  - "vue/src/utils/confirmLeave.js routed through confirmDialog (DeviceDetail + TransformerEditor guards need no per-page hooks)"
  - "cy.confirmOk() / cy.confirmCancel() support commands"
  - "data-cy hooks: devices-table, transfer-ok/cancel, push-config-enviros/-reset/-ok/-cancel, device-transfer-*/device-transformer-*, transfer-mig-*, Profile tab-*/pane-*/notif-*, users-table/user-row/session-revoke/impersonate, build-log-close, tab-build-log, Header toggle-class settings-dropdown-toggle"
  - "6 specs (devices, device-detail, rsakeys, profile, admin, build-log-search) on data-cy only"
affects: [01-09, 01-10, 01-13, phase-3]
tech-stack:
  added: []
  patterns:
    - "Confirm dialogs go through utils/confirmDialog.js; specs click [data-cy=confirm-ok] / [data-cy=confirm-cancel] via cy.confirmOk()/confirmCancel()"
    - "Declarative b-modal footers use the modal-footer slot with explicit data-cy buttons"
    - "Single checkboxes: input[data-cy=..]; grouped: group data-cy + input[value=..], checked with force"
key-files:
  created:
    - vue/src/utils/confirmDialog.js
    - vue/tests/unit/confirm-dialog-dep.cjs
  modified:
    - vue/src/utils/confirmLeave.js
    - vue/cypress/support/commands.js
    - vue/src/pages/Devices/Devices.vue
    - vue/src/pages/Devices/DeviceDetail.vue
    - vue/src/pages/Rsakeys/Rsakeys.vue
    - vue/src/pages/Profile/Profile.vue
    - vue/src/pages/AdminUsers/AdminUsers.vue
    - vue/src/components/Header/Header.vue
    - vue/src/components/BuildLogDialog/BuildLogDialog.vue
    - vue/src/pages/History/History.vue
    - vue/cypress/integration/{devices,device-detail,rsakeys,profile,admin,build-log-search}.spec.js
    - vue/tests/unit/{audit-gaps-v118,build-log-search,close-out-v118,deploy-key-actions,device-list-parity,device-settings,milestone-v116,transformers-enviros}.cjs
key-decisions:
  - "cy.confirmOk()/confirmCancel() wait for the enclosing button to be enabled before clicking the span hook: BootstrapVue disables both msgBox buttons while the modal transitions, and a click on a span inside a disabled button is swallowed without Cypress noticing (the first tracer run failed exactly this way)."
  - "The hook is a span inside each button (A3 held: the click bubbles to the button); the modal-class-scoped fallback was not needed."
  - "confirmDialog falls back to plain-text titles when the vm has no $createElement, so bare-object vms in the unit tests keep working."
requirements-completed: []
requirements-partial: [TEST-01]
status: complete
estimate:
  tokens: 50000
actuals:
  tokens: 14000
  tasks: 3
  commits: 4
plan_head_before: 63563cb5581d80416636598aaa8610e63bd91159
plan_head_after: 5b866c15e43f185c464b190fe05411edfe7ad48e
duration: "~2 h (five CI-image runs: tracer x3, two full-suite runs, plus unit-test repairs)"
completed: 2026-12-02
---

# Phase 1 Plan 08: TEST-01 selector hardening, part A (confirm/modal-dense specs) Summary

The six confirm- and modal-dense specs now select only `data-cy` hooks, built on one shared confirm dialog (`utils/confirmDialog.js`) and `cy.confirmOk()`/`cy.confirmCancel()`. The full suite passes under Cypress 16 in the CI image at 100 tests / 90 passing / 0 failing / 10 pending, and `yarn test:unit` passes.

## Tasks

| # | Task | Result | Commit |
|---|------|--------|--------|
| 1 (tracer) | confirmDialog.js, confirmLeave.js routed through it, cy.confirmOk/confirmCancel, proven on the Devices revoke flow | `devices.spec.js` 12/12 green under Cypress 16 in the CI image | `1314652` |
| 2 | Route the other confirm sites through the helper; add data-cy hooks to DeviceDetail, Rsakeys, Profile, Header, AdminUsers (and BuildLogDialog, History tab) | Hook grep passes | `47250f5` |
| 3 | Rewrite the 5 remaining specs to data-cy only | Scoped banned-selector grep over the 6 specs: 0; full suite 100/90/10 | `bcfa3ab` |
| fix | Adapt the unit tests that evaluate the touched components | `yarn test:unit` exit 0 | `5b866c1` |

## What changed

- **Confirm sites routed through `confirmDialog`** (9 owned): Devices revoke and bulk revoke, DeviceDetail revoke, Rsakeys delete-row and delete-selected, Profile delete-account, AdminUsers revoke and impersonate. DeviceDetail and TransformerEditor confirm-on-leave go through `confirmLeave.js`, which now calls `confirmDialog`. Enviros (the tenth) stays for 01-13.
- **Specs**: 12 `.modal-footer` hits and every `.custom-control-label`, `.nav-tabs`, `.nav-link` and `.tab-pane` selector are gone from the six specs. Tables are selected via `devices-table` / `users-table`, the Admin tab absence via `[data-cy=tab-admin]` `should('not.exist')`, the settings dropdown via the app-owned `.settings-dropdown-toggle` (D7).
- **Checkboxes** use `input[data-cy=..]` (Profile notifications, DeviceDetail auto-update) or the group `data-cy` plus `input[value=..]` (push-config, transformer checkboxes), checked with `{ force: true }`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Confirm click swallowed while the modal transitions**
- **Found during:** Task 1 (tracer run: DEVI-05/06 timed out waiting for the revoke request)
- **Issue:** BootstrapVue sets `disabled` on the OK/Cancel buttons while `isTransitioning`. The hook is a span inside the button, and Cypress's actionability check passes on the span, so the click bubbled to a disabled button and did nothing. The old `.btn-danger` selector targeted the button itself and so was refused until enabled.
- **Fix:** `cy.confirmOk()`/`confirmCancel()` first assert `closest('button')` `should('be.enabled')`.
- **Files modified:** `vue/cypress/support/commands.js`
- **Commit:** `1314652`

**2. [Rule 3 - Blocking] Unit tests evaluate the touched components with imports stripped**
- **Found during:** the first full-suite run (`milestone-v116` failed, then `device-list-parity` and `transformers-enviros` hung)
- **Issue:** the tests strip `import` lines and inject named dependencies, so `confirmDialog` was undefined. Their option assertions also compared a VNode `okTitle` to a string; a failed `assert.deepEqual`/`equal` on a VNode tried to print its circular tree and ran the process out of memory (exit 137 in the CI container).
- **Fix:** `tests/unit/confirm-dialog-dep.cjs` evaluates the real helper and is added to each loader; mocks normalise VNode titles to text and assert the `confirm-ok`/`confirm-cancel` hooks and the `confirm-dialog` id; `confirmDialog` falls back to plain titles for a vm without `$createElement`.
- **Files modified:** the eight unit test files listed above plus `confirmDialog.js`.
- **Commit:** `5b866c1`

**3. [Rule 3 - Blocking] Hooks outside the plan's `files_modified`**
- **Found during:** Task 2/3
- **Issue:** `build-log-search.spec.js` needs the History "Build Log" tab hook and the BuildLogDialog Close button hook, in files the plan does not list.
- **Fix:** `History.vue` gets only `:title-link-attributes="{ 'data-cy': 'tab-build-log' }"` (01-09 adds the rest of its hooks and should treat this one as present); `BuildLogDialog.vue` gets a `modal-footer` slot with `data-cy="build-log-close"`.
- **Commit:** `47250f5`

**4. [Rule 1 - Bug] Dropped an unneeded hook**
- A `modal-footer` slot added to the Rsakeys created-key modal broke the unit assertion "one copy button" (K14) and no spec needed it, so it was removed (`5b866c1`).

## Notes

- `admin.spec.js` rewrites are not exercised in CI: the whole suite skips without `CYPRESS_ADMIN_USER`/`CYPRESS_ADMIN_PASS` (4 of the 10 pending). The selectors map one-to-one onto the new `users-table`, `user-row`, `session-revoke` and `impersonate` hooks.
- The plan names the AdminUsers sites "session-revoke, impersonate-exit"; the code has revoke and impersonate confirms, both routed.
- DeviceDetail has its own revoke confirm (not named in the plan's list); it is routed too, which is what makes the count 9 owned sites.
- TEST-01 stays partial: 01-09, 01-10 and 01-13 own the remaining specs.

## Known Stubs

None.

## Threat Flags

None. Hooks and test helpers only; no endpoints, auth paths or schema changes.

## Self-Check: PASSED

- FOUND: vue/src/utils/confirmDialog.js, vue/tests/unit/confirm-dialog-dep.cjs
- FOUND commits: 1314652, 47250f5, bcfa3ab, 5b866c1 (all ancestors of HEAD)
- Scoped banned-selector grep over the six specs: 0
- `yarn test:unit && yarn test:ci` in the CI image: exit 0, 100 tests / 90 passing / 0 failing / 10 pending
