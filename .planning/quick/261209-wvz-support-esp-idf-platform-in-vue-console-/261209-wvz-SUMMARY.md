---
id: 261209-wvz
type: quick
status: complete
title: Support the esp-idf platform in the Vue console UI (issue #589)
issue: https://github.com/suculent/thinx-device-api/issues/589
date: 2026-12-09
commit: 990882a
---

# Quick Task 261209-wvz — esp-idf platform support (#589)

## Outcome

`esp-idf:esp32s3` (and any `esp-idf:<board>`) now collapses to a first-class **ESP-IDF**
platform in the Vue console instead of rendering as *unknown*. The `:board` suffix was
already stripped by `basePlatform()` (`split(':')[0]`); the only gap was that `esp-idf`
was not a known key in `PLATFORMS`. Adding the key fixes the collapse; the bullet/label
shows the fixed display name `ESP-IDF`, never the raw string.

## Changes (commit 990882a, branch thinx-staging)

- `vue/src/utils/platforms.js` **and** `vue/next/src/utils/platforms.js` (byte-identical):
  added `'esp-idf': { label: 'ESP-IDF', build: false }` with a comment citing #589 and the
  backend-parity rationale.
- `vue/src/styles/_platforms.scss` **and** `vue/next/src/styles/_platforms.scss`: added the
  palette tuple `(esp-idf, #CE1A1A, #FFFFFF)` — an Espressif red at 5.55:1 white-text
  contrast (clears the module's ≥4.5:1 rule; Espressif's exact #E8362D only reaches 4.20).
- `vue/next/tests/unit/platforms.mjs` (new) + wired into `vue/next` `test:unit`: regression
  guard that `esp-idf:esp32s3` → key `esp-idf`, label `ESP-IDF`, `build:false`, the board
  suffix is dropped, and genuinely unknown values still fall back to unknown.

## Decisions

- **Both Vue trees, byte-identical.** `utils/platforms.js` is drift-guarded
  (`vue/next/tests/contract/drift-guard.cjs`), so the entry had to land identically in both.
- **`build: false`** — no THiNX esp-idf builder exists and `lib/thinx/deployment.js
  supportedPlatform()` returns false for esp-idf, so the UI marks it vendor-firmware only
  (same treatment as sigfox). This makes the change a parity-fix with the backend.
- **Freeze** — the frozen `vue/src` change carries `Vue2-Freeze: parity-fix recognise
  backend esp-idf platform`; both trees changed in one atomic commit.
- **Legacy AngularJS console (`src/app`) not touched** (operator decision — under deprecation).

## Verification (all green)

- `vue/next` `yarn test:unit`: theme-compile 11/11 (SCSS compiles with the new colour),
  `platforms.mjs` ok, drift-guard **13/13 byte-identical**.
- `vue/next` `NODE_ENV=production VUE_APP_BUILD_HASH=abcdef0 ENVIRONMENT=production yarn build`
  (exit 0) `&& yarn test:contract`: source-contract 0 violations, `dist-contract OK
  hash=abcdef0 env=production year=2026`, CSP pass.
- `vue` `node scripts/check-vue2-freeze.cjs --strict`: OK, 4 in-scope commits, all trailered.

## Deferred / follow-up

- **Not pushed.** A `thinx-staging` push of this console submodule (plus a parent-repo
  submodule-pointer bump) is the production deploy — operator-gated. Awaiting go-ahead.
- No backend/worker change (no esp-idf builder; UI is consistent with that).
