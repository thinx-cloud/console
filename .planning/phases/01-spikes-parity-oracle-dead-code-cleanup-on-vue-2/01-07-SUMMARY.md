---
phase: 01-spikes-parity-oracle-dead-code-cleanup-on-vue-2
plan: 07
subsystem: console-vue2-test-oracle
tags: [test-01, cypress, cypress-16, config-migration, vue2]
requires: [01-06]
provides:
  - "cypress 16.3.0 (exact devDependency) running the 17-spec parity oracle on Vue 2"
  - "vue/cypress.config.js with e2e block and setupNodeEvents -> config.expose booleans (LIVE_LOGIN, HAS_LOGIN_CREDS, HAS_ADMIN_CREDS)"
  - "vue/cypress/support/e2e.js and commands.js (JS, no TypeScript left under cypress/support or cypress/plugins)"
  - "cy.env()/Cypress.expose() credential handling (secrets via cy.env, public booleans via expose)"
affects: [01-08, 01-09, 01-10, phase-2, phase-4]
tech-stack:
  added: ["cypress 16.3.0 (was ^9.5.4)"]
  patterns: ["setupNodeEvents publishes public booleans to config.expose; secrets read with cy.env([...]) inside the command chain"]
key-files:
  created:
    - vue/cypress.config.js
  modified:
    - vue/package.json
    - vue/yarn.lock
    - vue/cypress/support/e2e.js
    - vue/cypress/support/commands.js
    - vue/cypress/support/credentials.js
    - vue/cypress/integration/admin.spec.js
    - README.md
  deleted:
    - vue/cypress.json
    - vue/cypress/support/index.ts
    - vue/cypress/support/commands.ts
    - vue/cypress/plugins/index.ts
    - vue/cypress/plugins/tsconfig.json
key-decisions:
  - "Converted the three TS Cypress files to JS instead of bumping typescript (stays ~4.5.5; Cypress 15+ wants TS 5)."
  - "Skip gates read public Cypress.expose booleans; the password and admin secrets are only read through cy.env([...]) inside cy.login()/cy.loginAsAdmin()."
  - "loginCredentials() now returns a Cypress chain (cy.env based), not a plain object; only cy.login() calls it."
  - "Stayed on Electron (deprecated warning only): the CI image has no Chrome."
status: complete
requirements-completed: []
requirements-partial: [TEST-01]
estimate:
  tokens: 52000
actuals:
  tokens: 4200
  tasks: 3
  commits: 3
plan_head_before: a9a4a85ec3d1c2fecf5006f769f212d03125bc07
plan_head_after: 4c261e4aad6af721b50e17f0381a131645aa87fc
duration: "~35 min (mostly three CI-image runs: 2 min, 10 min, 1.5 min, plus fixes)"
completed: 2026-12-02
---

# Phase 1 Plan 07: Cypress 9 to 16.3.0 on Vue 2 (TEST-01, first half) Summary

Cypress is now 16.3.0 (exact pin). The config moved from `cypress.json` to `cypress.config.js`, the Cypress TypeScript files are JavaScript, the removed `Cypress.env()` API is rewritten, and the full suite passes under Cypress 16 in the CI image (Node 24) with the same totals as the baseline: 100 tests / 90 passing / 0 failing / 10 pending.

## Tasks

| # | Task | Result | Commit |
|---|------|--------|--------|
| 1 | Cypress 16.3.0 package-legitimacy gate (blocking-human) | Approved by the operator (same pin vetted at 01-04; the approval explicitly covered this repo install). Pin facts re-checked before install: `npm view cypress@16.3.0` resolves to the cypress-io repo tarball. No commit. | n/a |
| 2 (tracer) | Install, migrate to `cypress.config.js`, convert TS support files | `support-smoke.spec.js` green under Cypress 16.3.0 in the CI image (3/3) | `607bcd3` (install), `7623f0d` (migration) |
| 3 | Rewrite `Cypress.env()`, green the full suite at 100/90/10 | Full `yarn test:unit && yarn build:perf && yarn test:ci` exit 0, 100 / 90 / 0 / 10 | `4c261e4` |

### Task 2 detail

- `yarn --cwd vue add -D cypress@16.3.0 --exact` committed on its own (package.json + yarn.lock). Done on the host with `CYPRESS_INSTALL_BINARY=0 --ignore-engines` because host Node is 25.1.0 (cypress 16 requires `^22 || ^24 || >=26`); the binary is downloaded and run only inside the CI image. The lockfile is unaffected by those flags. Yarn also re-sorted `husky` in package.json; that reorder was reverted so the diff is the one `cypress` line. All resolved URLs in the lock diff are registry.yarnpkg.com.
- `cypress.config.js` follows RESEARCH Q5: top-level `defaultCommandTimeout`, `taskTimeout`, `pageLoadTimeout`, `requestTimeout`, `responseTimeout`, `chromeWebSecurity`, `blockHosts`; `e2e` block with `baseUrl`, `specPattern cypress/integration/**/*.spec.js`, `supportFile cypress/support/e2e.js`, `testIsolation: true`, and `setupNodeEvents`. `execTimeout` and the `component` block are dropped; `cypress.json` removed.
- `support/index.ts` became `support/e2e.js` with only the three import lines (`./commands`, `./session`, `./api-stubs`; the vue-warn import is added by 01-10). `support/commands.ts` became `commands.js` (no type syntax to strip). `cypress/plugins/` is gone. `typescript` is still `~4.5.5`.

### Task 3 detail

- `credentials.js`: `hasLoginCredentials()` and `liveLoginEnabled()` read `Cypress.expose('HAS_LOGIN_CREDS')` / `('LIVE_LOGIN')`. `loginCredentials()` yields `{ username, password }` through `cy.env([...])`.
- `commands.js`: `cy.login()` and `cy.loginAsAdmin()` do their work inside the `cy.env(...)`/`loginCredentials()` `.then()`; the password never touches `expose`.
- `admin.spec.js`: the `beforeEach` gate reads `Cypress.expose('HAS_ADMIN_CREDS')`.
- Stale "auto-promoted to Cypress.env" comments were fixed, and the one README pointer to `commands.ts` now points at `commands.js` and describes the new gating.

## Verification

Run through `bash vue/scripts/ci-image-run.sh` (Node 24, Cypress 16.3.0, Electron):

| Check | Result |
|-------|--------|
| `support-smoke.spec.js` under Cypress 16 | 3 passing |
| `yarn test:unit` | all ok (dead-code-guard, filter-removal, cypress-junit-reporter, audit-gaps etc.) |
| `yarn build:perf` | "All performance budgets passed." |
| `yarn test:ci` (Cypress 16.3.0) | `All specs passed!` 100 tests / 90 passing / 0 failing / 10 pending, 07:46; JUnit shows 17 files, 100 testcases, 10 skipped, 0 failures |
| Pending breakdown | `admin.spec.js` 4, `login.spec.js` 6 (matches 01-BASELINE: the credential-gated live-API tests) |
| Scratch proof of the credentials path (not committed) | With `CYPRESS_ADMIN_USER/PASS`, `CYPRESS_THINX_TEST_USER`, `CYPRESS_LOGIN_PASSWORD` and `CYPRESS_LIVE_LOGIN=1` set, all three expose booleans were `true`, `cy.env` returned the values (a missing key yielded `undefined`), `loginCredentials()` resolved mixed env names and explicit arguments, and `Cypress.expose()` held no secret. The spec was deleted after the run. |
| `package.json` | `cypress` `16.3.0`, `typescript` `~4.5.5`; no `.ts` under `cypress/support` or `cypress/plugins` |

The plan's `grep -qE "100 tests.*90 passing.*10 (skipped|pending)"` does not match Cypress 16's table output (it prints `100  90  -  10`), so the totals were read from the summary table and the JUnit files instead.

## Deviations from Plan

**1. [Rule 1 - Bug] `slowTestThreshold` is invalid at the config root in Cypress 16**
- **Found during:** Task 2 smoke run (first attempt exited 1: "The slowTestThreshold configuration option is invalid when set from the root of the config object").
- **Issue:** RESEARCH Q5's verbatim config placed it at the top level.
- **Fix:** moved `slowTestThreshold: 10000` into the `e2e` block.
- **Files modified:** `vue/cypress.config.js`. **Commit:** `7623f0d`.

**2. [Rule 1 - Bug] `HAS_LOGIN_CREDS` in RESEARCH Q5 only checked the user name**
- **Found during:** Task 2 config authoring.
- **Issue:** the snippet computed `!!(THINX_TEST_USER || LOGIN_USERNAME)`, but the old `hasLoginCredentials()` required a user name AND a password (either env name for each). With only a user set it would have un-skipped the live-login test and thrown from `cy.login()`.
- **Fix:** `(THINX_TEST_USER || LOGIN_USERNAME) && (THINX_TEST_PASSWORD || LOGIN_PASSWORD)`.
- **Files modified:** `vue/cypress.config.js`. **Commit:** `7623f0d`.

**3. [Rule 3 - Blocking] Host install needed `--ignore-engines`**
- Host Node 25.1.0 fails Cypress 16's engine check. Used `CYPRESS_INSTALL_BINARY=0 yarn add ... --ignore-engines` on the host only; the CI image installs with `--frozen-lockfile` on Node 24 without flags. Not a package-name or version change.

**4. [Scope, minor] README.md pointer updated**
- `README.md` referred to `vue/cypress/support/commands.ts` and the inline admin check; updated to the new file and the expose gate (part of `4c261e4`).

## Requirement status

TEST-01 is only half done here (the Cypress 16 upgrade). `requirements.mark-complete` marked it complete, but the requirement also covers the `data-cy` selector hardening in 01-08, 01-09, 01-10 and 01-13, which all declare TEST-01. The REQUIREMENTS.md checkbox and traceability row were therefore reverted to Pending; the last plan that declares TEST-01 should close it.

## Auth gates

The package-legitimacy checkpoint (Task 1) was already approved by the operator before this run; no new gates.

## Known Stubs

None introduced.

## Threat Flags

None. `cypress.config.js` `expose` carries booleans only (T-01-11 mitigated; checked in the scratch proof). T-01-10 mitigated by the Task 1 approval, the exact pin and a lockfile with registry.yarnpkg.com URLs only.

## Notes for later plans

- Cypress 16 runs on Electron only here and prints a deprecation warning on every run; the Chrome/Electron question (RESEARCH A6) is still open.
- `test:ci` now takes about 8 minutes of Cypress time in the CI image (baseline recorded 3:41 on the same suite under Cypress 9.7.0). The time was not investigated; no test failed or flaked. Worth a look if the CI job time limit matters.
- 01-10 adds `import './vue-warn'` to `cypress/support/e2e.js`.

## Self-Check: PASSED

- FOUND: vue/cypress.config.js, vue/cypress/support/e2e.js, vue/cypress/support/commands.js; cypress.json, support/index.ts, support/commands.ts, plugins/index.ts all absent.
- FOUND commits: 607bcd3, 7623f0d, 4c261e4.
