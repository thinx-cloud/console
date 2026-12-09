---
phase: 02-toolchain-dark-delivery-skeleton
plan: 02
subsystem: build-gates
tags: [gates, contract, csp, vite, webpack-isms, pins]
requires:
  - phase: 02-toolchain-dark-delivery-skeleton
    provides: "02-01 vue/next scaffold (vite.config.js, src/env.js, ignore-amcharts plugin, dist-contract.cjs, yarn.lock)"
provides:
  - "check-source-contract.cjs: nine-rule webpack-ism / env-reader gate with --selftest"
  - "pins.cjs: exact-pin, package.json and yarn.lock gate"
  - "vite-config.mjs: resolved-config assertions on the real vite.config.js"
  - "ignore-amcharts.cjs: plugin predicate test"
  - "security/csp.cjs: Vue 3 CSP gate (nomodule + type=module checks, --selftest)"
  - "package.json test chain: test:unit (expanded), test:src, test:csp, test:csp:dist, test:contract"
affects: [02-03 Dockerfile build-vue3 stage (runs yarn test:contract), 02-04 test_vue_next CI job (runs the full suite)]
tech-stack:
  added: []
  patterns:
    - "Node-built-ins-only gates, <rule> <file>:<line> output, exit 0/1/2"
    - "Each gate proves it can go red (seeded self-test or mutation) and green"
key-files:
  created:
    - vue/next/tests/contract/check-source-contract.cjs
    - vue/next/tests/unit/pins.cjs
    - vue/next/tests/unit/vite-config.mjs
    - vue/next/tests/unit/ignore-amcharts.cjs
    - vue/next/tests/security/csp.cjs
  modified:
    - vue/next/package.json
key-decisions:
  - "Added a ninth rule, bare-import-meta-env, that also fires inside src/env.js, so the 'named properties only' invariant in env.js is enforced, not just the single-reader rule."
  - "csp.cjs resolves the nginx conf from vue/default.conf by default (relative to the script) and CSP_CONF against the current directory, so it runs from any cwd."
  - "csp.cjs requires type=module only on entry documents (index.html, dist/index.html); other public/ HTML only gets the inline-script/handler/javascript:/nomodule checks."
requirements-completed: [TOOL-04, TOOL-06]
status: complete
commits: 3
plan_head_before: c9a3a05bccf2b5ae83d65d3c0e09a1d1d67af502
plan_head_after: 9cd7072f0ce6f3b3d22087a9dc61605f494767e2
actuals:
  tokens: 24000
  tasks: 3
  commits: 3
completed: 2026-12-09
---

# Phase 2 Plan 02: Gate Suite Summary

**Machine-enforced contracts for vue/next: a nine-rule source gate with a seeded self-test, exact-pin and resolved-vite-config gates, an amCharts predicate test, and a Vue 3 CSP gate, all Node built-ins, wired into the test:unit / test:contract script chain.**

## What was built

- **`tests/contract/check-source-contract.cjs`** scans `src/**/*.{vue,js,mjs,scss,css}` and fails on `import.meta.env` outside `src/env.js`, a bare `import.meta.env` anywhere, `process.env`, `require(`, `require.context`, `module.exports`, `__webpack_*`/`webpackChunkName`/`webpackInclude` (raw-line scan), `~`-prefixed Sass/CSS imports, and extensionless `.vue` imports (`./`, `../`, `@/`). `--selftest` (50 assertions) seeds one violation per rule, checks it goes red with a `<rule> <file>:<line>` line and a count of exactly 1, then rewrites the file clean and checks it goes green. Also covers usage errors (exit 2).
- **`tests/unit/pins.cjs`** enforces exact `x.y.z` specs, the ten D-01 pins, no `@vitejs/plugin-legacy`, `type: module`, `engines.node >=22.13`, no `prepare`/`postinstall`, and that `yarn.lock` resolves each of the ten to its pin (header spec match plus `version` line).
- **`tests/unit/vite-config.mjs`** resolves the real `vite.config.js` for `build`/`production` and asserts `envPrefix` has `VUE_APP_` and not `''`, `assetsInlineLimit` 0, `base` `/`, `/api` and `/device` proxies, no legacy plugin, `vite:vue` present. Prints `envPrefix=["VUE_APP_"] proxy=/api,/device`.
- **`tests/unit/ignore-amcharts.cjs`** (12 checks): virtual `\0` id for `pdfmake`/`xlsx`/`canvg` from an `@amcharts/amcharts4` importer (POSIX and Windows separators, subpaths), `null` from an app file, for unrelated specifiers, look-alike names and no importer; the virtual id loads as an empty module.
- **`tests/security/csp.cjs`**: copy of the Vue 2 gate adapted to `vue/next` (conf from `../default.conf` or `CSP_CONF`; scans `index.html`, `public/`, and `dist/` with `--dist`), keeping all original assertions, adding `nomodule` rejection and the `type="module"` entry requirement, plus a 9-case `--selftest`.
- **`package.json`** scripts: `test:unit` (build-env, source selftest, pins, vite-config, ignore-amcharts, csp selftest, csp), `test:src`, `test:csp`, `test:csp:dist`, `test:contract` = source gate, dist-contract, csp `--dist`.

## Task commits

| Task | Commit | What |
| ---- | ------ | ---- |
| 1 | `84c57b7` | feat(02-02): source-contract gate with seeded self-test; test:src, test:contract |
| 2 | `f7735f5` | test(02-02): pins.cjs and vite-config.mjs; extend test:unit |
| 3 | `9cd7072` | test(02-02): ignore-amcharts.cjs and adapted csp.cjs; test:csp, test:csp:dist |

## Requirements

- **TOOL-04** (no build-time env survives, single reader): satisfied. The source gate rejects every `process.env` and `import.meta.env` read outside `src/env.js` and any bare `import.meta.env`; the dist side is held by 02-01's dist-contract, now chained in `test:contract`.
- **TOOL-06** (webpack-isms removed and gated): satisfied. Six webpack-ism rules plus the `.vue` extension rule fail the gate, proven red/green by `--selftest`; the clean scaffold exits 0.

## must_haves verification

| Truth | Result |
| ----- | ------ |
| Source gate exits 1 on seeded violations, 0 on the clean scaffold, `--selftest` red-then-green | PASS: scaffold `OK: 0 violations`; selftest 50 passed, 0 failed |
| `pins.cjs` fails on non-exact, wrong pin, legacy plugin, lifecycle script | PASS: green on repo (7 checks, 10 pinned); mutation in a scratch copy (caret on vue, pinia 4.1.1, added postinstall) each exited 1 |
| `vite-config.mjs` asserts the resolved knobs | PASS: `vite-config OK: envPrefix=["VUE_APP_"] proxy=/api,/device` |
| `ignore-amcharts.cjs` virtual id vs null | PASS: 12 checks |
| CSP gate passes on `index.html`, `public/`, and `--dist`, rejecting inline body, handler, `javascript:`, `nomodule` | PASS: `CSP_CONF=../default.conf node tests/security/csp.cjs --dist` exit 0 after a production build; selftest 9 passed |

Plan-level verification: `yarn test:unit` and `yarn test:contract` pass after `NODE_ENV=production yarn build`; `node scripts/check-vue2-constructs.cjs` from `vue/` reports `OK: 0 Vue 2 construct(s), enforcing`. I did not re-run `yarn install --frozen-lockfile` (the node_modules from 02-01 were reused, as instructed).

## Deviations from Plan

### Auto-added

**1. [Rule 2 - Missing critical functionality] ninth rule `bare-import-meta-env`**
- **Found during:** Task 1
- **Issue:** The plan lists eight rules, but the must_have names "bare `import.meta.env`", and a single-reader rule that skips `src/env.js` would let a bare `import.meta.env` (which inlines every `VUE_APP_*` value, including the Rollbar token) pass inside the one file it exempts.
- **Fix:** Added the rule; it fires everywhere including `env.js`, and `env.js` as written (named properties only) passes.
- **Files modified:** `vue/next/tests/contract/check-source-contract.cjs`
- **Commit:** `84c57b7`

**2. [Rule 2] `--selftest` for `csp.cjs`**
- The plan asked only for adapted assertions; a gate that has never been seen to fail is the thing this plan exists to avoid, so a 9-case seeded selftest was added and chained into `test:unit`.
- **Commit:** `9cd7072`

None otherwise: the plan was executed as written.

## Notes for downstream plans

- `test:contract` requires a fresh production build in the same environment (`dist-contract` derives expected values from the build's env). 02-03 must run it in the same `RUN` as `yarn build`.
- `test:unit` includes `vite-config.mjs`, which needs `vue/next/node_modules` (vite), so `test_vue_next` must install first. The other gates are Node built-ins only.
- `csp.cjs` reads `vue/default.conf`; when 02-03/02-05 add the cookie `map` to that conf, the CSP gate keeps passing as long as the single `add_header "Content-Security-Policy" "..." always` line stays intact.
- `yarn.lock` is tracked at `vue/next/yarn.lock` (checked: `git ls-files` lists it; no ignore rule matches it).

## Known Stubs

None.

## Threat Flags

None. No new network endpoints, auth paths or trust-boundary schema changes; T-02-03 and T-02-04 mitigations (no lifecycle scripts, production-mode marker chained into `test:contract`) are in place.

## Self-Check: PASSED

- Created files exist: check-source-contract.cjs, pins.cjs, vite-config.mjs, ignore-amcharts.cjs, csp.cjs (all FOUND).
- Commits `84c57b7`, `f7735f5`, `9cd7072` are ancestors of HEAD (FOUND).
