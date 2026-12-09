---
phase: 03-shell-auth-ui-primitive-layer
plan: 08
subsystem: ui
tags: [vue3, shell, layout, sidebar, footer, widget, loader, parity, pinia, bootstrap-vue-next]

# Dependency graph
requires:
  - phase: "03-03"
    provides: router.js /app route, auth/profile Pinia stores, admin guard
  - phase: "03-04"
    provides: hostnames.js $hostnames global, env.js named build reads
  - phase: "03-05"
    provides: Vue 3 Cypress oracle (run-oracle.sh), stubThinxApi/visitApp, fail-on-[Vue warn] hook
  - phase: "03-06"
    provides: BS5.3 theme port, bs4-* compat shims, vue2-construct gate
provides:
  - "Layout shell frame: Header kept mounted across /app/*, router-animation transition, leak-free animationend listener"
  - "AppFooter (auth/layout variants) reading buildYear/buildHash from env.js with hide-invalid validators and rel=noopener"
  - "Sidebar + NavLink: frozen SUMMARY/MANAGEMENT/ADMIN sections, Settings submenu, admin nav failing closed on profile.admin === true"
  - "Widget + Loader ported at parity (consumed by Login/Header in later waves)"
  - "Header/ImpersonationBanner render-nothing stubs (replaced by 03-09)"
  - "/app route resolving Layout; shell.spec.js Vue 3 oracle (8 tests)"
affects: ["03-07 (Login/PasswordReset import Widget/Loader/AppFooter)", "03-09 (replaces Header/ImpersonationBanner stubs)", "Phase 5-6 pages render inside Layout"]

actuals:
  tokens: 10440
  tasks: 2
  commits: 2

tech-stack:
  added: []
  patterns:
    - "Options-API SFC + Pinia mapState/mapActions(useXStore, ...); getProfile() kept in methods (v1.999 convention)"
    - "bootstrap-vue-next <b-collapse> visibility driven reactively (not via Vue 2's md+ CSS force-open), matchMedia for desktop"
    - "Component build values read only through src/env.js (never process.env/import.meta.env)"

key-files:
  created:
    - vue/next/src/components/Layout/Layout.vue
    - vue/next/src/components/Layout/Layout.scss
    - vue/next/src/components/AppFooter/AppFooter.vue
    - vue/next/src/components/Widget/Widget.vue
    - vue/next/src/components/Widget/Widget.scss
    - vue/next/src/components/Loader/Loader.vue
    - vue/next/src/components/Loader/Loader.scss
    - vue/next/src/components/Sidebar/Sidebar.vue
    - vue/next/src/components/Sidebar/Sidebar.scss
    - vue/next/src/components/Sidebar/NavLink.vue
    - vue/next/src/components/Sidebar/NavLink.scss
    - vue/next/src/components/Header/Header.vue
    - vue/next/src/components/ImpersonationBanner/ImpersonationBanner.vue
    - vue/next/cypress/integration/shell.spec.js
  modified:
    - vue/next/src/router.js

key-decisions:
  - "Shell spec visits the real app /app shell via visitApp/stubThinxApi (session.spec pattern), not a new contract harness page — contract/main.js was not in files_modified and the real-app route is the authentic render path for Layout/Sidebar/Footer."
  - "ADMIN gating proven three ways: visible for a loaded profile.admin === true, hidden for the {} sentinel (nothing fetched it), hidden for a loaded non-admin (guard redirects, store holds admin:false) — fail closed on a real profile, not just the sentinel."
  - "AppFooter aliases the env.js named imports (envBuildYear/envBuildHash) so the computed buildYear/buildHash keep the frozen validator names; no literal 'import.meta.env' appears anywhere in src/components (the acceptance grep is literal and matches comments)."

patterns-established:
  - "Pinia getProfile() in methods: mapState(useProfileStore, ['getProfile']) returns the getter value, so this.getProfile() mirrors the Vuex mapGetters-in-methods convention (research Pattern 2 / A3)."
  - "Reactive responsive collapse: bind <b-collapse> :visible to (isDesktop || !sidebarClose) with a matchMedia('(min-width:768px)') listener cleaned up in beforeUnmount."

requirements-completed: [AUTH-05]

coverage:
  - id: D1
    description: "Layout shell frame keeps Header mounted across /app/*, runs the router-animation transition, and adds/removes the animationend listener in mounted/beforeUnmount (no leak)"
    requirement: "AUTH-05"
    verification:
      - kind: e2e
        ref: "vue/next/cypress/integration/shell.spec.js (shell renders in /app; AppFooter visible)"
        status: pass
      - kind: automated
        ref: "cd vue/next && yarn build (exit 0); grep -c beforeUnmount Layout.vue >= 1"
        status: pass
    human_judgment: false
  - id: D2
    description: "AppFooter honours the year (/^\\d{4}$/ and > 2018) and hash (/^[0-9a-f]{7}$/i) validators reading from env.js, hides invalid values, rel=noopener on both links"
    requirement: "AUTH-05"
    verification:
      - kind: e2e
        ref: "shell.spec.js 'AppFooter hash/year validators' (7-hex build-hash shown, Build title, visually-hidden prefix, never dev, year > 2018, 2x rel=noopener)"
        status: pass
      - kind: automated
        ref: "grep -c 'rel=\"noopener noreferrer\"' AppFooter.vue >= 2; grep -rln import.meta.env src/components prints nothing"
        status: pass
    human_judgment: false
  - id: D3
    description: "Sidebar renders the frozen SUMMARY/MANAGEMENT/ADMIN sections and routes, the Settings submenu expands/collapses, and the ADMIN section is gated strictly on profile.admin === true (fail closed)"
    requirement: "AUTH-05"
    verification:
      - kind: e2e
        ref: "shell.spec.js 'Sidebar sections and routes' + 'ADMIN section gating fails closed' (admin visible for admin profile; hidden for {} and for loaded non-admin)"
        status: pass
      - kind: automated
        ref: "cd vue && node scripts/check-vue2-constructs.cjs (enforcing next/src, exit 0, 0 constructs)"
        status: pass
    human_judgment: false
  - id: D4
    description: "Widget and Loader ported at parity ($listeners -> $attrs.onLoad/onClose in Widget), consumed by Login/Header in later waves"
    verification:
      - kind: automated
        ref: "yarn build exit 0; construct gate dollar-listeners-scopedslots=0"
        status: pass
    human_judgment: false

duration: 50min
completed: 2026-12-10
status: complete
---

# Phase 03 Plan 08: Shell Frame (Layout, Sidebar, AppFooter, Widget, Loader) Summary

**Authenticated users move around the Vue 3 `/app` shell in the ported BS5.3 theme — Header stays mounted across routes, the Sidebar's ADMIN nav fails closed on `profile.admin === true`, and the footer honours the hash/year validators — all proven by an 8-test Vue 3 oracle with zero `[Vue warn]`.**

## Performance

- **Duration:** ~50 min (includes a first-time Cypress binary install)
- **Tasks:** 2
- **Files created:** 14
- **Files modified:** 1 (router.js)

## Accomplishments
- Ported the Layout shell frame at parity: `.root` (margin-left 230px at md+, 0 in print), Header/Sidebar/ImpersonationBanner then `.content.animated.fadeInUp` wrapping the `router-view v-slot="{ Component }"` → `transition name="router-animation"` → `component :is` form, then `<AppFooter variant="layout">`. The `animationend` listener is added in `mounted` and removed in `beforeUnmount` (the single Vue 3 hygiene addition); Header is not remounted per route.
- Ported AppFooter with both variants, the year/hash validators reading `buildYear`/`buildHash` from `src/env.js`, "hide, never dev/empty/undefined", and `rel="noopener noreferrer"` on both `target=_blank` links.
- Ported Sidebar + NavLink with the frozen sections/routes and the Settings submenu; the ADMIN section shows only for a strictly-`true` loaded admin profile and is hidden for both the `{}` sentinel and a loaded non-admin (fail closed).
- Ported Widget (with `$listeners` → `$attrs.onLoad`/`onClose`) and Loader at parity for the later auth pages.
- Wired `/app` to resolve `Layout`; added render-nothing Header/ImpersonationBanner stubs (03-09 replaces them).
- Wrote `shell.spec.js` (8 tests) running through the Vue 3 oracle against the real `/app` shell: 8/8 passing, 0 `[Vue warn]`.

## Task Commits

1. **Task 1: Layout + AppFooter + Widget + Loader and the /app route** - `2fc8351` (feat)
2. **Task 2: Sidebar + NavLink with admin gating + shell spec** - `75f10fc` (feat)

_(A temporary minimal Sidebar stub shipped inside the Task 1 commit so the shell built; Task 2 replaced it with the real component.)_

## Files Created/Modified
- `vue/next/src/components/Layout/Layout.vue` + `Layout.scss` - app shell frame, transition, leak-free animationend listener
- `vue/next/src/components/AppFooter/AppFooter.vue` - footer variants, env.js reads, validators, rel=noopener
- `vue/next/src/components/Widget/Widget.vue` + `Widget.scss` - card/controls/tooltips; `$attrs.onLoad`/`onClose`
- `vue/next/src/components/Loader/Loader.vue` + `Loader.scss` - spinner at parity
- `vue/next/src/components/Sidebar/Sidebar.vue` + `Sidebar.scss` - sections, admin gating, responsive collapse
- `vue/next/src/components/Sidebar/NavLink.vue` + `NavLink.scss` - header links + expandable Settings submenu
- `vue/next/src/components/Header/Header.vue`, `ImpersonationBanner/ImpersonationBanner.vue` - render-nothing stubs (03-09)
- `vue/next/cypress/integration/shell.spec.js` - Vue 3 oracle shell contract (8 tests)
- `vue/next/src/router.js` - `/app` route now resolves `Layout`

## Verification Results
- `cd vue/next && yarn build` → exit 0 (Layout/AppFooter/Widget/Loader + the /app Layout route build).
- `grep -c 'beforeUnmount' Layout.vue` → 2 (≥ 1).
- `grep -c 'rel="noopener noreferrer"' AppFooter.vue` → 2 (≥ 2).
- `grep -rln 'import.meta.env' vue/next/src/components` → prints nothing (components read env via src/env.js).
- `cd vue && node scripts/check-vue2-constructs.cjs` (enforcing `next/src`) → exit 0, 0 Vue 2 constructs (notably `dollar-listeners-scopedslots=0` — Widget's `$listeners` are gone). The plan's literal `cd vue/next && node ../scripts/check-vue2-constructs.cjs` prints the "no Vue 3 tree yet" notice and exits 0 because its default root (`next/src`) resolves relative to `vue/next`, not `vue/`; the enforcing run from `vue/` is the one that actually scans the shell.
- `cd vue/next && bash scripts/run-oracle.sh --spec cypress/integration/shell.spec.js` → **8 passing, 0 failing, 0 `[Vue warn]`** (sidebar sections/routes, Settings expand+collapse, ADMIN visible only for `admin === true`, hidden for `{}` and loaded non-admin, footer hash/year + rel=noopener).

_Oracle note (expected per constraints): the plan's `bash scripts/run-oracle.sh shell` passes a bare `shell` positional that `cypress run` ignores (it would run every spec). Per the plan's own fallback guidance, the shell spec was selected with an explicit `--spec cypress/integration/shell.spec.js`._

## Decisions Made
See `key-decisions` in the frontmatter.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking dependency] Temporary Sidebar stub in Task 1 so the shell builds**
- **Found during:** Task 1 (Layout + /app route)
- **Issue:** `Layout.vue` imports `Sidebar` (a Task 2 component), so Task 1's "yarn build exits 0" acceptance could not be met with atomic per-task commits until Sidebar resolved.
- **Fix:** Shipped a minimal render-nothing `Sidebar.vue` stub in the Task 1 commit; Task 2 replaced it with the real sections/admin-gating component. The plan only named Header/ImpersonationBanner as stubs; the Sidebar stub was the minimal addition needed to keep each commit buildable.
- **Files:** vue/next/src/components/Sidebar/Sidebar.vue
- **Commit:** 2fc8351 (stub) → 75f10fc (real)

**2. [Rule 1 - Bug] Settings submenu never expanded under the frozen toggle logic**
- **Found during:** Task 2 (Sidebar/NavLink)
- **Issue:** The frozen `NavLink.isActive` gated expansion on `activeItem.includes(index)` with `index="settings"`, but no route path contains the token "settings" (and the Settings header's `link` defaults to `''`), so `isActive` was never true and the submenu could not expand on click — contradicting the required "Settings sub-menu expands" acceptance.
- **Fix:** The expandable section now toggles a local boolean (`headerLinkWasClicked`) that drives `isActive`/`carretActive`/the nested `b-collapse :visible`; the route-match term is kept as a harmless auto-open. The Settings header is an `<a href="#" @click.prevent>` rather than a `<router-link :to="''">` (an empty `to` would warn under the fail-on-`[Vue warn]` oracle).
- **Files:** vue/next/src/components/Sidebar/NavLink.vue
- **Commit:** 75f10fc

**3. [Rule 3 - Framework difference] Sidebar collapse visibility must be driven reactively**
- **Found during:** Task 2 (first oracle run — sidebar logo/sections not visible)
- **Issue:** Vue 2's bootstrap-vue kept `<b-collapse>` content in the DOM and the `.sidebar-collapse { display:block !important }` rule at md+ force-showed it regardless of the collapse state. bootstrap-vue-next's `<b-collapse>` renders a **Fragment** root (header slot + a Transition), so Vue does not forward the scoped-style `data-v` id to the collapse element and the `.sidebar-collapse` override never matches; the element's `v-show` inline `display:none` wins and the whole sidebar is hidden. Because Header (the only mobile toggle) is stubbed in 03-08, `sidebarClose` is never flipped, so `:visible="!sidebarClose"` left the sidebar hidden everywhere.
- **Fix:** Sidebar binds the collapse `:visible` to `isDesktop || !sidebarClose`, with `isDesktop` from a `matchMedia('(min-width: 768px)')` listener added in `mounted` and removed in `beforeUnmount`. Desktop (the oracle at 1536px and the real app) is always open; mobile still honours the store toggle once 03-09 wires Header. The frozen `.sidebar-collapse` SCSS (including the print rule) is retained for review parity but is non-functional against the Fragment root — a pre-existing bootstrap-vue-next scoping nuance, not a behaviour the shell now depends on.
- **Files:** vue/next/src/components/Sidebar/Sidebar.vue
- **Commit:** 75f10fc

## Known Stubs
- `vue/next/src/components/Header/Header.vue` — render-nothing placeholder (`<header class="app-header d-print-none">`). Intentional: 03-09 (next wave) ships the real Header (navbar, search, avatar/notifications, settings menu, one `fetchProfile` per mount). Listed in both 03-08 and 03-09 `files_modified`, which serializes 03-09 after this plan.
- `vue/next/src/components/ImpersonationBanner/ImpersonationBanner.vue` — render-nothing placeholder (`<div v-if="false">`; the real banner is `v-if` on the token's impersonator claim, so nothing renders for a normal session). Intentional: 03-09 ships the real banner (JWT decode, MM:SS countdown, `beforeUnmount` interval cleanup, `exit()`).

Both stubs are required by the plan's scope note and do not block the shell-frame goal (the frame renders, the Sidebar/Footer are fully functional). No data is stubbed into a visible surface that this plan claims to deliver.

## Follow-ups / Notes for 03-09
- The `.sidebar-collapse` print rule (`display:none !important` in print) and the md+ `display:block !important` override are non-functional under bootstrap-vue-next's Fragment-rooted `<b-collapse>` (scoped `data-v` not forwarded). If the print-hide of the sidebar matters, 03-09 (which touches Sidebar region via Header) or a later pass can move those rules to a `:deep()`/global selector or drive them off the reactive `visible`. Not required by any 03-08 must_have.
- When 03-09 replaces the Header stub and wires `switchSidebar`, the mobile sidebar toggle becomes live; the `isDesktop || !sidebarClose` binding already supports it.

## Self-Check: PASSED

All 14 created files and the SUMMARY exist on disk; both task commits (`2fc8351`, `75f10fc`) are ancestors of HEAD.
