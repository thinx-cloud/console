---
phase: "03"
plan: 07
subsystem: auth-pages
status: complete
tags: [vue3, auth, login, oauth, password-reset, error, parity]
requires:
  - "vue/next shell components (Widget, Loader, AppFooter) from 03-08"
  - "vue/next ui primitives (AppAlert) from 03-05"
  - "vue/next auth/profile Pinia stores + copied core (cookies.js) from 03-03/03-04"
  - "vue/next hash router + PUBLIC_PATHS + $hostnames/$rollbar globals (03-03/03-02)"
provides:
  - "Login page at parity (ref-read inputs, OAuth buttons, AppAlert login-error)"
  - "Error 404 page + Error.scss (the catch-all target)"
  - "OAuthReturn page + GDPR consent gate"
  - "PasswordReset initiate/confirm page"
  - "public routes wired to the real components + /:pathMatch(.*)* catch-all -> Error"
  - "shell-routes.spec.js (Vue 3 catch-all -> Error)"
affects:
  - vue/next/src/router.js
tech-stack:
  added: []
  patterns:
    - "Vuex mapActions/mapGetters -> Pinia mapActions + mapState-in-methods (returns getter value)"
    - "b-alert -> AppAlert wrapper (UI-03 C3); slot=prepend -> b-input-group-text first child"
    - "ref-read login inputs (no v-model) so password managers fill without input events"
key-files:
  created:
    - vue/next/src/pages/Login/Login.vue
    - vue/next/src/pages/Error/Error.vue
    - vue/next/src/pages/Error/Error.scss
    - vue/next/src/pages/OAuthReturn/OAuthReturn.vue
    - vue/next/src/pages/PasswordReset/PasswordReset.vue
    - vue/next/cypress/integration/shell-routes.spec.js
  modified:
    - vue/next/src/router.js
decisions:
  - "deep-link @cypress/grep title filter does not apply in this runner (7.0.0): verified all tests run regardless of CYPRESS_grep or --env grep. Logged-out tests 4+8 pass on their own; the 6 logged-in tests are [ASSUMED] for Phases 5-6 (D3-09/F3)."
  - "Error footer external Console link gains rel=noopener noreferrer (T-03-13 hygiene, invisible, not a copy change)."
  - "PasswordReset/Login b-alert -> AppAlert to honour the UI-03 no-direct-BAlert contract; public API (show/variant/data-cy passthrough) keeps the frozen specs green."
metrics:
  duration: ~33min
  completed: "2026-12-10"
  tasks: 2
  files: 7
actuals:
  tokens: 7391
  tasks: 2
  commits: 2
commits: 2
plan_head_before: ade28a54628b159ca9116b8b439fdbfd49293ca3
plan_head_after: b2bf0a6c03168dc023d1da54f0cbd2b97106ce29
---

# Phase 3 Plan 07: Auth Pages (Login, OAuth return, Password reset, Error) Summary

Ported the four auth pages onto Vue 3 at parity — ref-read Login with OAuth buttons, the
GDPR consent-gated OAuth return, the two-mode Password reset, and the 404 Error page wired as
the `/:pathMatch(.*)*` catch-all — proven by the frozen Cypress specs running unmodified on
Vue 3 and still on Vue 2.

## What was built

### Task 1 — Login + Error pages and the catch-all route (commit ead15ad)
- `Login.vue` (Options API): centered logo, `Widget.widget-auth` titled "Welcome to THiNX
  Management Console.", the error `AppAlert variant="danger" class="alert-sm"
  data-cy="login-error"`, Username/Password inputs read by `ref` (NOT v-model), each with
  `b-input-group-text` as the first child of `b-input-group` (no `slot="prepend"`), the
  success submit, the Google (`variant=light`)/GitHub (`variant=dark`) OAuth buttons linking to
  `<API>/oauth/<provider>?return=<encodeURIComponent(origin)>`, and the "Create an Account"
  link using absolute `to="/login"`. Reads `$hostnames.API` from the global; guards
  `this.$rollbar`; Vuex→Pinia (`mapActions` for auth/profile actions, `mapState`-in-methods for
  `isAuthenticated`/`getProfile`). Profile reset to `{}` before `fetchProfile` on success, then
  `/app/dashboard`; a signed-in visitor is bounced from `created`.
- `Error.vue` + `Error.scss` at parity: `.errorCode` 404 (80/180px), the two info lines, the
  large transparent (non-functional) search input, the `variant="inverse"` Search button in a
  `router-link to="/app/dashboard" custom`, and the `.pageFooter` external Console link with
  `target="_blank" rel="noopener noreferrer"` (hygiene added).
- `router.js`: `/login`→Login, `/error`→Error, and `/:pathMatch(.*)*`→Error (replacing the
  03-03 placeholders; the `/app` route from 03-08 untouched).
- `shell-routes.spec.js` (Vue 3): unknown hash route renders the 404 Error page; the search
  button navigates to `/app/dashboard`.

### Task 2 — OAuth return + Password reset pages (commit b2bf0a6)
- `OAuthReturn.vue` at parity: forced XSRF prime before dispatch; default mode shows
  "Completing sign-in…"; the consent gate (`g=false`) renders `#gdpr-consent` (with the
  external GDPR link `rel="noopener noreferrer"` to `<LANDING>/gdpr.html`) and
  `#cookies-consent`, the `btn btn-danger btn-sm` "Agree and continue" disabled until both are
  checked / while submitting (label "Please wait…"), and the `btn btn-link btn-sm` "Decline".
  Vuex→Pinia; frozen error strings kept verbatim.
- `PasswordReset.vue` at parity: `Widget.widget-auth` titled "Password Reset", initiate
  (`#reset-email`) and confirm (`#reset-password`/`#reset-rpassword`) forms switched on
  `reset_key||activation`, all `v-model`-bound, min-4/equal client checks, success collapse to a
  "Go to login" link, `AppAlert` success/danger alerts, frozen strings verbatim, and the
  `created()` XSRF prime.
- `router.js`: `/oauth-return`→OAuthReturn, `/password-reset`→PasswordReset.

## Verification results (all commands run, real output)

Vue 3 via the oracle (`vue/next/scripts/run-oracle.sh`, explicit `--spec` per the known
run-oracle positional-name gotcha), `[Vue warn]` count in parentheses:

| Spec (Vue 3) | Result | [Vue warn] |
|---|---|---|
| `login.spec.js` | 2 passing, 6 pending (CI stubbed + credential-reject) | 0 |
| `shell-routes.spec.js` | 2 passing (catch-all→Error, search→dashboard) | 0 |
| `oauth-return.spec.js` | 1 passing (stale-cookie re-prime) | 0 |
| `auth-extras.spec.js` | 4 passing (incl. AUTH-03 expiry→`#/login`, the `window.location.hash` A4 nav) | 0 |

Deep-link logged-out tests (4 + 8): **both pass** on Vue 3.
- Run with `CYPRESS_grep="logged-out hard load" ... --spec ../cypress/integration/deep-link.spec.js`
  and again with `--env grep='logged-out hard load'`. In BOTH forms the `@cypress/grep` 7.0.0
  title filter did **not** apply in the runner (all 8 tests ran): tests 4 and 8
  ("…logged-out hard load of /#/app/history|/#/app/admin/users to the login page") passed; the
  other 6 logged-in tests failed only because they need the Dashboard/History/Device-detail/
  Admin-Users pages of Phases 5-6 — the `[ASSUMED]` set per D3-09/F3. A probe
  (`--env grep='search button'` over the 2-test shell-routes spec) confirmed grep filters
  nothing in this runner (both ran), so this is the documented tooling gotcha, not a code or
  spec defect. 0 `[Vue warn]` across the deep-link run.

Vue 2 parity (frozen specs unedited, `start-server-and-test serve` on 127.0.0.1:3000):

| Spec (Vue 2) | Result |
|---|---|
| `login.spec.js` | 2 passing, 6 pending — All specs passed |
| `oauth-return.spec.js` | 1 passing — All specs passed |
| `auth-extras.spec.js` | 4 passing — All specs passed |

Grep acceptance checks:
- `grep -c 'v-model' Login.vue` → **0** (username/password are ref-reads; the spec fills without input events).
- `grep -c 'rel="noopener noreferrer"' Error.vue` → **1** (HEAD was absent; EXPECT>=1).
- `grep -c 'gdpr-consent' OAuthReturn.vue` → **3**; the consent gate disables "Agree and continue" until both boxes are checked.
- `grep -c 'rel="noopener noreferrer"' OAuthReturn.vue` → **1** (GDPR link).
- `grep -c 'v-model=' PasswordReset.vue` → **3** (email/password/rpassword).
- No `slot="prepend"`, `b-input-group-append/-prepend`, or direct `b-alert` in any of the four pages.

Frozen-tree guard: `git diff --stat ade28a5..HEAD -- vue ':!vue/next'` is empty — no Vue 2
file touched, so no `Vue2-Freeze:` trailer is required.

## Deviations from Plan

### Auto-fixed / hygiene

**1. [Rule 2 - security hygiene] Added `rel="noopener noreferrer"` to the Error footer link**
- **Found during:** Task 1
- **Issue:** the Vue 2 `Error.vue` footer `target="_blank"` Console link had no `rel`
  (reverse-tabnabbing, threat T-03-13; the plan and UI-SPEC mandate it).
- **Fix:** added `rel="noopener noreferrer"` (invisible, not a copy change).
- **Files:** vue/next/src/pages/Error/Error.vue — **Commit:** ead15ad

**2. [Decision] `b-alert` → `AppAlert` in Login and PasswordReset**
- Vue 2 uses `<b-alert>` directly; the UI-03 C3 contract forbids pages importing `BAlert`
  directly. Both pages use the `AppAlert` wrapper, whose public API (`show`/`variant` +
  `data-cy`/class passthrough) keeps the frozen specs green.

### Known tooling limitation (not a code defect)

**`@cypress/grep` title filter is inert in this oracle runner.** Verified with three invocation
forms. It does not change the substantive outcome — deep-link tests 4+8 pass on Vue 3 with the
frozen spec unedited — but it means the deep-link oracle run exits non-zero because the 6
Phase-5/6 tests also execute and fail on missing pages. This matches D3-09/F3's expectation that
only tests 4 and 8 are satisfiable in Phase 3; the rest are `[ASSUMED]` for Phases 5-6.

## Known Stubs

None. `pages/_placeholder/PagePlaceholder.vue` still backs the `/app/*` children (owned by
Phases 5-6, not this plan); it is the pre-existing shell stub, not new to this plan.

## Self-Check: PASSED
- Files created/modified all exist on disk (7 files, all under vue/next).
- Commits exist and are ancestors of HEAD: ead15ad (Task 1), b2bf0a6 (Task 2).
- `commits:` measured from the plan ledger: `git rev-list --count ade28a5..HEAD` = 2.
