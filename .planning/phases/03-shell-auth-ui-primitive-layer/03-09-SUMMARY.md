---
phase: "03"
plan: 09
subsystem: vue3-shell
tags: [vue3, header, notifications, build-log, impersonation, shell, verify]
status: in-progress
tasks_complete: 2
tasks_total: 3
task_3_status: PENDING operator sign-off (checkpoint:human-verify, gate=blocking-human; resume-signal "approved")
requires:
  - 03-05 (AppModal / useModal primitive)
  - 03-06 (UI wrapper layer)
  - 03-08 (Layout/Sidebar/Footer shell frame + Header/ImpersonationBanner stubs)
provides:
  - Real Vue 3 Header navbar (avatar + settings dropdowns, Notifications, count badge)
  - buildlog Pinia store (pulled forward, D3-10)
  - Notifications recent-builds dropdown + BuildLogDialog (first real AppModal consumer)
  - IconButton (pulled forward)
  - ImpersonationBanner with leak-free MM:SS countdown and once-only auto-exit
affects:
  - vue/next/src/components/Layout/Layout.vue (now mounts the real Header + ImpersonationBanner)
tech-stack:
  patterns:
    - "Pinia mapState in methods returns the getter value (Pattern 2); reactive profile read"
    - "bootstrap-vue-next dropdowns end-aligned via placement=\"bottom-end\" (the removed `right` prop)"
    - "BS5 breakpoint-down semantics kept with bs4-* compat helpers"
key-files:
  created:
    - vue/next/src/components/Header/Header.scss
    - vue/next/src/components/Notifications/Notifications.vue
    - vue/next/src/stores/buildlog.js
    - vue/next/src/components/BuildLogDialog/BuildLogDialog.vue
    - vue/next/src/components/IconButton/IconButton.vue
    - vue/next/cypress/integration/header.spec.js
    - vue/next/cypress/integration/impersonation.spec.js
  modified:
    - vue/next/src/components/Header/Header.vue (replaced the 03-08 stub)
    - vue/next/src/components/ImpersonationBanner/ImpersonationBanner.vue (replaced the 03-08 stub)
decisions:
  - "Followed the plan's files_modified list exactly: Notifications demo SCSS (Notifications.scss, NotificationsDemo/ListGroup.scss) was NOT ported; the dropdown uses the global theme classes and its component-specific pixel styling is deferred to the Task 3 operator visual review."
  - "ImpersonationBanner tested through the real /app Layout (not a harness edit, out of scope) with cy.clock(NOW, ['Date']) + a setInterval/clearInterval tracker; the leak gate diffs the live-interval set across the unmount to isolate the banner's own 1000 ms interval (the dev server/Cypress keep background intervals alive)."
metrics:
  duration: ~19 min
  completed_date: 2026-12-10
commits: 2
plan_head_before: b94ba15bf13b4f75c533c85a386c90bf3ee1441b
plan_head_after: 2f98c3797c69a36ac2198b3647c032cbe73a30a1
actuals:
  tokens: 12572
  tasks: 2
  commits: 2
---

# Phase 3 Plan 9: Header / Notifications / ImpersonationBanner Summary

Ported the reactive, timer-bearing shell parts to Vue 3 at parity: the Header navbar with its
avatar/settings dropdowns, the Notifications recent-builds dropdown with its BuildLogDialog (the
first real `AppModal` consumer), the `buildlog` Pinia store and `IconButton` pulled forward (D3-10),
and the ImpersonationBanner with a leak-free `MM:SS` countdown that auto-exits once at `00:00` and
resets the impersonated profile (D3-06). **Tasks 1 and 2 are complete; Task 3 (the operator
visual-parity + live OAuth/password-reset canary walk) is left PENDING by design.**

## Task Status

| Task | Name | Status | Commit |
| ---- | ---- | ------ | ------ |
| 1 | Header + Notifications + buildlog store + BuildLogDialog + IconButton (AUTH-05, D3-10) | ✅ complete | 2b65139 |
| 2 | ImpersonationBanner with leak-free countdown (AUTH-05, D3-06) | ✅ complete | 2f98c37 |
| 3 | Operator visual-parity review + OAuth/reset canary walk (AUTH-04, D3-15) | ⏳ PENDING operator sign-off | — |

**Task 3 is `checkpoint:human-verify` with `gate="blocking-human"`** (live OAuth + real reset email;
operator-only per the plan prohibition "MUST NOT auto-approve the canary-walk checkpoint"). It was
not performed, simulated, screenshotted, or auto-approved. Resume signal: the operator types
`approved` after confirming shell/auth visual parity at 459/460, 767/768, 991/992 px and walking the
OAuth round trip + password-reset email flow behind the `thx_console=next` canary cookie on
`console.thinx.cloud`.

## What was built

### Task 1 — Header, Notifications, BuildLogDialog, IconButton, buildlog store
- `Header.vue` (Options API) replaces the 03-08 stub: `<b-navbar toggleable="md">` with the search
  form (hidden `<768px`), the avatar dropdown (reactive name/avatar, red count badge hidden at 0,
  `<Notifications/>` via `#button-content`), the divider, the settings dropdown
  (`data-cy=settings-dropdown`, `toggle-class=settings-dropdown-toggle`, `data-cy=header-profile`,
  Log Out) and the mobile sidebar toggle. **Both dropdowns use `placement="bottom-end"`** (exactly 2
  occurrences); the removed BootstrapVue `right` prop never appears (grep gate = 0). One
  `fetchProfile` per Layout mount, swallowed on failure with the empty name kept; name/avatar read
  the store reactively (Pattern 2).
- `buildlog.js` — mechanical Vuex→Pinia options-store port (`getItems`, `fetchBuildLog`,
  `fetchBuildDetail`, `fetchBuildPage`, `normalizeBuildItems`, `normalizeStatus`).
- `Notifications.vue` — "Loading..." → up to 10 recent builds (`slice(0,10)`, `.thin-scroll`,
  `data-cy=recent-build`) or the muted "No recent builds." line; a row-click opens `BuildLogDialog`.
- `BuildLogDialog.vue` — first real `AppModal` consumer (opens via the ref, `@dismissed` for the
  hidden transition); `IconButton.vue` pulled forward.
- `header.spec.js` (8 tests, Vue 3 oracle): fetch-exactly-once per mount + no refetch across /app
  nav, reactive name update without remount/refetch, swallowed failed fetch, 10-row cap + badge,
  Loading/No-recent-builds states + badge gating, row-click opens BuildLogDialog, anchored
  settings-dropdown hooks. 0 `[Vue warn]`.

### Task 2 — ImpersonationBanner (TDD)
- `impersonation.spec.js` written first (RED: 5 behavior tests failed against the render-nothing
  stub), then the real `ImpersonationBanner.vue` (GREEN). 6 tests: impersonator_owner gating, MM:SS
  decode, per-second ticking, cross-route persistence, the no-live-interval-after-unmount leak gate,
  and the once-only 00:00 auto-exit that resets the profile to `{}` and routes to `/login`. 0
  `[Vue warn]`.
- The banner uses `beforeUnmount` to clear the interval (grep: beforeUnmount≥1, beforeDestroy=0),
  decodes via `lib/jwt.js` (never logs the token), and guards `exit()` against a double-fire.

## Verification results (run, not asserted)

| Gate | Result |
| ---- | ------ |
| `yarn build` | exit 0 |
| `run-oracle.sh --spec header.spec.js` | 8/8 passing, 0 `[Vue warn]`, exit 0 |
| `run-oracle.sh --spec impersonation.spec.js` | 6/6 passing, 0 `[Vue warn]`, exit 0 |
| `grep -cF 'placement="bottom-end"' Header.vue` | 2 |
| `grep -cE '(^|[[:space:]:])right([[:space:]/=>]|\$)' Header.vue` | 0 |
| `grep -c 'data-cy="settings-dropdown"' / 'data-cy="header-profile"' Header.vue` | 1 / 1 |
| `grep -c beforeUnmount / beforeDestroy ImpersonationBanner.vue` | 2 / 0 |
| `check-vue2-constructs.cjs --root src --enforce` | 0 constructs, exit 0 |

The plan's literal `node ../scripts/check-vue2-constructs.cjs` from `vue/next` prints "no Vue 3 tree
yet" and exits 0 (its default root is `next/src` relative to cwd); the real enforcing scan of
`vue/next/src` is `--root src --enforce` (shown above, 0 constructs). The oracle was run with an
explicit `--spec` because `run-oracle.sh` ignores a bare positional spec name (known gotcha).

## Deviations from Plan

### Scope decision
**1. [Rule 2 - parity scope] Notifications demo SCSS not ported.** The plan's `files_modified`
lists `Header.scss` but not `Notifications.scss` / `NotificationsDemo/ListGroup.scss`, so
`Notifications.vue` ships with no `<style>` block and relies on the global ported theme classes
(`.thin-scroll`, `.text-ellipsis`, `.circle`, `.deemphasize`, etc.). Component-specific pixel
styling (343px dropdown width, list-group row hover, borders) is therefore deferred to the Task 3
operator visual review. This follows the plan's file list exactly rather than expanding scope.

### Auto-applied (Rules 1-3)
**2. [Rule 2 - Vue 3 correctness] IconButton declares `emits: ['click']`.** Vue 2 did not; in Vue 3
an undeclared `@click` would fall through `$attrs` onto the inner `b-button` AND be re-emitted,
double-firing. Declaring the emit removes it from `$attrs`.

**3. [Rule 2 - required guard] ImpersonationBanner `exit()` double-fire guard (`exited` flag).**
Required by the plan behavior ("guard the double-fire"); not present in the Vue 2 source.

**4. [Rule 3 - BS5 compat] Header.scss breakpoint helpers.** `media-breakpoint-down(md)` →
`bs4-media-breakpoint-down(md)` and `breakpoint-max('lg'|'xs')` → `bs4-breakpoint-max(...)` to keep
the Vue 2 pixel boundaries (BS5 changed `down()` semantics), per the UI-SPEC Theme Port rule and the
existing `src/styles/_bs5-compat.scss` helpers.

**5. [Rule 3 - bvn API drift] BuildLogDialog port adjustments.** `b-input-group-prepend is-text` →
`b-input-group-text` as the first child (Pitfall 10); `#modal-footer` → `#footer`
(bootstrap-vue-next slot name); `@hidden` → AppModal's re-emitted `@dismissed`; `beforeDestroy` →
`beforeUnmount`; `b-alert show` → `:model-value="true"`; `.sr-only` → `.visually-hidden`.

## Known issue / hand-off for the orchestrator (out of my file scope)

**`shell.spec.js` (03-08) now has one stale assertion.** Its sentinel test
("Should hide the ADMIN section for the `{}` profile sentinel", line ~74) asserts
`cy.get('@getProfile.all').should('have.length', 0)` on `/#/app/dashboard`. That held while the
Header was a render-nothing stub; the **real Header fetches the profile exactly once per Layout
mount**, so a full-suite oracle run of `shell.spec.js` will now see length 1 and fail that single
assertion. The behavior it actually guards (ADMIN section hidden for the `{}` sentinel / non-admin)
still holds, and the fetch-once contract is now covered authoritatively by `header.spec.js`.
`shell.spec.js` is **not** in this plan's `files_modified` and is outside my assigned file scope, so
it was left untouched — the orchestrator/operator should update that one assertion (expect length 1,
or drop it in favor of the header.spec coverage) before relying on a full-suite oracle run. My
per-task verify commands (`--spec header.spec.js` / `--spec impersonation.spec.js`) are green.

## Threat model

T-03-15 (impersonation EoP) mitigations are satisfied and test-proven: `exit()` clears the session
and resets the profile to `{}` (impersonated identity does not survive — asserted), `beforeUnmount`
clears the interval (no leaked timer — fake-timer asserted), the JWT decode is read-only and never
logs the token, and the banner appears/disappears strictly from the `impersonator_owner` claim. No
new security surface introduced.

## Known Stubs

None. (Notifications' deferred component-specific styling is a visual-parity item for Task 3, not a
data/behavior stub — the dropdown renders real data and all behaviors work.)

## Self-Check: PASSED

All created/modified files exist on disk and both task commits (2b65139, 2f98c37) are ancestors of
HEAD.
