---
phase: 01-spikes-parity-oracle-dead-code-cleanup-on-vue-2
plan: 13
subsystem: console-vue2-test-oracle
tags: [test-01, cypress, data-cy, selector-hardening, confirm-dialog, vue2]
requires: [01-07, 01-08]
provides:
  - "Enviros bulk-delete confirm (the 10th msgBoxConfirm site) routed through utils/confirmDialog.js"
  - "data-cy hooks: repos-table, repo-add, repo-delete, repositories-error, repo-create-*; apikeys-table, apikey-add, apikey-delete, apikeys-error, apikey-create-alias, apikey-result-modal, apikey-created-value, apikey-copy; channels-table, channel-add, channel-delete, channels-error, channel-create-*; transformer-editor-alias/body/save/back/error/unsaved"
  - "repositories, enviros and transformers specs on data-cy only (plus the shared cy.confirmOk/confirmCancel)"
affects: [phase-3]
tech-stack:
  added: []
  patterns:
    - "A shared List component takes data-cy from its caller (Vue 2 attribute fall-through lands on the table, or on the loading div while loading)"
    - "Single b-form-checkbox hooks are selected as input[data-cy=..] and checked with force"
key-files:
  created: []
  modified:
    - vue/src/pages/Repositories/Repositories.vue
    - vue/src/pages/Apikeys/Apikeys.vue
    - vue/src/pages/Channels/Channels.vue
    - vue/src/pages/Enviros/Enviros.vue
    - vue/src/pages/Transformers/TransformerEditor.vue
    - vue/cypress/integration/repositories.spec.js
    - vue/cypress/integration/enviros.spec.js
    - vue/cypress/integration/transformers.spec.js
    - vue/tests/unit/transformers-enviros.cjs
    - vue/tests/unit/audit-gaps-v118.cjs
key-decisions:
  - "The Enviros delete confirm is covered end to end by one new test inside the existing enviros.spec.js (cancel sends nothing, OK sends one DELETE /env). The plan's key_link requires cy.confirmOk() in the enviros spec and the routed site had no Cypress coverage, so the suite is 105 tests, not 104. No new spec file."
  - "Apikeys and Channels have no Cypress spec and Repositories has no delete confirm; none was invented (plan: no net-new spec, no behaviour change)."
requirements-completed: [TEST-01]
status: complete
estimate:
  tokens: 40000
actuals:
  tokens: 9000
  tasks: 2
  commits: 2
plan_head_before: bd057a4c76b3c10098de987a6b166f8609bacf54
plan_head_after: 2eb6621507a7a4500cd5bd83436b8a0e89cc83f1
duration: "~25 min (one tracer run, one targeted run, two full unit+Cypress runs in the CI image)"
completed: 2026-12-02
---

# Phase 1 Plan 13: TEST-01 selector hardening, part A2 (CRUD pages + Transformers) Summary

The CRUD pages and the Transformers page/editor now carry `data-cy` hooks, the Enviros bulk-delete confirm (the tenth `msgBoxConfirm` site) goes through the shared `confirmDialog.js`, and the three specs that exist (repositories, enviros, transformers) select via `data-cy` only. `yarn test:unit && yarn test:ci` passes in the CI image (Cypress 16, Node 24): 105 tests, 95 passing, 0 failing, 10 pending, no `[Vue warn]`. This is the last TEST-01 plan.

## Tasks

| # | Task | Result | Commit |
|---|------|--------|--------|
| 1 (tracer) | Repositories hooks + spec on data-cy | `repositories.spec.js` 2/2 green under Cypress 16 in the CI image | `2c564ae` |
| 2 | Apikeys/Channels/TransformerEditor hooks; Enviros confirm via confirmDialog; enviros/transformers specs; unit tests adapted | scoped banned-selector grep 0; full unit + Cypress run green | `2eb6621` |

## What changed

- **Repositories**: `List` receives `data-cy="repos-table"`; add/delete buttons, page error alert and the create-dialog fields have hooks. The spec no longer uses `table.table`, `.alert-danger` or button-text selectors.
- **Apikeys / Channels**: add/delete buttons, table, error alert, create fields and the one-time-key modal (value input, copy button) have hooks.
- **TransformerEditor**: alias, body, save, back, error and unsaved-changes hooks. Its leave guard stays in `confirmLeave.js` (no edit).
- **Enviros**: `deleteSelected` calls `confirmDialog(this, text, {...})`, same options as before, so the buttons carry `confirm-ok`/`confirm-cancel`. The new spec test selects the row checkbox via `input[data-cy=enviro-select]`, cancels, then confirms and asserts one `DELETE /env` with `{ names: ['ssid'] }`.
- **Transformers spec**: row checkboxes are `input[data-cy=transformer-select]`; the comment that mentioned `custom-control` was reworded.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing coverage] Enviros delete confirm had no Cypress test**
- **Found during:** Task 2
- **Issue:** the plan's key_link says the enviros spec selects the delete confirm via `cy.confirmOk()`, but `enviros.spec.js` had no delete test, so the routed tenth site was only unit-tested.
- **Fix:** one new test in the existing `enviros.spec.js` (no new spec file). The suite total is therefore 105 / 95 passing / 10 pending, not the 104 / 94 the orchestrator expected.
- **Files modified:** `vue/cypress/integration/enviros.spec.js`, `vue/tests/unit/audit-gaps-v118.cjs` (the Y1 hygiene pin for `enviros.spec.js` went from 2 tests to 3)
- **Commit:** `2eb6621`

**2. [Rule 3 - Blocking] Unit tests evaluate the touched components**
- **Found during:** Task 2 (`yarn test:unit`)
- **Issue:** `transformers-enviros.cjs` F2 compared Enviros confirm options with plain-string titles and now receives VNode titles; `audit-gaps-v118.cjs` P3c rejected a hook on the create-dialog alert.
- **Fix:** the Enviros harness normalises VNode titles to text and asserts the `confirm-ok`/`confirm-cancel` hooks; `CONFIRM_ONE` gains `id: 'confirm-dialog'`. The `repo-create-error` hook was dropped (no spec needed it).
- **Commit:** `2eb6621`

### Plan assumptions that did not match the tree (no action needed)

- `apikeys.spec.js` and `channels.spec.js` do not exist, so only 3 of the plan's 5 specs were rewritten. Apikeys and Channels still got their hooks; no spec was created (plan: no net-new spec).
- `Repositories.vue` has no delete confirmation (it deletes the selection directly), so the tracer's `cy.confirmOk()` path does not apply there. No confirm was added: that would be a behaviour change.
- `Transformers.vue` and the transformers spec were already on `data-cy`; only the checkbox selectors and one comment remained.
- The plan's tracer grep for `confirmOk` in `repositories.spec.js` therefore does not match; its intent (hooks present, spec green) is met.

## Known Stubs

None.

## Threat Flags

None. Hooks, a test and a confirm-helper reroute only; no endpoints, auth paths or schema changes.

## Self-Check: PASSED

- FOUND commits: 2c564ae, 2eb6621 (ancestors of HEAD)
- Scoped banned-selector grep over repositories/enviros/transformers specs: 0
- `yarn test:unit && yarn test:ci` in the CI image: exit 0, 105 tests / 95 passing / 0 failing / 10 pending; no `Vue warn` in the log
