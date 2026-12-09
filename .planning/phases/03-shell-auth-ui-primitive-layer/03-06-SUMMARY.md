---
phase: 03-shell-auth-ui-primitive-layer
plan: 06
subsystem: ui
tags: [vue3, wrappers, alert, tabs, checkbox, freeze-gate, parity, cypress]
status: complete

requires:
  - phase: 03-shell-auth-ui-primitive-layer
    provides: "03-04 theme (alert, tabs, checkbox CSS); 03-05 contract harness (contract/main.js, /contract/index.html), the shared fail-on-[Vue warn] hook"
provides:
  - "AppAlert: show/variant/dismissible API, dismissed emitted once from BAlert's close event, re-show on show false->true"
  - "AppTabs/AppTab: v-model:index (number) and v-model:id (string) as separate props, stable explicit ids, title-link-attributes alias"
  - "AppCheckbox/AppCheckboxGroup: change(value) never an Event, native-change re-emit, v-model plumbing for boolean/array/unchecked-value"
  - "check-vue2-constructs.cjs narrowed: @dismissed allowed on app-alert/app-modal, still banned on b-alert/b-modal (D3-11, Vue2-Freeze: parity-fix)"
  - "check-source-contract.cjs rule page-primitive-import: useModal/useToast/BModal/BToast imports and tags banned outside src/ui (D3-11)"
  - "contract harness /wrappers route + wrappers.spec.js (18 cases)"
affects: [03-07, 03-08, 03-09, 05, 06, 07]

actuals:
  tokens: 14000
  tasks: 2
  commits: 3
plan_head_before: 96c0b5f
plan_head_after: 4338df762f0df6bb6d1f32d8aebb40067614c2a4

tech-stack:
  added: []
  patterns:
    - "wrapper keeps a local copy of its model so it works with no v-model and with a one-sided v-model"
    - "BTabs finds tabs by vnode type, so AppTabs rewrites AppTab vnodes into BTab vnodes in its slot"
    - "forwarded render-function slots are wrapped in withCtx (BTabs calls its slot from a watcher too)"
    - "tag-scoped, multi-line construct pattern in the Vue 2 gate"

key-files:
  created:
    - vue/next/src/ui/AppAlert.vue
    - vue/next/src/ui/AppTabs.vue
    - vue/next/src/ui/AppTab.vue
    - vue/next/src/ui/AppCheckbox.vue
    - vue/next/src/ui/AppCheckboxGroup.vue
    - vue/next/cypress/integration/wrappers.spec.js
  modified:
    - vue/next/contract/main.js
    - vue/next/tests/contract/check-source-contract.cjs
    - vue/scripts/check-vue2-constructs.cjs
    - vue/scripts/fixtures/vue2-constructs-seed.vue

key-decisions:
  - "AppTabs is a render-function component that rewrites AppTab children to BTab vnodes: BTabs filters its slot by `type === BTab`, so a wrapper component in the slot would leave the first tab inactive."
  - "AppTabs keeps its own copy of index and id, because BTabs treats a model as controlled as soon as the prop and its update handler are passed, and the wrapper always passes both."
  - "AppCheckbox emits `change` from update:modelValue (the value BFormCheckbox computed, including the new array) and `native-change` from the DOM change; unchecked-value defaults to false."
  - "The page-import ban lives in tests/contract/check-source-contract.cjs (not frozen, already in test:unit and test:contract) and also bans the <b-modal>/<b-toast> tags, since the auto-resolver makes a tag need no import."
  - "The gate narrow is tag-scoped and scans the whole opening tag (multi-line), so a `<b-modal` split across lines is still caught."

requirements-completed: [UI-03]
---

# Phase 3 Plan 06: alert / tabs / checkbox wrappers and the frozen construct-gate narrow Summary

`AppAlert`, `AppTabs`/`AppTab` and `AppCheckbox`/`AppCheckboxGroup` absorb the `@dismissed` removal, the `b-tabs` id-vs-index `v-model` split and the checkbox native-`Event` drift, and are proven in headless Electron through the 03-05 harness (18 Cypress tests, 0 `[Vue warn]`). The Phase-1 construct gate now allows `@dismissed` on the Vue 3 wrappers while still banning it on `b-alert`/`b-modal`, and a new source-contract rule keeps pages from importing the per-call bootstrap-vue-next primitives.

## Task ledger

| Task | Name | Commit | Key files |
|------|------|--------|-----------|
| 2 (frozen tree) | **Narrow the `@dismissed` construct gate - carries `Vue2-Freeze: parity-fix`** | `5cab2df` | `vue/scripts/check-vue2-constructs.cjs`, `vue/scripts/fixtures/vue2-constructs-seed.vue` |
| (D3-11 add-on) | page-import ban `page-primitive-import` | `08fa669` | `vue/next/tests/contract/check-source-contract.cjs` |
| 1 | AppAlert / AppTabs / AppTab / AppCheckbox / AppCheckboxGroup + harness + `wrappers.spec.js` (UI-03) | `4338df7` | `vue/next/src/ui/App{Alert,Tabs,Tab,Checkbox,CheckboxGroup}.vue`, `contract/main.js`, `cypress/integration/wrappers.spec.js` |

Measured: 3 commits, `plan_head_before 96c0b5f`, `plan_head_after 4338df762f0df6bb6d1f32d8aebb40067614c2a4`. The tasks were committed out of plan order (gate narrow, then the ban, then the wrappers) because the first two did not depend on the wrappers; the wrappers contain no `@dismissed`, so every intermediate commit is green.

**The one deliberate frozen-tree edit of the phase is `5cab2df`.** It is the only commit under `vue/` (outside `vue/next`) in this plan and its body carries, verbatim: `Vue2-Freeze: parity-fix narrow construct gate to allow @dismissed on Vue 3 wrappers`. `node vue/scripts/check-vue2-freeze.cjs --strict` -> `OK: 3 in-scope commit(s) since vue2-frozen, all trailered`, exit 0. The 13 byte-frozen copies are untouched (`drift-guard OK: 13/13 byte-identical`).

## What was built

- **`AppAlert.vue`** (Options API over `BAlert`). Props `show`, `variant` (default `info`), `dismissible`; local `visible` bound with `v-model`; `watch.show` copies the prop in, so false -> true re-shows after a dismissal. `@close` -> `visible = false` + `$emit('dismissed')`. `emits: ['dismissed']` only. `close` is BAlert's cancelable event for the close-button click only (the `show`-prop and `modelValue` hide paths do not fire it), which is why a parent that clears `show` in its own `dismissed` handler never loops: the test counts `1` and stays `1`. Class, `data-cy` and the `default`/`title`/`close` slots fall through/forward.
- **`AppTabs.vue` / `AppTab.vue`.** `AppTabs` is a render function around `BTabs`. Props `index` (Number) and `id` (String) map to BTabs' `index` and `modelValue`; each has a local copy, so tabs switch with neither, either or both bound. Plain `v-model` is never exposed. `AppTab` requires `id`; `AppTabs` flattens fragments/comments in its slot and rewrites each `AppTab` vnode into a `BTab` vnode (`toBTabProps`, exported from `AppTab.vue`), mapping Vue 2's `title-link-attributes` to `titleLinkAttrs`; `data-cy` lands on the pane, `title-link-*` on the tab button, `content-class`/`active` pass through. A missing id logs `[AppTabs] <AppTab> needs an explicit, stable id`.
- **`AppCheckbox.vue` / `AppCheckboxGroup.vue`.** `modelValue` in, `update:modelValue` out. `change` is emitted from BFormCheckbox's `update:modelValue` with the value it computed (boolean, `value`/`unchecked-value`, or the new array); the DOM event is re-emitted as `native-change`. `unchecked-value` defaults to `false`. Local copy of the model, so no v-model still toggles. `value`, `disabled`, `aria-label`, `switch(es)`, `options`, `stacked`, `data-cy` (on the `<input>`, or the group element) and slots pass through. The group's native `change` bubbles to its root and is re-emitted as `native-change`.
- **Harness.** `contract/main.js` gained a `/wrappers` route (`WrappersPage`) with a `Wrappers` link on the home page: `:show` and `v-if` alerts with a parent that clears its own state, a tabs block with a conditional Admin tab and both v-models plus a kebab `title-link-attributes` tab, and single/disabled/unchecked-value/array/no-v-model checkboxes and a group, each logging `{ kind, value }` of what its `change` handler received so an `Event` is recognisable.
- **Gate narrow (`5cab2df`).** In `check-vue2-constructs.cjs` the `dismissed-event` pattern gained a `tags` regex `<(?:b-alert|b-modal|BAlert|BModal)(?=[\s/>])(?:"[^"]*"|'[^']*'|[^>"'])*`; the `@dismissed|v-on:dismissed` text is searched inside matching opening tags only (so a tag split over lines is caught and reported at the attribute line). Every other construct pattern is unchanged. Seed fixture: the old `<child-box ... @dismissed>` line no longer counts; it now holds a single-line `<b-alert @dismissed>`, a multi-line `<b-modal ... @dismissed>` (expected `dismissed-event=2`) and an `<app-alert @dismissed>` that must not count. Selftest grew six cases (app-alert green, multi-line app-modal green, b-alert red, `<BAlert v-on:dismissed>` red, multi-line b-modal red at the attribute line, `<b-alert-extra>` not a prefix match); the clean fixture now includes wrapper tags.
- **Page-import ban (`08fa669`).** `check-source-contract.cjs` rule `page-primitive-import`: outside `src/ui/`, an import of `useModal`, `useToast`, `useModalController`, `useToastController`, `BModal`, `BToast`, `BModalOrchestrator`, `BToastOrchestrator`, `BOrchestrator` from `bootstrap-vue-next` (named, multi-line, `as` alias, subpath) or a `<b-modal>`/`<b-toast>`/`<BModal>`/`<BToast>` tag is a violation. Pages import only `confirm`/`confirmLeave`/`notify`/`copied`/`showModal`/`hideModal`/`AppModal` from `src/ui`. It runs in `test:unit` (selftest, 65 cases now) and in `test:src` / `test:contract`.

## UI-03 evidence (wrappers.spec.js, 18/18, Electron 150, Cypress 16.3.0 in `thinxcloud/console-build-env:vue`)

Final run together with the four 03-05 specs: **52/52** (wrappers 18, confirm 14, notify 5, app-modal 10, rollbar-redaction 5), the shared fail-on-`[Vue warn]` hook enforcing, no warning.

| Wrapper | Cases (all pass) |
|---------|------------------|
| AppAlert (6) | variant/class/`data-cy`/`role=alert` passthrough and a close control; `dismissed` exactly once on the close click and stays 1 after 300 ms; re-show on `show` false -> true, then dismiss again (count 2); parent `show=false` hides without `dismissed` (count 0); no `button` in a non-dismissible alert; `v-if` mode (parent removes it on `dismissed`, toggling brings it back) |
| AppTabs/AppTab (5) | first tab selected, `data-cy=tab-*` on the buttons (camel and kebab `title-link-attributes`), `data-cy=pane-*` + `id` on the panes; tab click updates `v-model:index` (1) and `v-model:id` (`t-admin`); parent sets index 2 -> third tab; parent sets id `t-three` -> index 2; removing the conditional Admin tab keeps `t-three`'s id (`aria-controls`, pane `id`), clicking it gives id `t-three` / index 1 (by id, not index), and restoring Admin leaves the ids alone |
| AppCheckbox/Group (7) | `data-cy`/`aria-label` on the `<input>` and slot text; `change(true)` then `change(false)` recorded as `kind: boolean` (never `Event`) and `native-change` count 2; `disabled` reaches the `<input>` and nothing is emitted; `unchecked-value` (`on`/`off` strings); no v-model still toggles and emits; array model with `value` -> `['a']`, `['a','b']`, `['b']` as arrays; group -> `['x']`, `['x','z']`, `['z']` arrays |

Other gates: `yarn test:unit` green (source-contract selftest 65 passed, drift-guard 13/13); `NODE_ENV=production VUE_APP_BUILD_HASH=abcdef0 ENVIRONMENT=production yarn build` then `yarn test:contract` green (`page-primitive-import=0`, `dist-contract OK`, CSP PASS); `node vue/scripts/check-vue2-constructs.cjs --selftest` 26 passed; `check-vue2-constructs` over `vue/next/src` OK, 0 constructs; `check-vue2-freeze --strict` exit 0.

## must_haves outcomes

| Truth | Outcome |
|-------|---------|
| AppAlert API, `dismissed` once, re-show, no close when not dismissible | met (6 AppAlert cases) |
| AppTabs `v-model:index` + `v-model:id`, `title-link-attributes`, stable ids with a conditional tab | met (5 tab cases) |
| AppCheckbox/Group `change` is a value not an `Event`, `native-change`, v-model for boolean/array/unchecked-value, disabled | met (7 checkbox cases); see deviation 3 for what "disabled blocks toggling" proves |
| Gate narrowed: allowed on wrappers, banned on `b-alert`/`b-modal`, trailer, seed fixtures discriminate | met (`5cab2df`; selftest red/green) |
| No `[Vue warn]`, spec passes, `vue/next/src` passes `--enforce` | met |

Prohibitions honoured: AppAlert declares `dismissed` only; plain `v-model` is never exposed on AppTabs; AppCheckbox never emits an `Event` from `change`; the gate edit is its own `Vue2-Freeze: parity-fix` commit and touches only the pattern and its fixture/selftest; `@dismissed` stays banned on the library tags.

Threat T-03-11 (narrowed gate must not open a hole): mitigated. The pattern is scoped, not removed; the selftest proves `<b-alert>`, `<BAlert>` and a multi-line `<b-modal>` still go red and `<b-alert-extra>` is not matched by prefix; the edit is isolated and trailered.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] A wrapper component in BTabs' slot hides every tab from BTabs**
- **Found during:** Task 1 design (BTabs source read) and confirmed by the harness.
- **Issue:** the plan sketches AppTabs/AppTab as thin wrappers mapping props. BTabs picks its tabs with `tab.type === BTab` on its slot vnodes; an `AppTab` vnode is not one, so the first tab is never activated.
- **Fix:** `AppTabs` rewrites `AppTab` vnodes to `BTab` vnodes (`toBTabProps`); `AppTab` stays as the validated, documented marker and a fallback that renders the same `BTab`.
- **Files:** `AppTabs.vue`, `AppTab.vue`. **Commit:** `4338df7`.

**2. [Rule 1 - Bug] Controlled models and render-function slots**
- **Found during:** Task 1, first Cypress run (`Maximum recursive updates exceeded in component <BTabs>` and `Slot "default" invoked outside of the render function`).
- **Issue:** (a) BTabs calls its default slot from a watcher as well as from render, so forwarded slot functions must be `withCtx`-wrapped; (b) a fresh `title-link-attrs` object on every render is a new BTab prop value every time and loops BTabs (the Vue compiler hoists constant literals in real templates, so pages are not affected, but the harness built the object in a render function).
- **Fix:** `withCtx` on the forwarded slots in `AppTabs`; the harness hoists the title-link objects to constants and wraps its tabs slot in `withCtx`.
- **Commit:** `4338df7`.

**3. [Plan choice] `disabled` assertion and the `not.exist` -> `not.be.visible` change**
- A scripted `click({ force: true })` can still flip a disabled checkbox (the browser only blocks real input), so the spec asserts what the wrapper controls: `disabled` reaches the `<input>`, it is not checked, and nothing was emitted. BAlert keeps its element in the DOM (display none) after a hide unless the parent removes it, so dismissed/hidden alerts are asserted `not.be.visible` (the `v-if` case asserts `not.exist`).

**4. [Plan choice] `title-link-attributes`**
- The plan and UI-SPEC say `title-link-attributes` (the Vue 2 name); bootstrap-vue-next's prop is `title-link-attrs`. Both spellings are accepted and mapped, so pages port unchanged.

**5. [Plan choice] TDD order and commit split**
- The spec was written before the wrappers. The red run happened only as the first Cypress run against the half-built page (the tabs recursion above); there is no committed red state. The plan lists Task 1 as one commit, so spec, wrappers and harness are one commit. The page-import ban (a D3-11 directive in the hand-off, left to this plan by 03-05) is a third commit in `check-source-contract.cjs`, outside the plan's `files_modified`.

**6. [Rule 3 - Blocking] Verify commands are not valid Cypress invocations**
- `bash scripts/run-oracle.sh wrappers` and `node scripts/check-vue2-constructs.cjs --selftest` from `vue/` (the plan's `cd vue/next && node ../scripts/...` runs from the wrong root, `next/src` would not resolve). Ran `bash scripts/run-oracle.sh --spec cypress/integration/<name>.spec.js --config video=false,pageLoadTimeout=240000,defaultCommandTimeout=20000` in the CI image (config overrides only, nothing committed) and the construct gate from `vue/`. A scratch Vite server plus headless Chrome (outside the repo) was used to bisect the tabs recursion.

No auth gates. No stubs: every wrapper is wired and tested, no TODO/placeholder text.

## Notes for the next plans

- **03-08 (shell frame: Layout/Sidebar/Footer/Widget/Loader):** unchanged from the 03-05 hand-off. The five component-level `bs4-` breakpoint sites in Sidebar/Header/Layout SCSS must be handled, and component SCSS must `@import '../../styles/app'` (the partial), not `theme.scss`. `Widget.vue` owns the `$listeners` hits (folded into `$attrs`).
- **Pages (Phases 5-7):** use `<app-alert show dismissible @dismissed>`, `<app-tabs v-model:index|v-model:id>` with `<app-tab id="...">` (every tab needs an explicit stable id), and `<app-checkbox v-model @change="handler('key', $event)">` where `$event` is the value. A `<b-modal>`/`<b-toast>` tag or a `useModal`/`useToast` import outside `src/ui` now fails `yarn test:src` and `test:contract`. Static `title-link-attributes="{ ... }"` literals are fine (compiler-hoisted); do not build the object in a method that runs on every render.
- The tabs element's own `id` attribute is not available on `AppTabs` (`id` is the active tab id).

## Self-Check: PASSED

- Files exist: `AppAlert.vue`, `AppTabs.vue`, `AppTab.vue`, `AppCheckbox.vue`, `AppCheckboxGroup.vue`, `wrappers.spec.js`, `check-vue2-constructs.cjs`, `check-source-contract.cjs`.
- Commits `5cab2df`, `08fa669`, `4338df7` are ancestors of HEAD; `git rev-list --count 96c0b5f..HEAD` = 3 before this SUMMARY.
- Only `5cab2df` touches `vue/` outside `vue/next`, and it carries the `Vue2-Freeze: parity-fix` trailer (`check-vue2-freeze --strict` exit 0).
