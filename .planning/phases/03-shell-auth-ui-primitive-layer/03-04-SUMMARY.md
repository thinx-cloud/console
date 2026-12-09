---
phase: 03-shell-auth-ui-primitive-layer
plan: 04
subsystem: ui
tags: [vue3, theme, bootstrap5, sass, scss, parity]
status: complete

requires:
  - phase: 03-shell-auth-ui-primitive-layer
    provides: "03-01 resolver wiring and bootstrap-vue-next/bootstrap 5.3.8 deps; 03-03 main.js boot order"
provides:
  - "Full Bootstrap 5.3.8 + bootstrap-vue-next + Vue 2 theme stylesheet entry (styles/theme.scss), imported once from main.js"
  - "styles/app.scss variables+mixins partial for components (emits no CSS)"
  - "_bs5-pins.scss (BS4 value pins, theme-colors with default, standalone colours) and _bs5-compat.scss (theme-color, hover-focus, bg-variant, text-emphasis-variant, bs4 breakpoint helpers)"
  - "tests/unit/theme-compile.mjs compiled-CSS gate (11 assertions) wired into test:unit"
  - "scripts/bs-var-diff.cjs BS4-vs-BS5 variable-diff recorder"
  - "vite css.preprocessorOptions.scss.silenceDeprecations with exactly the five BS5.3 categories"
affects: [03-05, 03-06, 03-07, 03-08, 03-09]

actuals:
  tokens: 60000
  tasks: 2
  commits: 3
plan_head_before: 6329f61
plan_head_after: a035af7

tech-stack:
  added: []
  patterns:
    - "port = byte-close copy of the Vue 2 partials + two shim files + a small exact-token allowlist"
    - "gate the theme on the compiled CSS as text, never on the Sass exit code"
    - "bs4- breakpoint helpers (bs4-breakpoint-max, bs4-media-breakpoint-down, $bs4-breakpoints) keep Vue 2 pixel boundaries"

key-files:
  created:
    - vue/next/src/styles/theme.scss
    - vue/next/src/styles/app.scss
    - vue/next/src/styles/_bs5-pins.scss
    - vue/next/src/styles/_bs5-compat.scss
    - vue/next/src/styles/_variables.scss
    - vue/next/src/styles/_mixins.scss
    - vue/next/src/styles/_overrides.scss
    - vue/next/src/styles/_general.scss
    - vue/next/src/styles/_utils.scss
    - vue/next/src/styles/_base.scss
    - vue/next/src/styles/_auth.scss
    - vue/next/src/styles/_icons.scss
    - vue/next/src/styles/_platforms.scss
    - vue/next/src/styles/_build-log.scss
    - vue/next/src/styles/_deploy-keys.scss
    - vue/next/src/styles/_settings-pages.scss
    - vue/next/src/styles/_device-detail.scss
    - vue/next/src/assets/icons/ (118 svg files)
    - vue/next/scripts/bs-var-diff.cjs
    - vue/next/tests/unit/theme-compile.mjs
  modified:
    - vue/next/vite.config.js
    - vue/next/tests/unit/vite-config.mjs
    - vue/next/src/main.js
    - vue/next/package.json

key-decisions:
  - "theme.scss imports bootstrap-vue-next/src/styles/styles.scss at the slot of the old bootstrap-vue import, so the cascade is Bootstrap -> BVN -> theme (compiled order asserted in the gate)."
  - "$theme-colors is duplicated in _bs5-pins.scss (quoted \"gray\") rather than editing _variables.scss, so the Vue 2 partial stays byte-close and review is a diff."
  - "$table-bg is pinned to transparent, not null: renders identically and keeps --bs-table-bg a valid custom property."
  - "Dead .input-group-addon rules left dead; awesome-bootstrap-checkbox kept (decision A)."

requirements-completed: [UI-04]
---

# Phase 3 Plan 04: Bootstrap 5.3 theme port Summary

The Vue 2 theme now compiles on Bootstrap 5.3.8 + bootstrap-vue-next with the BS4 values pinned, the BS4 breakpoint boundaries restored, and a gate that asserts all of it on the compiled CSS (540 kB, zero non-silenced warnings). `main.js` imports `styles/theme.scss` once.

## Task ledger

| Task | Name | Commit | Key files |
|------|------|--------|-----------|
| 1 | Port the SCSS partials, shims and `$theme-colors`; variable-diff recorder | `f7c8565` | `src/styles/*`, `src/assets/icons/*`, `scripts/bs-var-diff.cjs` |
| 2 | Compiled-CSS theme gate, vite SCSS silence list, single theme import | `f87d8a3` | `tests/unit/theme-compile.mjs`, `vite.config.js`, `tests/unit/vite-config.mjs`, `src/main.js`, `package.json` |
| fix | Re-pointed badge colours must win over BS5 `!important` (Rule 1, found while inspecting the compiled CSS) | `a035af7` | `src/styles/_overrides.scss`, `tests/unit/theme-compile.mjs` |

Measured: 3 commits, `plan_head_before 6329f61`, `plan_head_after a035af7`.

## What was built

- **Structure.** Every Vue 2 `_*.scss` partial plus `theme.scss`/`app.scss` copied byte-close; all BS5 accommodations live in two new files. `app.scss` stays the variables+mixins partial every component imports; `theme.scss` is the full CSS entry imported once (F8, Pitfall 15). Neither the `bootstrap-vue/src/index` import nor the plain `dist/*.css` is used anywhere.
- **Import order in `theme.scss`:** Google Fonts `@import url` (first), Bootstrap functions, our `_variables`, `_bs5-pins`, Bootstrap (variables, mixins, everything), `_bs5-compat`, `bootstrap-vue-next/src/styles/styles.scss`, font-awesome/line-awesome CSS, flaticon/icomoon, animate.css, awesome-bootstrap-checkbox, then our partials. Glyphicons import dropped (D3-13).
- **`_bs5-pins.scss`:** `$theme-colors` with all 17 keys (`default` kept, `"gray"` quoted); standalone `$primary $secondary $success $info(teal) $warning $danger $light`; `$enable-rfs false`, `$enable-dark-mode false`, `$enable-shadows true`; the BS4 pins below.
- **`_bs5-compat.scss`:** `theme-color()`; BS 4.6.2 `hover-focus`, `bg-variant`, `text-emphasis-variant` (bodies verbatim, only the `deprecate()` call dropped since BS5 has no such mixin) plus `$emphasized-link-hover-darken-percentage: 15%`; `$bs4-breakpoints`, `bs4-breakpoint-max()`, `bs4-media-breakpoint-down()`.
- **Allowlist edits in the ported partials (exact tokens only):**
  - `_utils.scss` `.d-*-down-*` loop: `$grid-breakpoints` -> `$bs4-breakpoints` (3 tokens), `media-breakpoint-down(` -> `bs4-media-breakpoint-down(`.
  - `_overrides.scss`: `-$table-cell-padding` -> `-$table-cell-padding-x`; `.close`/`button.close` -> `.btn-close`; `.badge-light`/`.badge-secondary` -> `.text-bg-light`/`.text-bg-secondary`.
  - `_base.scss`: `button.close` -> `.btn-close`.
  - `.input-group-addon` rules are untouched (dead in Vue 2 and still dead).
- **`vite.config.js`:** `css.preprocessorOptions.scss.silenceDeprecations: ['import','global-builtin','color-functions','if-function','slash-div']`; the 03-01 `Components()` resolver plugin untouched. `tests/unit/vite-config.mjs` asserts the list is exactly those five (sorted deepStrictEqual: a narrower list is noisy, a wider one hides real warnings); no existing assertion weakened.
- **`main.js`:** `import './styles/theme.scss'` once, after `App.vue`. `App.vue` has no `<style>`.

## UI-04 and ROADMAP SC3

UI-04 satisfied at the compile/CSS level: `variant="default"` renders, links are not underlined, tables carry the theme text colour, checkbox borders are visible, breakpoints flip at the Vue 2 widths. Screenshot parity stays a manual operator step at verify time (03-09), full sweep Phase 7.

## Compiled-CSS evidence (`node tests/unit/theme-compile.mjs`, 11/11)

| # | Assertion | Compiled evidence |
|---|-----------|-------------------|
| 1 | zero Sass warnings beyond the five silenced categories | 0 warnings (the `gray` interpolation WARNING is gone because pins quote the key) |
| 2 | 11 selectors present | `.btn-default .alert-default .bg-default .text-default .mr-xs .d-md-down-none .abc-checkbox .router-animation-enter-active .btn-close .input-transparent .widget-auth` |
| 3 | no `theme-color(` | 0 occurrences (before the shim, awesome-bootstrap-checkbox emitted `background-color: theme-color(primary)`; now `#2477FF`) |
| 4 | breakpoints | `@media (max-width: 767.98px) { .d-sm-down-none` and `@media (max-width: 991.98px) { .d-md-down-none` |
| 5 | `variant="default"` and `$info` | `.btn-default { --bs-btn-bg: #474D84 }`; `.btn-info` `--bs-btn-bg: #4179CF` (teal, not cyan `#0dcaf0`) |
| 6 | links and tables | `a { text-decoration: none }`; `.table { --bs-table-color: rgba(244, 244, 245, 0.6) }`; `--bs-table-bg: transparent` |
| 7 | checkbox | `.form-check-input { border: var(--bs-border-width) solid #c1ccd3 }`, not `var(--bs-border-color)` |
| 8 | no leftover calls | none of `breakpoint-max(`, `breakpoint-min(`, `breakpoint-infix(` |
| +z | z-index pins | `--bs-modal-zindex 1050`, `--bs-backdrop-zindex 1040`, `--bs-popover-zindex 1060`, `--bs-tooltip-zindex 1070` |
| +b | badge colours | `.text-bg-light { color: #595D78 !important }`, `.text-bg-secondary { color: rgba(244,244,245,.9) !important }` |
| +o | cascade order | Bootstrap `.btn-default` < BVN `.b-avatar` < theme `.input-transparent` |

Negative check: mutating `$link-decoration` to `underline` and `$form-check-input-border` to `var(--bs-border-color)` turned assertions 6 and 7 red (then restored), so the gate does fail on the regressions it exists to catch.

## BS4 values pinned and variable-diff record (D3-12)

`node scripts/bs-var-diff.cjs`: Bootstrap 4.6.2 declares 671 variables, 5.3.8 declares 952, 485 in common; **174 resolved values differ at BS5 defaults** (same count the research measured). After `_bs5-pins.scss`: **27 PINNED** (resolved value equals BS4), **147 ACCEPTED**.

**PINNED (27):** `$link-decoration` none, `$link-hover-decoration` underline, `$line-height-lg` 1.5, `$line-height-sm` 1.5, `$table-color` and `$table-hover-color` rgba(244,244,245,.6), `$input-border-color` #c1ccd3, `$input-color` #636c72, `$input-focus-color`, `$input-placeholder-color` #798892, `$input-disabled-bg` #e9ecef, `$input-group-addon-border-color`, `$input-group-addon-color` (follow-on of the input pins), `$dropdown-item-padding-x` 1.5rem, `$dropdown-header-padding` .5rem 1.5rem, `$list-group-item-padding-y/x` .75rem/1.25rem, `$alert-padding-y/x` .75rem/1.25rem, `$card-spacer-y/x` .75rem/1.25rem, `$pagination-padding-y` .5rem, `$zindex-modal-backdrop/-modal/-popover/-tooltip` 1040/1050/1060/1070, `$font-family-sans-serif` (BS4 stack). Also set and not counted by the diff because BS4 declares no equivalent or the pin sits outside the common names: `$body-emphasis-color` ($text-color), `$table-cell-padding-y/x` .75rem, `$form-check-input-bg` $dark, `$form-check-input-border` (visible `$gray-400`), `$form-check-input-gutter` 1.25rem, `$enable-rfs` false, `$enable-dark-mode` false, `$enable-shadows` true, the standalone `$primary..$light` colours.

**ACCEPTED (147):**
- 97 are `var(--bs-*)` indirections (border radii/widths, list-group, modal, nav-tabs, popover, toast, tooltip, thumbnail, kbd colours and so on). Their values come from `--bs-*` custom properties that resolve from base variables the theme already sets (`$border-radius`, `$body-color`, ...), so they render the same as BS4. No action.
- 50 are literal deltas, all inside the plan's permitted-P2 set or irrelevant to the Phase 3 surface: focus ring `.2rem` -> `.25rem` (`$btn-focus-width`, `$input-focus-width`, `$input-btn-focus-width` and the three `*-box-shadow`), `$popover-body/header-padding`, `$toast-padding-y`, `$kbd-*`, `$mark-*`, `$code-font-size`, `$figure-caption-font-size`, `$carousel-*`, `$form-feedback-icon-*`/navbar toggler SVG data URIs (same artwork, different URL-encoding), `$navbar-dark-color` .5 -> .55, `$link-hover-color` (BS5 `shift-color` vs BS4 `darken 15%`: slightly different hover blue), `$dropdown-link-hover-color`, `$cyan`/`$info` (BS4 side resolves its own `$info`, but the theme reads `theme-color('info')` = teal, which is what the pin sets), `$theme-colors` and `$colors` (same values; only the `"gray"` key quoting and BS5's extra `$gray-*` keys differ), `$grid-breakpoints`/`$container-max-widths` (BS5 adds `xxl`; deliberately not shimmed, only the `bs4-` helpers use the 5-key map), `$input-height*` (equal: `calc(0 * 2)` border), `$table-bg` (null vs `transparent`, equivalent), `$table-accent-bg`, `$headings-color`, `$hr-border-color`, `$tooltip-*`, `$breadcrumb-*`, `$nested-kbd-font-weight`, `$form-feedback-tooltip-line-height`.

To re-record: `node scripts/bs-var-diff.cjs [--all]`. Needs the Vue 2 tree's `vue/node_modules/bootstrap` 4.6.2; exits 2 with a message if absent (it is a recorder, not a CI gate; the gate is `theme-compile.mjs`).

## Breakpoints restored

Exact-token edits applied in the ported partials: the `.d-*-down-*` loop in `_utils.scss` (map, mixin and infix all use `$bs4-breakpoints`, so BS5's added `xxl` does not emit an unconditional `.d-xxl-down-none`, and BS4's unconditional `.d-xl-down-*` is reproduced as in Vue 2). The helpers `bs4-breakpoint-max()` and `bs4-media-breakpoint-down()` are defined and asserted. **Not yet applied:** the five component-level sites (`Sidebar.scss:31`, `Header.scss:7`, `Header.scss:84`, `Header.scss:121`, `Layout.scss:20`). Those component SCSS files do not exist in `vue/next` yet; whichever plan ports Sidebar/Header/Layout must use `bs4-media-breakpoint-down(` / `bs4-breakpoint-max(` there (and import `styles/app.scss`, which now provides them). `media-breakpoint-up` / `breakpoint-min` are unchanged between versions.

## SCSS silence-list change

`vite.config.js` now silences exactly `import`, `global-builtin`, `color-functions`, `if-function`, `slash-div` under `css.preprocessorOptions.scss`; `yarn build` prints no Sass deprecation output. The matching `vite-config.mjs` assertion requires exactly those five and `theme-compile.mjs` asserts zero other warnings. Migrating off them is DEFER-04.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Re-pointed `.text-bg-light` / `.text-bg-secondary` colours were dead**
- **Found during:** Task 2 compiled-CSS inspection
- **Issue:** BS5.3 `.text-bg-*` sets `color` with `!important`, so the plain `.badge-light { color }` rules re-pointed per the plan lost the cascade.
- **Fix:** `!important` on the two re-pointed `color` declarations, plus gate assertion `+b`.
- **Files modified:** `vue/next/src/styles/_overrides.scss`, `vue/next/tests/unit/theme-compile.mjs`
- **Commit:** `a035af7`

**2. [Rule 3 - Blocking] Three partials and the SVG icon set not in the plan's file list**
- **Found during:** Task 1
- **Issue:** `theme.scss` imports `_deploy-keys`, `_settings-pages`, `_device-detail`, and `_icons.scss` preloads 118 `src/assets/icons/*.svg` via `url(../../src/assets/icons/...)`; the theme cannot compile or build without them.
- **Fix:** copied them byte-close from `vue/src/styles` and `vue/src/assets/icons` (all three partials compile unchanged).
- **Commit:** `f7c8565`

**3. [Plan choice] `$table-bg: transparent` instead of BS4 `null`**
- BS5.3 interpolates `$table-bg` straight into `--bs-table-bg`; `transparent` renders identically and avoids an empty custom property.

No auth gates. No stubs. No new CSP origin (the one Google Fonts `@import` is existing; the build CSS contains only that and SVG `xmlns` URLs).

## Notes for later plans

- Component SCSS must `@import '../../styles/app.scss'` (the partial) and never `theme.scss`. Layout/Header/Sidebar must use the `bs4-` helpers at the five sites listed above.
- The 118 icon SVGs and the font families are emitted as hashed assets by the build (existing Vue 2 behaviour; perf-budget topic for Phase 7). The dist is 495 kB CSS / 78.5 kB gzip.
- `$link-hover-color` is the one visible P2 difference on the shell (hover blue shade).
- Screenshot parity (767/768/991/992 and 459/460 px; abc-checkbox checked/unchecked/focus/disabled) remains the manual operator step.

## Verification

- `node tests/unit/theme-compile.mjs`: 11/11, 0 non-silenced warnings.
- `node tests/unit/vite-config.mjs`: pass with the silence-list assertion.
- `yarn test:unit`: green, drift-guard 13/13 byte-identical.
- `NODE_ENV=production VUE_APP_BUILD_HASH=abcdef0 ENVIRONMENT=production yarn build` then, same env, `yarn test:contract`: source contract 0 violations, `dist-contract OK` (hash abcdef0, env production), CSP gate PASS.
- Acceptance greps: `"gray"` in pins >= 1; `default` in pins >= 1; `bootstrap-vue-next/src/styles/styles.scss` in `theme.scss` = 1; `bootstrap-vue/src/index` anywhere in `src/styles` = 0; `styles/theme.scss` in `main.js` = 1.

## Self-Check: PASSED
