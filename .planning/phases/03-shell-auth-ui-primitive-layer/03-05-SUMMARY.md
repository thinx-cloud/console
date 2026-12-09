---
phase: 03-shell-auth-ui-primitive-layer
plan: 05
subsystem: ui
tags: [vue3, useConfirm, notify, modal, toast, rollbar, harness, cypress]
status: complete

requires:
  - phase: 03-shell-auth-ui-primitive-layer
    provides: "03-03 Rollbar plugin + scrub contract and the main.js boot order; 03-04 theme (modal/toast CSS)"
provides:
  - "confirm()/confirmLeave()/useConfirm(): slot-button confirm dialog, single-flight, outcome table verified in a browser"
  - "notify()/copied() over useToast(): 10 s default, 2 s copy, destroy in finally"
  - "showModal(id)/hideModal(id) and the AppModal declarative wrapper (lazy + unmount-lazy, dismissed re-emit, @ok preventDefault, show()/hide())"
  - "installUi(app): the single site that resolves useModal/useToast through app.runWithContext"
  - "contract/index.html + contract/main.js: dev-server-only harness (real ui/*, real Rollbar plugin, Options-API beforeRouteLeave route)"
  - "cypress specs: confirm (14), notify (5), app-modal (10), rollbar-redaction (5)"
affects: [03-06, 03-07, 03-08, 03-09]

actuals:
  tokens: 11000
  tasks: 3
  commits: 3
plan_head_before: 6760d79a9bc16e288112c960861283539cce48d4
plan_head_after: 5af0ab3019805a2a4a8fbecef11d81e76cde427a

tech-stack:
  added: []
  patterns:
    - "footer slot buttons as functional components calling scope.ok/scope.cancel, focus by selector"
    - "orchestrator controllers resolved once in installUi via app.runWithContext, cached per module"
    - "oracle fixture is a dev-server page (contract/), never a build input"
    - "fake only Date (cy.clock(now, ['Date'])) when a countdown runs on requestAnimationFrame"

key-files:
  created:
    - vue/next/src/ui/confirm.js
    - vue/next/src/ui/notify.js
    - vue/next/src/ui/modal.js
    - vue/next/src/ui/install.js
    - vue/next/src/ui/AppModal.vue
    - vue/next/contract/index.html
    - vue/next/contract/main.js
    - vue/next/cypress/integration/confirm.spec.js
    - vue/next/cypress/integration/notify.spec.js
    - vue/next/cypress/integration/app-modal.spec.js
    - vue/next/cypress/integration/rollbar-redaction.spec.js
  modified:
    - vue/next/src/main.js

key-decisions:
  - "confirm() uses custom ok/cancel slot buttons (functional components) and focus selectors, NOT VNode labels in okTitle/cancelTitle (RESEARCH F1 overturns the UI-SPEC)."
  - "install.js is the only file that calls the composables; it hands each controller to its module (installConfirm/installNotify/installModal), so `useModal()` appears once under src/ui."
  - "A thrown error in confirm() (even from an options getter) resolves false and releases the single-flight flag; notify() never rejects."
  - "Negative control is a second page mode (?control=1) with the same config and every scrub switch off, so each page has one Rollbar instance."
  - "The Rollbar dummy token reaches the harness through window.__HARNESS_ROLLBAR_TOKEN set in onBeforeLoad, never through the URL or a literal."

requirements-completed: [UI-01, UI-02, OBS-01]
---

# Phase 3 Plan 05: confirm / notify / AppModal and the Rollbar redaction oracle Summary

`useConfirm()`, `notify()`, `AppModal` and `showModal`/`hideModal` exist on the corrected C1 mechanism and are proven in headless Electron through a dev-server harness (34 Cypress tests, 0 `[Vue warn]`); the same harness rebuilds the SPIKE-02 redaction oracle and proves the live Rollbar plugin scrubs `token`, `jwt`, `api_key` and the rest before send.

## Task ledger

| Task | Name | Commit | Key files |
|------|------|--------|-----------|
| 1 | confirm/notify/modal helpers, `AppModal`, `installUi`, harness (UI-01, UI-02) | `cfe447f` | `src/ui/*`, `src/main.js`, `contract/index.html`, `contract/main.js` |
| 2 | confirm / notify / app-modal contract specs (UI-01, UI-02) | `c10d47f` | `cypress/integration/{confirm,notify,app-modal}.spec.js` |
| 3 | Rollbar redaction oracle rebuilt at browser level (OBS-01) | `5af0ab3` | `cypress/integration/rollbar-redaction.spec.js` |

Measured: 3 commits, `plan_head_before 6760d79`, `plan_head_after 5af0ab3`. (`AppModal.vue` is in Task 1's commit, not Task 2's, because the harness imports it.)

## What was built

- **`ui/confirm.js`.** Module-level `modalApi` and `open`. `confirm(message, options)` returns false at once while open; otherwise builds `OkButton`/`CancelButton` functional components (`h(BButton, { class: 'confirm-ok-btn' | 'confirm-cancel-btn', onClick: scope.ok | scope.cancel }, () => h('span', { 'data-cy': 'confirm-ok' | 'confirm-cancel' }, label))`), calls `modalApi.create({ id: 'confirm-dialog', lazy, unmountLazy, slots, focus: '.confirm-cancel-btn' | '.confirm-ok-btn', ... })`, awaits `show()`, returns `ev.ok === true`, catches to false and in `finally` clears `open` and awaits `destroy()`. `confirmLeave()` carries the verbatim Vue 2 strings with `autoFocusButton: 'cancel'`. `useConfirm()` returns the same two functions. Only the Vue 2 option keys are mapped (`title, okVariant, okTitle, cancelTitle, autoFocusButton, bodyClass, size`, plus `cancelVariant`).
- **`ui/notify.js`.** `notify(message, { type = 'success', duration = 10000 })` over `toastApi.create({ body, variant, modelValue })` with `success/error/info/warning -> success/danger/info/warning`; `destroy()` in `finally`; never rejects. `copied()` is the 2000 ms convenience.
- **`ui/modal.js`.** `showModal(id)` / `hideModal(id)` = `modalApi.get(id)?.show()/hide()` (the composable's own `show(id)` / `hide(undefined, id)` are silent no-ops on declarative modals).
- **`ui/install.js`.** `installUi(app)` calls `app.runWithContext(() => useModal())` and `useToast()` once and hands each controller to `installConfirm` / `installModal` / `installNotify`. `main.js` calls it after the Rollbar plugin and before `app.use(router)` (boot step 6, router and mount renumbered 7 and 8).
- **`ui/AppModal.vue`.** Options-API `BModal` wrapper: `lazy`/`unmountLazy` props default true, every other prop/listener falls through (so `ok-only`, `ok-title`, `ok-variant`, `size`, `title-class`, `body-class`, v-model and the `@ok` event with its `preventDefault()` payload work untouched), every slot is forwarded with its scope, `hidden` is re-emitted as `dismissed`, `show()`/`hide()` delegate to the inner ref.
- **Harness.** `contract/index.html` is not a Vite build input (`dist/` has no `contract/`, checked after the production build). `contract/main.js` boots like `src/main.js` (bootstrap -> Rollbar plugin -> `installUi` -> router -> mount) around `<BApp>`, exposes buttons plus `window.__harness`, an Options-API `/form` route whose `beforeRouteLeave() { return this.dirty ? confirmLeave() : true }`, a component that throws on `mounted`, and `reportSentinels()`. `?eager=1` adds a non-lazy modal; `?control=1` swaps the live plugin for the negative-control instance.

## UI-01 outcome table (confirm.spec.js, 14/14, Electron 150, Cypress 16.3.0)

| Trigger | Result | Test |
|---------|--------|------|
| OK (`cy.confirmOk()`, unmodified shared command) | `true`; `[data-cy=confirm-ok]` and `-cancel` found inside their `button`s; 0 `.modal` after | pass |
| Cancel (`cy.confirmCancel()`) | `false` | pass |
| Esc (after `cy.focused().should('have.class','confirm-ok-btn')`) | `false` | pass |
| Backdrop click | `false` | pass |
| Header X (`.btn-close`) | `false` | pass |
| Second `confirm()` while open | `false` for the second, first stays (1 `#confirm-dialog`), then OK resolves the first `true` | pass |
| Options getter throws | `false`, never rejects; next dialog opens and answers `true` (flag released) | pass |
| 5 open/close cycles (OK, Cancel, OK, Cancel, OK) | results `true,false,true,false,true`; after each: 0 `.modal`, 0 `#confirm-dialog`; while open exactly 1 | pass |
| `confirmLeave()` | title `Unsaved Changes`, body `You have unsaved changes. Leave anyway?`, buttons `Leave without saving` / `Keep editing`, OK is `btn-warning`; `cy.focused()` contains `Keep editing` before `{esc}` -> `false` | pass |
| Enter on the focused Keep editing | `false` | pass |
| `beforeRouteLeave` (outside `setup()`): cancel | stays on `#/form` | pass |
| `beforeRouteLeave`: OK | navigates to `#/` | pass |
| clean form | no dialog | pass |

All tests run with the shared fail-on-`[Vue warn]` hook active: 0 warnings.

## UI-02 (notify.spec.js, 5/5)

Default toast: `.toast.show` present at +9 s, absent (0 `.toast` nodes) after +11.5 s. `copied()`: present at +1.5 s, absent after +4 s. Variants: `text-bg-success`, `text-bg-danger`, `text-bg-info`, `text-bg-warning` for the default, error, info and warning triggers, each followed by 0 `.toast`. Two concurrent toasts stack (2 `.toast.show`), the 2 s one goes first, the other after 10 s, 0 nodes at the end. An unknown `type` falls back to `success`, the promise resolves `undefined` and 0 nodes remain.

## UI-01 AppModal (app-modal.spec.js, 10/10)

Lazy: `#decl-modal` and its body do not exist before `showModal`, exist while open, and are gone after `hideModal`; a modal with `lazy=false unmount-lazy=false` is in the DOM (hidden) from the start. `showModal`/`hideModal` open and close by id three times in a row; an unknown id returns `undefined` without throwing (the no-op trap is avoided because the helpers use `get(id)`). `@ok` without `preventDefault` closes; with `preventDefault()` the dialog is still visible after a 500 ms settle, and closes on the next ok once unblocked. `dismissed` is emitted exactly once after `hideModal` and once after the header close. `show()`/`hide()` on the component ref open and close it.

## OBS-01 browser redaction oracle (rollbar-redaction.spec.js, 5/5)

Harness page with the real plugin; `api.rollbar.com/api/1/item/` stubbed through `cy.intercept` (nothing leaves the machine); the 32-hex dummy token is `'ab'.repeat(16)`, handed over via `window` in `onBeforeLoad` and never in the URL; the spec contains no 32-hex literal.

- **15 sentinels absent from the serialized body (live plugin):** `token`, `jwt`, `api_key`, `apikey`, `authorization`, `owner_api_key`, `refresh_token`, `session_key`; nested `nested.token`, `nested.deep.jwt`, `nested.deep.api_key`; mixed-case `Token`; a value typed into an `<input>` (telemetry); `?token=` on the page URL; `?token=` on a `fetch` URL. The body does contain the probe message and the redaction placeholder `********`, so the assertions are not vacuous.
- **3 near-misses present:** `access_token_x`, `token_x`, `x_token` (the scrub is exact-name, not substring).
- **Negative control** (`?control=1`: same `buildRollbarConfig`, `scrubFields: []`, `scrubTelemetryInputs: false`) **leaks all 15** and the 3 near-misses, so every absence assertion above is meaningful (including the typed-input and fetch-URL telemetry paths).
- **Component error:** a component throwing on `mounted` reaches the stub through the Vue `errorHandler` with `vueInfo` (`mounted hook`), the component name and the thrown message; the page `?token=` sentinel is scrubbed there too.

03-03's Node-level proof (`tests/unit/rollbar-config.mjs`, Rollbar's own `scrub()`) is unchanged; this is the browser-level rebuild it deferred.

## must_haves outcomes

| Truth | Outcome |
|-------|---------|
| `confirm()` true only on OK; false on Cancel/Esc/backdrop/X/throw/second-call; slot buttons + `data-cy` spans + `.confirm-cancel-btn` focus; works from `beforeRouteLeave` | met (confirm.spec.js) |
| `confirmLeave()` focuses Keep editing, verbatim strings; `cy.confirmOk/Cancel` unmodified; 5 cycles, 0 `.modal`, no duplicate id | met |
| `notify()` 10 s / `copied()` 2 s, variants, destroy after hide (0 `.toast`), `.toast.show`, never rejects | met (notify.spec.js) |
| `AppModal` lazy+unmount-lazy, `dismissed`, `@ok` preventDefault, `show()/hide()`; `showModal/hideModal` | met (app-modal.spec.js) |
| Rollbar: 8 scrubFields + nested + query tokens + typed input scrubbed, 3 near-misses present, control leaks 15, `vueInfo` | met (rollbar-redaction.spec.js) |

Prohibitions honoured: no VNodes in `okTitle`/`cancelTitle`; no per-call or top-level `useModal()`/`useToast()` (one call site, `install.js`); no `focus: 'cancel'` with replaced buttons; `confirm()`/`notify()` never reject; `showModal`/`hideModal` use `get(id)`; no 32-hex literal.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Verify commands are not valid Cypress invocations**
- **Found during:** Task 1
- **Issue:** `bash scripts/run-oracle.sh confirm notify` passes bare words to `cypress run`; the wrapper forwards its arguments verbatim (same finding as 03-03).
- **Fix:** ran `bash scripts/run-oracle.sh --spec <specs> --config video=false` in the CI image (`thinxcloud/console-build-env:vue`, Node 24, Cypress 16.3.0; repo mounted read-only, container-local copy, `yarn install --frozen-lockfile --ignore-scripts`, `cypress install`). The workstation had a load average of 75-200 during the runs, so the local runs also passed `pageLoadTimeout=240000,defaultCommandTimeout=20000` (config overrides only, not committed); one cold first page load took 226 s and the 60 s default timed out on an earlier attempt. The committed `cypress.config.js` is unchanged.
- **Files modified:** none (run recipe only).

**2. [Rule 1 - Bug] `cy.clock()` with every timer faked stops toasts from showing or hiding**
- **Found during:** Task 2
- **Issue:** the plan names `cy.clock`/`cy.tick`. With a fully faked clock the toast either never gets `.show` or never hides: bootstrap-vue-next counts down on `requestAnimationFrame` against `Date.now()`, and its transitions need real timers.
- **Fix:** `cy.clock(Date.now(), ['Date'])` (fake `Date` only) plus `cy.tick`. Durations are asserted at 9 s / 11.5 s (default) and 1.5 s / 4 s (copied).
- **Commit:** `c10d47f`

**3. [Plan choice] Commit split**
- `AppModal.vue` is in the Task 1 commit (the harness imports it); Task 2's commit is the three specs. Task 3's `contract/main.js` additions (throwing component, `reportSentinels`, `?control=1`) were written with the harness, so Task 3's commit is the spec alone.

**4. [Plan choice] "second confirm()" and "create() throws" coverage**
- A real unmounted-`BApp` throw is not reproducible (`_isOrchestratorInstalled` is never reset on unmount in 1.2.4). The throw path is exercised with an options object whose `title` getter throws inside the `try`, and the test then proves the single-flight flag is released.

**5. [Plan choice] `grep -c installUi src/main.js`**
- Acceptance says 1; an import plus a call is 2 lines, so the count is 2 (the boot-order comment no longer names it). Intent met: `installUi` is wired once, after the Rollbar plugin and before the router.

No auth gates. No stubs.

## Threat Flags

None. `contract/` is dev-server-only (not in `dist/`), calls no real host, and uses a runtime-built dummy token. T-03-09 (payload disclosure) and T-03-10 (leaked `.modal`/`.toast` nodes, duplicate `#confirm-dialog`) are mitigated and asserted.

## Notes for later plans (03-06 and on)

- Pages call only `confirm`, `confirmLeave`, `notify`, `copied`, `showModal`, `hideModal` and `AppModal` from `src/ui`; none may import `useModal`, `useToast` or `BModal`.
- `showModal`/`hideModal` need `installUi(app)` to have run (it does in `main.js`); both are no-ops returning `undefined` until then.
- 03-06 can reuse the harness: add routes/components to `contract/main.js` for AppAlert/AppTabs/AppCheckbox rather than creating a second fixture. Visit `/contract/index.html`; query flags `?eager=1`, `?control=1` are harness-local.
- Harness specs wait on page load of an unbundled Vite dev server; the first visit of a cold server is slow on a loaded machine.
- The D3-11 frozen-gate narrowing (a `check-vue2-constructs`-style rule that no page imports `useModal`/`useToast`/`BModal`/`BToast`/`BAlert`/`BTabs`/`BFormCheckbox`) is not part of this plan; `vue/scripts/check-vue2-constructs.cjs` is green (0 constructs, enforcing) with the new files.

## Verification

- CI-image oracle (Node 24, Cypress 16.3.0, Electron 150): `notify.spec.js` 5/5, `app-modal.spec.js` 10/10, `confirm.spec.js` 14/14, `rollbar-redaction.spec.js` 5/5; 0 `[Vue warn]` (shared hook enforcing).
- `yarn test:unit` green (all gates, drift-guard 13/13 byte-identical).
- `NODE_ENV=production VUE_APP_BUILD_HASH=abcdef0 ENVIRONMENT=production yarn build` then, same env, `yarn test:contract`: source-contract 0 violations, `dist-contract OK` (hash abcdef0, env production), CSP gate PASS; `dist/` has no `contract/`.
- `node vue/scripts/check-vue2-constructs.cjs --enforce`: 0 constructs.
- Greps: `useModal()` appears once under `src/ui` (`install.js`); `unmount-lazy` handled in `AppModal.vue` (`unmountLazy` prop, default true); `'ab'.repeat(16)` in the redaction spec = 1; 32-hex literal in specs, harness and `src/ui` = 0.
- No environment was dumped and no real token was used.

## Self-Check: PASSED
