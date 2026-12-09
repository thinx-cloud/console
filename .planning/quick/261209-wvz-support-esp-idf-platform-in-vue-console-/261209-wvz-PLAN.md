---
id: 261209-wvz
type: quick
status: in-progress
title: Support the esp-idf platform in the Vue console UI (issue #589)
issue: https://github.com/suculent/thinx-device-api/issues/589
created: 2026-12-09
---

# Quick Task 261209-wvz — esp-idf platform support (#589)

## Problem

A device that reports a platform like `esp-idf:esp32s3` is rendered as the **unknown**
platform in the Vue console. `basePlatform()` already strips the `:board` suffix
(`split(':')[0]`), but `esp-idf` is not a key in `PLATFORMS`, so it falls through to
`unknown`. Issue #589 asks that it collapse to a first-class **esp-idf** platform and
that the board/MCU part behind `:` be dropped in the platform label/bullet.

## Locked decisions (operator)

- **Both Vue trees only.** The shared core `utils/platforms.js` is byte-identical across
  `vue/src` (Vue 2, frozen, in production) and `vue/next/src` (Vue 3), enforced by
  `vue/next/tests/contract/drift-guard.cjs`. The entry is added identically to both. The
  deprecated legacy AngularJS console (`src/app`) is intentionally **not** touched.
- **`build: false`.** THiNX has no esp-idf builder (worker builders are nodemcu /
  micropython / mongoose / arduino) and `lib/thinx/deployment.js supportedPlatform()`
  returns false for esp-idf. So the UI marks it vendor-firmware only (like sigfox). This
  makes the change a **parity-fix with the backend**, not a speculative feature.
- **Freeze.** Touching the frozen `vue/src` requires a `Vue2-Freeze:` trailer; classified
  `parity-fix` (align Vue 2 with the backend platform value). The two trees are changed in
  one atomic commit carrying the trailer, keeping the byte-identical invariant atomic.

## Tasks

1. **Add the `esp-idf` platform entry** to `vue/src/utils/platforms.js` and
   `vue/next/src/utils/platforms.js` (byte-identical): `'esp-idf': { label: 'ESP-IDF',
   build: false }`, with a comment citing #589 and the backend parity rationale.
2. **Add the palette colour** `(esp-idf, #CE1A1A, #FFFFFF)` to both `styles/_platforms.scss`
   files — an Espressif red at 5.55:1 white-text contrast (clears the ≥4.5:1 rule).
3. **Regression test** `vue/next/tests/unit/platforms.mjs`, wired into `vue/next`
   `test:unit`: asserts `esp-idf:esp32s3` → key `esp-idf`, label `ESP-IDF`, `build:false`,
   the `:board` suffix is dropped, and genuinely unknown values still fall back to unknown.

## Verify

- `vue/next`: `node tests/unit/platforms.mjs`; `yarn test:unit` (drift-guard byte-identical +
  theme-compile of the SCSS); `NODE_ENV=production VUE_APP_BUILD_HASH=abcdef0
  ENVIRONMENT=production yarn build && yarn test:contract`.
- `vue`: `node scripts/check-vue2-freeze.cjs --strict` green (in-scope commit trailered).

## Out of scope / deferred

- Legacy AngularJS console (`src/app`) — under deprecation.
- Backend / worker esp-idf build support — none exists; UI stays consistent with that.
- Pushing to `thinx-staging` (= production deploy) — operator-gated, surfaced after commit.
