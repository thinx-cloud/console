# Phase 1: Spikes, Parity Oracle & Dead-Code Cleanup (on Vue 2) - Research

**Researched:** 2026-11-30
**Domain:** Execution detail for a Vue 2.6 / vue-cli 5 console (`services/console/vue`): dead-code deletion, template-filter removal, baseline tag + freeze, Cypress 9 to 16 upgrade with selector hardening, warning/grep gates, and five de-risking spikes for the Vue 3 build that comes after.
**Confidence:** HIGH for repo facts, deletion list, filter list, Cypress 16 breaking changes, SPIKE-03/04/05 pre-answers. MEDIUM for bootstrap-vue-next runtime behaviour (source read, not yet run in a browser) and Rollbar 4.x end-to-end redaction (source read, payload test not yet run).

**Method note.** The milestone ecosystem research (`.planning/research/*`) was consumed, not redone. Where it was wrong or stale, this file says so (section "Findings that change the plan"). Several spikes were **pre-run** in scratch directories outside the repo (Docker `thinxcloud/console-build-env:vue`, `--ignore-scripts`). Nothing in the repo was modified. No `CONTEXT.md` exists for this phase, so there are no locked decisions beyond the ROADMAP/REQUIREMENTS text.

**Tag legend:** `[VERIFIED: x]` = confirmed by a command run or a file read this session (quote beside discrete values). `[CITED: url]` = official docs read this session. `[ASSUMED]` = not verified; collected in the Assumptions Log.

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| CLEAN-01 | Delete dead Visits/demo components + only-consumers | Exact delete list, `main.js` edits, removable deps, `csp-browser.cjs` coupling (section "Q1") |
| CLEAN-02 | Remove template filters | 8 usages / 4 files / 3 filters with replacement methods + the one `.cjs` anchor that must change (section "Q2") |
| CLEAN-03 | Baseline git tag + security-only gate | Existing `v1.999` tag is NOT the production state; correct tag target; enforceable freeze guard (section "Q3") |
| SPIKE-01 | bootstrap-vue-next 1.2.4 completeness | Source-level findings + exact spike build/evidence (section "Q4 / SPIKE-01") |
| SPIKE-02 | Rollbar 2.x to 4.x redaction parity | Source diff + Cypress payload test design (section "Q4 / SPIKE-02") |
| SPIKE-03 | pinia@4.1.0 + devtools-api under yarn classic | PRE-RUN in the real build-env image, verdict already evidenced (section "Q4 / SPIKE-03") |
| SPIKE-04 | Vite env / NODE_ENV / Node / plugin-legacy | PRE-RUN, all four unknowns answered with output (section "Q4 / SPIKE-04") |
| SPIKE-05 | Operator sign-off + CSP host identity | Host identity verified live; sign-off packet (section "Q4 / SPIKE-05") |
| TEST-01 | Cypress 16 on Vue 2, `data-cy` only | Config migration, `Cypress.env()` removal, selector table, version picks (section "Q5") |
</phase_requirements>

## Summary

Phase 1 is mostly mechanical, but ten facts found in the repo change how it must be planned. The biggest: the existing git tag `v1.999` is **318 commits behind** production, so it cannot be the rollback anchor the roadmap describes; Cypress 16 **removes `Cypress.env()`**, which the repo's support code and one spec use; `eslint-plugin-cypress@7.x` (the "newest 14-day-old" the roadmap suggests) needs **ESLint >= 10**, which the Vue 2 toolchain (ESLint 8.57.1) cannot run; and deleting the global `VCalendar` registration breaks a probe in `tests/security/csp-browser.cjs`.

Three of the five spikes are already answered with evidence: SPIKE-03 (Pinia 4.1.0 needs the explicit `@vue/devtools-api@8.2.1` under yarn classic, proven both ways), SPIKE-04 (all four unknowns answered by real `vite build` runs), and SPIKE-05's host identity (verified live). SPIKE-01 has strong source-level findings that already change the design (use `createBootstrap()` **and** `<BApp>`; `useModal().hide(trigger, id)` has the arguments in the opposite order to `$bvModal.hide(id)`). SPIKE-02 needs the browser payload test, which this file designs (Cypress-based, because the Playwright harness is not a repo dependency).

The Vue 3 migration-lint inventory was produced read-only with the repo's **existing** ESLint 8.57.1 + eslint-plugin-vue 8.7.1 (no toolchain change), and matches an independent ESLint 9 + plugin 10.12.1 run exactly.

**Primary recommendation:** Tag production (`b9b0b10`) as `vue2-baseline` first (zero risk, before any edit), then run spikes in scratch dirs, then CLEAN-01, CLEAN-02, Cypress runner upgrade (serialize anything touching `package.json`/`yarn.lock`), selector hardening, gates, and finally the `vue2-frozen` tag + freeze guard at phase close. Ship as Vue 2 only through the normal `thinx-staging` flow.

## Findings that change the plan (read first)

| # | Finding | Evidence | Consequence |
|---|---------|----------|-------------|
| F1 | **`v1.999` is not the production baseline.** | `git describe` of the console submodule prints `v1.999-318-g97b6318`; `git diff --stat v1.999 HEAD -- vue` = `146 files changed, 30618 insertions(+), 1105 deletions(-)`; parent `git ls-tree HEAD services/console` = `160000 commit b9b0b10365d7043c473b67eb04f8f018f8ffb30c` [VERIFIED: git] | Tag a **new** annotated tag on `b9b0b10` (parent HEAD `440f685b` == `origin/thinx-staging`, i.e. what was pushed/deployed). Do not reuse `v1.999`. |
| F2 | **Cypress 16 removes `Cypress.env()`** (and `cy.exec`, `execTimeout`, `allowCypressEnv`; Node 20 AND 25 dropped; `keystrokeDelay` 10 to 0; Electron deprecated). | Official migration guide [CITED: docs.cypress.io/app/references/migration-guide]. Repo uses `Cypress.env(...)` in `cypress/support/credentials.js:23,48`, `cypress/support/commands.ts:97-98`, `cypress/integration/admin.spec.js:10-11`; `cypress.json` has `"execTimeout": 60000` [VERIFIED: git grep] | TEST-01 includes an env-access rewrite. Local Node is **v25.1.0** (`node --version`), which Cypress 16 rejects: run Cypress via the CI image (Node 24.22.3) or Node 22/24. |
| F3 | **`eslint-plugin-cypress@7.x` needs ESLint >= 10.** | `npm view eslint-plugin-cypress@7.0.5 peerDependencies` = `{"eslint":">=10","@typescript-eslint/parser":">=8"}`; 4.x-6.x need `>=9`; 3.6.0 needs `>=7` [VERIFIED: npm registry]. Installed `eslint` is `8.57.1`, plugin is `2.15.2`, and the plugin is **not wired** into `.eslintrc` or `eslintConfig` [VERIFIED: file read + git grep] | Roadmap note "pick newest >= 14 days" resolves to `7.0.5` (2026-11-13) but it cannot run on the Vue 2 tree. Leave the devDependency alone in Phase 1 (or `3.6.0` if linting specs is wanted). `7.0.5` belongs to `vue/next` (Phase 2, ESLint 10). |
| F4 | **`tests/security/csp-browser.cjs` depends on the global `v-calendar` registration.** | Lines 142-147: `const calendar = new vm.$options._base({ parent: vm, render: h => h('v-calendar') });` ... `await page.locator('.vc-container').waitFor();` and `tests/security/README.md:43` [VERIFIED: file read] | CLEAN-01 must edit this probe (drop the calendar half, keep the toast half). It is not run in CI (needs Playwright, which is not in `package.json`), so a miss would be silent. |
| F5 | **One `.cjs` unit test anchors on the filter syntax.** | `tests/unit/milestone-v116.cjs:435`: `mutate('<td>{{ build.date | fromNow }}</td>', '<td tabindex="0">{{ build.date | fromNow }}</td>')` and `:143` `filters: { fromNow: v => (v ? String(v) : '—') }` [VERIFIED: file read] | CLEAN-02 forces a one-line edit to that spec. Record it so Phase 4's "no `.cjs` spec edited" criterion is measured against the `vue2-frozen` tag, not against Phase 1 start. |
| F6 | **Construct counts in the milestone research are stale.** | Inventory run: `.sync` = **0** (research said 7); `@dismissed` = **18** in 11 files (research said 14); `slot=` = **9** (8 after Calendar is deleted); `Vue.set` = 3 sites (`List.vue:74`, `Notifications.vue:85,92`); `$listeners` = 3 lines in `Widget.vue` (not `IconButton`) [VERIFIED: eslint + git grep] | Size the gate and the Phase 3/5 wrapper layer from these numbers. |
| F7 | **The repo's own ESLint can run the Vue 3 migration rules.** | `eslint 8.57.1`, `eslint-plugin-vue 8.7.1`, `vue-eslint-parser 8.3.0` produced the identical counts as ESLint 9.39.4 + plugin 10.12.1 + parser 10.4.1 [VERIFIED: both runs] | The "read-only scan" and the lint half of the gate need **no new dependency**. |
| F8 | **Live CSP is the shared gluster file and differs from `vue/default.conf`.** | `curl -sI https://console.thinx.cloud/` returns `script-src 'self' ... https://d37gvrvc0wt4s1.cloudfront.net https://cdnjs.cloudflare.com 'unsafe-eval'`; `vue/default.conf` `script-src` has no `'unsafe-eval'` [VERIFIED: curl + file read]. `CHANGELOG.md` [Unreleased] claims "Legacy CSP swaps `d37gvrvc0wt4s1.cloudfront.net` and `cdnjs.cloudflare.com` for `cdn.rollbar.com`" but `src/default.conf:23` and the live header still list both [VERIFIED] | Phase 1 changes **no** CSP. Flag the CHANGELOG discrepancy to the operator in the SPIKE-05 packet. |
| F9 | **More orphans exist than the roadmap list.** | Static import-graph from `main.js` (398 of 740 `src/` files reachable) + `git grep`: `components/Form/Form.{vue,scss}`, `components/Notifications/NotificationsDemo/{Messages,NewNotificationsList,NotificationsList,Progress}.vue`, `core/screenHelper.js`, `pages/Visits/Visits.scss` have no consumer [VERIFIED: script + git grep] | Not in CLEAN-01's list: include only if the operator extends the sign-off (Open Question 1). `NotificationsDemo/ListGroup.scss` is **live** (`Notifications.vue:123`). |
| F10 | **`yarn test:unit` is green at baseline.** | `LC_ALL=C yarn --silent test:unit` exit 0 in 26 s, 488 `ok` lines, last line `device-settings: all ok`, no file modified [VERIFIED: run] | The baseline for "unit suite still passes" exists. Cypress + build baseline still has to be captured in the CI image before the first edit. |

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Dead-code deletion, filter replacement, `data-cy` hooks | Browser/Client (Vue 2 SPA source) | Build/CI | Source edits in `vue/src`; verified by unit + Cypress + build |
| Cypress upgrade, support files, gates | Build/CI (`vue/` scripts + parent `.circleci` job `test-vue-console`) | Browser/Client | Test runner only; parent CI runs by script name so new gates ride existing `yarn test:unit` / `yarn test:ci` |
| Baseline tag + freeze guard | Git (console repo `thinx-cloud/console`) | Build/CI, developer workstation hook | Tag lives in the console repo; guard runs as script + husky pre-push |
| Spikes (bootstrap-vue-next, Rollbar, Pinia, Vite) | Scratch (outside repo) | Docker build-env image | Throwaway; only verdicts are committed |
| CSP / nginx | CDN-Edge (gluster file) | In-image `default.conf` | **Unchanged in Phase 1**; SPIKE-05 only identifies hosts |
| Rollbar scrubbing | Browser/Client (SDK config) | Rollbar API (third party) | Redaction happens in the browser before the POST |

## Standard Stack

### Core (what Phase 1 installs into the repo)

| Library | Version | Purpose | Why / Verification |
|---------|---------|---------|--------------------|
| cypress (devDependency) | **16.3.0** | TEST-01 runner upgrade (from 9.5.4; installed 9.7.0) | Published 2026-11-10 = 20 days old (cutoff for the 14-day rule today is 2026-11-16); `16.4.0` (2026-11-25) is too new; `engines.node` = `^22.0.0 \|\| ^24.0.0 \|\| >=26.0.0`; `postinstall` = `node dist/index.js --exec install` (downloads the binary, existing behaviour) [VERIFIED: npm registry]. STACK.md pinned `16.2.1`; `16.3.0` is now eligible and newer. |
| (no new lint packages) | ESLint 8.57.1 + eslint-plugin-vue 8.7.1 | Migration inventory + gate | Already installed [VERIFIED: node_modules/*/package.json] |
| eslint-plugin-cypress | leave `^2.12.1` (installed 2.15.2) | n/a in Phase 1 | See F3. If spec linting is wanted: `3.6.0` (peer `eslint >=7`, published 2024-10-11). |

### Spike-only (scratch directories, never added to the repo, install with `--ignore-scripts`)

| Package | Pin | Published | Used by |
|---------|-----|-----------|---------|
| vue / vite / @vitejs/plugin-vue | 3.5.45 / 8.3.7 / 6.0.10 | 2026-11-05 / 2026-11-09 / 2026-10-10 | SPIKE-01/02/04 |
| bootstrap-vue-next | **1.2.4** exact | 2026-11-10 (20 days) | SPIKE-01 |
| bootstrap | 5.3.8 | 2025-08-26 | SPIKE-01 |
| unplugin-vue-components | 32.1.0 | 2026-05-20 | SPIKE-01 |
| vue-router | 4.6.4 | 2025-12-11 | SPIKE-01 |
| pinia / @vue/devtools-api | 4.1.0 / 8.2.1 | 2026-10-14 / 2026-07-25 | SPIKE-03 |
| rollbar | 4.2.0 | 2026-10-27 | SPIKE-02 |
| cypress | 16.3.0 | 2026-11-10 | SPIKE-02 + TEST-01 |

Dates from STACK.md and `npm view <pkg> time` [VERIFIED: npm registry, 2026-11-30]. No spike package declares `preinstall`/`install`/`postinstall` except cypress (`npm view <pkg> scripts.postinstall`) [VERIFIED].

**Installation (repo, TEST-01 only):**
```bash
cd services/console/vue
yarn add -D cypress@16.3.0 --exact
yarn remove @amcharts/amcharts4 @amcharts/amcharts4-geodata animated-number-vue apexcharts vue-apexcharts v-calendar   # CLEAN-01
# both commands rewrite yarn.lock; Dockerfile and CI use `yarn install --frozen-lockfile`, so commit package.json + yarn.lock together
```

## Package Legitimacy Audit

| Package | Registry | Age (pinned version) | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|----------------------|-----------|-------------|---------|-------------|
| cypress 16.3.0 | npm | 20 days (pin); 8 yrs project | 6.9M/wk | github.com/cypress-io/cypress | SUS (reason `too-new`: seam scores the *latest* release, 16.4.0, published 2026-11-25) | Flagged `cypress` [WARNING: flagged as suspicious — verify before using.] Planner: add one `checkpoint:human-verify` before `yarn add` (combine with the SPIKE-05 sign-off task). The pinned 16.3.0 meets the 14-day rule; the `postinstall` only downloads the Cypress binary (already the case for 9.x). |
| bootstrap-vue-next 1.2.4 | npm | 20 days (pin) | 79k/wk | github.com/bootstrap-vue-next/bootstrap-vue-next | SUS (`too-new`, latest 1.3.0 published 2026-11-24) | Scratch-only. Never installed in the repo in Phase 1. |
| rollbar 4.2.0 | npm | 34 days (pin) | 571k/wk | github.com/rollbar/rollbar.js | SUS (`too-new`, latest 4.2.1 published 2026-11-13) | Scratch-only. |
| vite 8.3.7, vue 3.5.45, @vitejs/plugin-vue 6.0.10, vue-eslint-parser | npm | >= 14 days (pin) | 268M, 25M, 15M, 11M/wk | official repos | SUS (`too-new`: latest dist-tags newer than the pins) | Scratch-only. |
| pinia 4.1.0, @vue/devtools-api 8.2.1, unplugin-vue-components 32.1.0 | npm | months | 7.5M, 20M, 2.4M/wk | official repos | OK | Scratch-only. |

**Packages removed due to SLOP:** none. **Flagged SUS:** cypress (repo install), the rest scratch-only. All registry names above are the real names confirmed by official docs/STACK research and `npm view`; none were discovered via web search alone.

## Architecture Patterns

### Phase flow (data/control flow, not files)

```
                    operator
                       |  SPIKE-05 packet (delete list + host identity + CHANGELOG discrepancy)
                       v
  git: tag vue2-baseline @ b9b0b10 ------------------------------------> rollback anchor
       |
       v                         scratch dirs (outside repo, --ignore-scripts)
  SPIKE-01..04 ---- verdicts ---> 01-SPIKES.md (only committed artefact)
       |
       v
  CLEAN-01 (git rm + main.js + yarn remove + csp-browser.cjs/README) --\
  CLEAN-02 (filters -> methods + milestone-v116.cjs anchor + new test) --+--> yarn test:unit + yarn build:perf + yarn test:ci
  TEST-01a (cypress 16, cypress.config.js, cy.env/expose, TS support) --/          |
  TEST-01b (data-cy hooks in templates + specs rewritten)                           v
  gates (vue-warn hook, construct gate + selftest)                           Docker build (nvm Node 22.15) -> nginx image
       |                                                                            |
       v                                                                            v
  vue2-frozen tag + freeze guard (pre-push + test:unit) --------> push console thinx-staging -> bump parent pin -> parent thinx-staging (= production deploy)
```

### Recommended file layout additions (Vue 2 tree)
```
vue/
├── cypress.config.js          # replaces cypress.json
├── cypress/support/e2e.ts     # or keep index.ts + e2e.supportFile (see Q5)
├── cypress/support/vue-warn.js# fail-on-[Vue warn] hook
├── scripts/check-vue2-constructs.cjs     # construct gate (+ --selftest)
├── scripts/check-vue2-freeze.cjs         # freeze guard (tag-based)
├── scripts/fixtures/vue2-constructs-seed.vue   # seeded violation for the self-test
├── tests/unit/filter-removal.cjs         # equivalence + no-pipe-syntax test
├── tests/unit/dead-code-guard.cjs        # deleted paths absent, deps absent, main.js clean
└── FREEZE.md                  # policy + exemption protocol
.planning/phases/01-.../01-SPIKES.md      # verdict record
```

### Anti-patterns
- **Committing spike code.** Roadmap: only verdicts are recorded. Keep scratch in `$TMPDIR`; commit the report and small evidence logs (no tokens).
- **Editing Vue 2 templates for `data-cy` before CLEAN-02 lands.** Both touch `History.vue`, `Devices.vue`, `DeviceDetail.vue`; order them to avoid conflicts.
- **Running Cypress 16 on local Node 25.** It is unsupported (F2).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Filter-syntax detection | A regex over mustaches | `vue/no-deprecated-filter` via the installed ESLint 8 | Understands `\|\|` vs pipe; already gives 8 exact hits |
| Lifecycle/`$listeners`/`slot=` detection | Regexes | `vue/no-deprecated-destroyed-lifecycle`, `-dollar-listeners-api`, `-slot-attribute`, `-slot-scope-attribute`, `-v-bind-sync`, `-v-on-native-modifier`, `-events-api` | Exist in plugin 8.7.1 and 10.12.1 [VERIFIED: ran] |
| Dead-code reachability | Manual greps only | The `git grep` set in Q1 **plus** a static import-graph walk (script in Q1) | Greps miss SCSS `src=` and `@import` edges |
| Cypress-to-Vue-3 selector switching | Per-app `if` in specs | `data-cy` on both apps; one support-file helper for the framework-owned dialog buttons | Roadmap criterion 4 |
| Vite env/NODE_ENV truth | Reasoning from docs | The 3 pre-run `vite build` outputs in Q4/SPIKE-04 | Already measured |

**Key insight:** the cheap, exact tools (ESLint rules, `git grep`, an import walk, a few scratch builds) answer almost everything; judgement is only needed for the operator sign-off and the `useConfirm` design.

## Q1 - CLEAN-01: exact delete list

### Evidence the targets are unreferenced (re-run these at execution time as the pre-delete gate)

```bash
cd services/console/vue
git grep -nE "Map/Map|Calendar/Calendar|AreaChart|Sparklines|animated-number|layoutMixin|mixins/layout|v-calendar|VCalendar|apexchart|apexcharts|amcharts" -- . ':!yarn.lock' ':!dist'
git grep -nE "import\(|require\(|require\.context" -- src        # dynamic loads
git grep -nE "appConfig|decodeHtml" -- src tests cypress          # layoutMixin consumers
```
Results this session [VERIFIED: git grep]: the first command hits only `package.json` (6 dep lines), `src/main.js` (lines 6, 7, 12, 79, 82, 83), the dead files themselves, and `tests/security/{README.md,csp-browser.cjs}`. The second finds 4 sites, none touching the targets: `Header.vue:97` (`require(\`@/assets/${fallbackPath}\`)`), `DeviceDetail.vue:330` + `Devices.vue:310` (`require.context('@/assets/thinx/ioticons', ...)`), `Profile.vue:252` (`require('@/assets/thinx/default_avatar_sm.png')`). The third hits only `src/mixins/layout.js` itself, so the globally-mixed-in `appConfig` data and `decodeHtml` method have **zero consumers**. No CSS (`src/styles`, component `<style>`) references `sparkline`, `apexcharts`, `.vc-`, `amcharts`, `am4` (empty result) [VERIFIED].

### `git rm` list (9 files)

| Path | Why |
|------|-----|
| `src/pages/Visits/components/Map/Map.vue` | only `@amcharts/amcharts4*` + `animated-number-vue` user; imported nowhere |
| `src/pages/Visits/components/Map/Map.scss` | only consumer is `Map.vue:111` (`<style src="./Map.scss">`) |
| `src/pages/Visits/components/Map/mock.js` | only consumer is `Map.vue:24` (`import cities from './mock'`) |
| `src/pages/Visits/components/Calendar/Calendar.vue` | only `v-calendar` user; contains the 9th `slot=`/`slot-scope` hits |
| `src/pages/Visits/components/Calendar/Calendar.scss` | only consumer is `Calendar.vue:77` |
| `src/pages/Visits/components/AreaChart/AreaChart.vue` | imported nowhere (uses `vue-chartjs`, which stays for `CheckinsTimeline`) |
| `src/components/Sparklines/Sparklines.vue` | only `<apexchart>` user; imported nowhere |
| `src/components/Sparklines/Sparklines.scss` | only consumer is `Sparklines.vue:60` |
| `src/mixins/layout.js` | the "unused `layoutMixin`" |

(Nine files; `AreaChart` has no sibling scss.) Directories `Map/`, `Calendar/`, `AreaChart/`, `Sparklines/` become empty and disappear.

### `src/main.js` edits (verbatim lines to remove) [VERIFIED: file read]

```
line 6:   import VCalendar from 'v-calendar';
line 7:   import VueApexCharts from 'vue-apexcharts';
line 12:  import layoutMixin from './mixins/layout';
lines 79-81:
          Vue.use(VCalendar, {
            firstDayOfWeek: 2
          });
line 82:  Vue.component('apexchart', VueApexCharts);
line 83:  Vue.mixin(layoutMixin);
```
These **must be removed in the same change** as the files and the dependency removal: leaving `import VCalendar from 'v-calendar'` after `yarn remove` breaks the build; leaving `Vue.mixin(layoutMixin)` after deleting `layout.js` breaks it too.

### Dependencies that become removable [VERIFIED: package.json lines + yarn.lock]
`"@amcharts/amcharts4": "^4.10.13"`, `"@amcharts/amcharts4-geodata": "^4.1.19"`, `"animated-number-vue": "^1.0.0"`, `"apexcharts": "^3.24.0"`, `"v-calendar": "^1.1.1"`, `"vue-apexcharts": "^1.6.0"` (yarn.lock entries at lines 14, 19, 2473, 2545, 8148, 8302). **Keep:** `chart.js`, `vue-chartjs` (CheckinsTimeline), `awesome-bootstrap-checkbox` (`src/styles/theme.scss:17` imports it: `@import '../../node_modules/awesome-bootstrap-checkbox/awesome-bootstrap-checkbox';`), `vue-moment` (still `Vue.use(Moment)` at `main.js:77`; removal is not in scope), `@dansmaculotte/vue-crisp-chat` (Phase 2+ concern).

After `yarn remove`, check the security `resolutions`/`overrides` blocks: `d3-color` (`3.1.0`) has dependents `d3-interpolate`/`d3-transition` in `yarn.lock`, which most likely come from the removed packages; run `yarn why d3-color`. Remove a pin only if it no longer resolves anything, in the same commit, and say so in the message [ASSUMED: that d3-color vanishes entirely].

### Test/doc edits forced by the deletion
- `tests/security/csp-browser.cjs` lines 140-147: keep `vm.$toasted.show('CSP toast dependency probe', ...)` and its `waitFor`; delete the `v-calendar` render and `.vc-container` wait; change the PASS message to toasted-only. `tests/security/README.md:43` drops `v-calendar 1.1.1`. The `isKnownGlobalProbe` allow-list stays (extra allowance is harmless).
- Add `tests/unit/dead-code-guard.cjs` (chain into `test:unit`): asserts the 9 paths do not exist, none of the 6 deps is in `package.json`, `main.js` contains none of `VCalendar|VueApexCharts|layoutMixin|apexchart`, and `Visits.vue` + `CheckinsTimeline.vue` exist.

### Must NOT be deleted (explicit)
- `src/pages/Visits/Visits.vue`: imported as `import Dashboard from '@/pages/Visits/Visits';` at `src/Routes.js:12` [VERIFIED]; it imports `./components/CheckinsTimeline/CheckinsTimeline.vue` (`Visits.vue:114`) and `BuildLogDialog`.
- `src/pages/Visits/components/CheckinsTimeline/CheckinsTimeline.vue` (the live chart.js chart).
- `src/components/Widget/Widget.vue`: imported by `Login.vue:96` and `PasswordReset.vue:100` (it owns the `$listeners` hits, but it is live).
- `src/components/Notifications/NotificationsDemo/ListGroup.scss` (`Notifications.vue:123`).

### Extra orphans (NOT in CLEAN-01; operator must opt in)
`src/components/Form/Form.vue` + `Form.scss`, `src/components/Notifications/NotificationsDemo/{Messages,NewNotificationsList,NotificationsList,Progress}.vue`, `src/core/screenHelper.js`, `src/pages/Visits/Visits.scss` (no `<style>` tag in `Visits.vue`). No `git grep` hit outside themselves. Deleting them is lower-value; recommend listing them in the sign-off and deleting only if approved.

### Verification after deletion
`LC_ALL=C yarn test:unit` (26 s), `yarn build:perf` (budgets are upper bounds, a smaller bundle passes; `dist/js` is 7.1 MB today), `yarn test:ci`. After deploy: `curl -s https://console.thinx.cloud/js/chunk-vendors.*.js | grep -c amcharts` must be 0 (AGENTS.md: verify a deploy by grepping a symbol, not by digest). Fetch the real hashed filename from the served `index.html` first.

## Q2 - CLEAN-02: filter usages and replacements

8 usages, 4 pages, 3 filter names [VERIFIED: grep + ESLint `vue/no-deprecated-filter` = 8]. No `Vue.filter`, no `$options.filters` anywhere.

| Filter | Defined | Used at | Current body (verbatim) | Replacement |
|--------|---------|---------|-------------------------|-------------|
| `fromNow` | `Devices.vue:316`, `DeviceDetail.vue:338` | `Devices.vue:141,221`; `DeviceDetail.vue:39,268` | `if (!val) return '—'; return moment(val).fromNow();` | Move to `methods: { fromNow(val) { ...same body... } }`; template `{{ fromNow(device.lastupdate) }}` / `{{ fromNow(build.date) }}`. Keep `import moment from 'moment'` (Vue 2 app keeps moment; dayjs is Phase 5). |
| `formatDate` | `History.vue:186` | `History.vue:39,111` | `if (!val) return '—'; return new Date(val).toLocaleString();` | `methods: { formatDate(val) {...} }`; `{{ formatDate(item.date) }}` |
| `shortDate` | `Visits.vue:122` | `Visits.vue:65,81` | `if (!val) return '—'; return new Date(val).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });` | `methods: { shortDate(val) {...} }`; `{{ shortDate(item.date) }}` |

- **Name collisions:** none. `formatDate` also exists in `AdminUsers.vue:92` and `Rsakeys.vue:342`, but as separate components. `fromNow`/`shortDate` appear nowhere else [VERIFIED: git grep]. Delete the four `filters:` blocks.
- **Why methods and not computed:** the arguments vary per row.
- **Unit-test impact:** harnesses pass `filters: def.filters` (`undefined` after the change, harmless) and inject a `moment` stub (`moment: () => ({ fromNow: () => 'a moment ago' })` in `device-list-parity.cjs:94`), so existing text assertions (`device-list-parity.cjs:1014` expects `'a moment ago'`) keep covering `fromNow`. **Edit required:** `milestone-v116.cjs:435` anchor and the dead `filters:` option at `:143` (F5). Update the anchor strings to `{{ fromNow(build.date) }}`.
- **New equivalence test** `tests/unit/filter-removal.cjs`: (1) `git grep`-style scan: no `{{ ... | name }}` pipe syntax in `src/**/*.vue` (reuse the ESLint rule or a `[^|]\|[^|]` check inside mustaches); (2) for each of the 3 methods: `''`, `null`, `undefined` return `'—'`; a fixed ISO date returns exactly what the old filter body returns (compute with the old expression in the test); `fromNow` with the moment stub returns the stub value. This is the "a page that showed Last seen text still shows the same text" proof for `Visits`/`History`, which have no existing text assertion.

## Q3 - CLEAN-03: baseline tag and freeze

### Tag (do this first; it is read-only and protects everything else)
```bash
cd services/console
git diff --stat b9b0b10 HEAD -- vue src     # must print nothing (it did on 2026-11-30)
git tag -a vue2-baseline b9b0b10 -m "Vue 2.6 console, production state before the v2.0 Vue 3.5 migration (parent pin 440f685b, vue/package.json 2.2.0)"
git push origin vue2-baseline               # separate Bash call from any commit (AGENTS.md)
```
- Target `b9b0b10` = the commit the parent records at `services/console` and that `origin/thinx-staging` of the parent (`440f685b`) deployed [VERIFIED]. The console repo's local `thinx-staging` is 7 commits ahead (docs + `632fc51` build-env), all outside `vue/` and `src/`.
- Name: `vue2-baseline` (not `v2.x`: `vue/package.json` is already `2.2.0`, which would be confusing next to a "v2.0 milestone"). Signed tag (`-s`) is optional; commits are GPG-signed with pinentry-loopback (memory `gpg-signing-loopback`), so use `-a` unless the agent is unlocked.
- Optional but cheap: record the running image digest in `01-SPIKES.md` (operator, read-only `docker service inspect`), because a git tag does not preserve the image the rollback needs [ASSUMED: operator has this access, per AGENTS.md swarm notes].

### Security-only gate that a single maintainer can actually keep
There is no `.github/` and no `CODEOWNERS` in the console repo [VERIFIED: ls], and a solo reviewer cannot be forced by branch protection. So make the rule **mechanical and cheap**:

1. **Second tag at phase close:** `vue2-frozen` on the last Phase 1 commit (after CLEAN-01/02, TEST-01, gates). The roadmap says the gate takes effect when the phase closes.
2. **`scripts/check-vue2-freeze.cjs`** (zero dependencies): `git log --format=%H%x00%B vue2-frozen..HEAD -- vue ':!vue/next'`; every commit touching that scope must carry a trailer `Vue2-Freeze: security|rollback|parity-fix <reason>`; else exit 1. If `vue2-frozen` is not resolvable (shallow clone), print a warning and exit 0 unless `--strict`.
3. **Wire it where it will actually run:** `.husky/pre-push` (strict; hooks live in `services/console/.husky`, installed by `vue/package.json` `"prepare": "cd .. && npx husky install"` [VERIFIED]) and as the last item of the `test:unit` chain (non-strict), because the parent CI job runs exactly `yarn test:unit`, `yarn build:perf`, `yarn test:ci` [VERIFIED: parent `.circleci/config.yml` job `test-vue-console`], so no parent-repo change is needed.
4. **`vue/FREEZE.md`:** policy, the three allowed trailers, "land the same fix in `vue/next` the same day", and the review checklist (diff touches only the CVE/regression; no new feature; Cypress green).
5. **Each later phase's verifier** runs `git diff --stat vue2-frozen..HEAD -- vue ':!vue/next'` and expects only trailered commits.

## Q4 - Spikes

Spike code is throwaway: run in `mktemp -d` (or the Docker image), `npm/yarn --ignore-scripts`, commit only `01-SPIKES.md` (+ small logs). Use obviously fake secrets. A 32+ hex dummy Rollbar token (needed to pass the guard) may trip the repo's gitleaks hook if it appears in a committed file: keep it in the scratch dir only, or quote it as `<32-hex-dummy>`.

### SPIKE-01 - bootstrap-vue-next 1.2.4

**Already established by reading the 1.2.4 tarball** [VERIFIED: `npm pack bootstrap-vue-next@1.2.4`, files under `dist/`]:

| Question | Finding |
|----------|---------|
| Kebab `<b-*>` tags | **Resolved by source**: `unplugin-vue-components@32.1.0` does `const name = pascalCase(rawName);` for components and ``const name = `v${pascalCase(rawName)}`;`` for directives, then calls `resolver.resolve(type === "directive" ? name.slice(1) : name)` (`dist/src-S1kwY0Q8.mjs:263,286,509`). `BootstrapVueNextResolver` looks the PascalCase name up in `componentsWithExternalPath`. Mapping all **40 distinct `<b-*>` tags** used in `vue/src` (inventory below): **38 resolve**; the only 2 that do not exist are `b-input-group-append` (5 uses) and `b-input-group-prepend` (1 use), which Bootstrap 5 removed. `v-b-tooltip` (7 uses) resolves via `vBTooltip`. **Decision: no PascalCase codemod needed for tag names**; run the real build to confirm. |
| Components present | 110 components; directives `vBColorMode, vBModal, vBPopover, vBScrollspy, vBToggle, vBTooltip`; composables `useModal, usePopover, useToast, useToggle, useRegistry, useOrchestratorRegistry, useBreadcrumb, useColorMode, useScrollLock, useScrollspy, useProvideDefaults`. `BFormTags`, `BFormFile`, `BCollapse`, `BNavItemDropdown`, `BDropdownItem`, `BDropdownItemButton`, `BDropdownDivider`, `BNavForm`, `BInput` all exist. |
| `useModal` outside `setup()` | `useModal` starts with `const orchestratorRegistry = inject(orchestratorRegistryKey, null); if (!orchestratorRegistry) throw Error("useModal() must be called within setup(), and BApp, useRegistry or plugin must be installed/provided.");` and `create()` additionally throws `"BApp component must be mounted to use the modal controller"` unless `_isOrchestratorInstalled` is true. Vue 3.5.45 `inject()` is `const instance = getCurrentInstance(); if (instance \|\| currentApp) { let provides = currentApp ? currentApp._context.provides : ...` [VERIFIED: `@vue/runtime-core@3.5.45/dist/runtime-core.cjs.js:862-866`], so it works inside `app.runWithContext(() => useModal())` **provided the registry is provided at app level**. `createBootstrap()` does `app.use(orchestratorPlugin)` whose `install` does `app.provide(orchestratorRegistryKey, orchestratorRegistry)`; `registryPlugin` provides `showHideRegistryKey` and the modal-manager registry the same way [VERIFIED]. `<BApp>` calls `useOrchestratorRegistry()` which **reuses an injected registry or, if none, `provide()`s a component-level one**. `<BOrchestrator>` (rendered by BApp) sets `_isOrchestratorInstalled` to true on mount. |
| Consequence | Use **`app.use(createBootstrap())` AND render `<BApp>`**. Then the registry is app-wide: composables work in any component including the one rendering `<BApp>`, in router guards via `app.runWithContext`, and in a module-level singleton created once at boot. With `<BApp>` alone (no plugin) the registry is component-level and the guard path cannot work. `create()` still needs BApp mounted (call it from handlers, not from the root `setup()`). |
| id-based show/hide | `hide: (trigger?: string, id?: ControllerKey) => void;` and `show: (id?: ControllerKey) => void;` [VERIFIED: `dist/composables/useModal/index.d.mts`]. **Trap:** `$bvModal.hide('x')` is NOT `useModal().hide('x')`: the first parameter is the *trigger*; the id is second. `hide('x')` would hide the last stacked modal. Port `$bvModal.hide(id)` (17 sites) as `hide(undefined, id)`; `$bvModal.show(id)` (14 sites) as `show(id)`. Counts: `$bvModal.show` 14, `.hide` 17, `.msgBoxConfirm` 10, 41 refs total [VERIFIED: git grep]. |
| Confirm result | `create({...}).show()` returns `Promise<BvTriggerableEvent & AsyncDisposable>`; `BvTriggerableEvent` has `ok: boolean \| null \| undefined`; BApp's `setEventOk` sets `event.ok = event.trigger === "ok" ? true : event.trigger === "cancel" ? false : null`. So Esc/backdrop/close give `null`: treat only `ok === true` as confirmed. Created modals persist until `controller.destroy()` (`onScopeDispose(..., true)` is silent outside a scope, so there is no auto-cleanup under `runWithContext`): dispose in `finally`. |
| Modal props | `BModal` has `lazy`, `unmountLazy`, `focus: "ok" \| "cancel" \| "close" \| boolean \| string \| ...`, `noTrap`, `noHeaderClose`, `noFooter`, `noBackdrop`, `noCloseOnBackdrop`, `noCloseOnEsc`, `okOnly`, `okVariant`, `cancelVariant`, `teleportDisabled`, `teleportTo`; **no `static` prop**. Emits `ok, cancel, close, esc, backdrop, hide, hidden, show, shown, hide-prevented, ...`, all with a `BvTriggerableEvent` that supports `preventDefault()` (the 16 `@ok` + `bvModalEvt.preventDefault()` sites) [VERIFIED: `BModal.vue.d.mts`]. |
| Alerts / tabs / checkbox | `BAlert` emits the show/hide family (`close`, `show`, `hide`, `hidden`, `shown`, ...) and **no `dismissed`** (`grep -c dismissed BAlert.vue.d.mts` = 0) so the 18 `@dismissed` sites need the wrapper. `BTabs`: `"update:modelValue": (value: string \| undefined) => any;` and `"update:index": (value: number) => any;` (id vs index). `BTab` has `titleLinkAttrs?: Readonly<AttrsValue>;` (for `data-cy` on the tab link). |

**Spike build (scratch Vite app, ~half a day):**
1. `vue@3.5.45 vite@8.3.7 @vitejs/plugin-vue@6.0.10 unplugin-vue-components@32.1.0 bootstrap-vue-next@1.2.4 bootstrap@5.3.8 vue-router@4.6.4`, `Components({ resolvers: [BootstrapVueNextResolver()] })`, `main.js`: `app.use(createBootstrap()); app.use(router)`; root renders `<BApp><RouterView/></BApp>`.
2. A template using **kebab tags exactly as the app does** (`b-button`, `b-modal`, `b-form-checkbox`, `b-tabs`, `b-tab`, `b-alert`, `b-form-tags`, `b-form-file`, `b-collapse`, `b-nav-item-dropdown`, `v-b-tooltip`), plus the two removed tags to see the failure mode.
3. `src/confirm.js`: `export let confirm; export function install(app){ const modal = app.runWithContext(() => useModal()); confirm = async (msg, o) => { const c = modal.create({ body: msg, title: o.title, okTitle: o.okTitle, cancelTitle: o.cancelTitle, focus: 'cancel', okVariant: o.okVariant, lazy: true, unmountLazy: true }); try { return (await c.show()).ok === true } catch { return false } finally { c.destroy() } } }`.
4. Router: `router.beforeEach` / a component's `beforeRouteLeave` calling `confirm(...)` (this is the `confirmLeave.js` shape; `confirmLeave(vm)` is called from `DeviceDetail.vue:509` and `TransformerEditor.vue:70`).
5. Cypress (16.3.0) assertions, with `data-cy`: (a) leave-guard prompt appears from the guard; (b) focus lands on "Keep editing"; Enter keeps the user on the page; (c) Esc, backdrop click, close X each resolve `false`; OK resolves `true`; (d) `hide(undefined, id)` hides the right modal and `hide(id)` demonstrably does not; (e) two open/close cycles produce no duplicate ids (`lazy unmount-lazy`); (f) `useToast().create({ body, variant, modelValue: 2000 })` renders and auto-hides; (g) `[Vue warn]` count is zero (use the Q6 hook); (h) kebab-tag components all render; the 2 removed tags warn.
6. Also run **BApp-only (no plugin)** once and record that the guard path fails: this proves why the plugin is mandatory.

**Go / no-go evidence:** GO if a-h pass with no `[Vue warn]` and `confirm()` works from a guard via `runWithContext`; NO-GO items are recorded as wrapper work, not scope: the library covers every component, so the realistic NO-GO is "kebab resolution fails" (then PascalCase codemod, ~400 usages) or "`runWithContext` path throws" (then root-`setup()` provide + `inject` in guards). Record the exact versions, the table of 38/40, and the `hide(trigger, id)` order. If any pin must change (for example `1.2.4` misbehaves), feed it back before Phase 2 is planned.

**`b-*` inventory (counts from `<b-` tags in `vue/src`):** b-button 80, b-form-group 44, b-alert 37, b-form-input 36, b-list-group-item 29, b-card 19, b-modal 15, b-form-checkbox 14, b-input-group 13, b-breadcrumb-item 13, b-breadcrumb 11, b-form 10, b-col 8, b-tab 7, b-input-group-text 7, b-badge 7, b-tooltip 6, b-spinner 5, b-row 5, b-progress 5, b-list-group 5, b-input-group-append 5, b-form-select 5, b-form-textarea 3, b-form-checkbox-group 3, b-container 3, b-tabs 2, b-nav-item-dropdown 2, b-nav-item 2, b-collapse 2, b-navbar-nav 1, b-navbar 1, b-nav-form 1, b-input-group-prepend 1, b-input 1, b-form-tags 1, b-form-file 1, b-dropdown-item-button 1, b-dropdown-item 1, b-dropdown-divider 1 [VERIFIED: git grep]. (These counts include Calendar/Map dead files only where they use `b-*`; recount after CLEAN-01.)

### SPIKE-02 - Rollbar 2.x to 4.x redaction

**Established by reading both tarballs** [VERIFIED: `npm pack rollbar@4.2.0` and `@2.26.4`]:
- Scrub algorithm is unchanged: `src/scrub.js` builds `'^\\[?(%5[bB])?' + field + '\\[?(%5[bB])?\\]?(%5[dD])?$'` with flag `i` (anchored, case-insensitive, **exact key**: `token` does not scrub `access_token_x`), `scrubFields` are concatenated (`utility.js:843-844` in 4.2.0, `:763-764` in 2.26.4), redaction string is `'********'`.
- `scrubTelemetryInputs` is still read in `browser/telemetry.js:106` (`Boolean(options.scrubTelemetryInputs ?? options.replay?.maskAllInputs)`); masked values are `'******'`.
- `rollbar@4.2.0` `package.json` `exports["."].browser.import` = `./src/browser/rollbar.js`, `node.import` = `./src/server/rollbar.js`, `type: "module"`. Vite resolves the `browser` condition on the client, so the bundle should not include the server entry; **verify** by grepping the built bundle for `src/server`/`require("fs")`.
- Installed Vue 2 stack today is `rollbar` **2.26.5** under `vue-rollbar@1.0.0` (the research said 2.26.4) [VERIFIED: node_modules].

**Spike (Cypress, not Playwright):** `tests/security/csp-browser.cjs` needs `playwright`, which is **not** in `package.json`, so it is not a CI harness. Build a scratch page that instantiates Rollbar with the **verbatim** `main.js` options (token `<32-hex-dummy>`, `captureUncaught`, `captureUnhandledRejections`, 8 `scrubFields`, `scrubTelemetryInputs: true`, `payload.environment`, `payload.client.javascript.code_version`, `source_map_enabled: false`), then in Cypress:
```js
cy.intercept('POST', 'https://api.rollbar.com/api/1/item/', { statusCode: 200, body: { err: 0, result: { uuid: 'x' } } }).as('item');
// page code raises: rollbar.error(new Error('probe'), { token: 'SENTINEL-T', jwt: 'SENTINEL-J', api_key: 'SENTINEL-K', nested: { token: 'SENTINEL-N' }, access_token_x: 'KEEP-ME' });
//   plus: type SENTINEL-I into <input name="q">, and fetch('/x?token=SENTINEL-Q')
cy.wait('@item').its('request.body').then((b) => {
  const s = JSON.stringify(b);
  ['SENTINEL-T','SENTINEL-J','SENTINEL-K','SENTINEL-N','SENTINEL-I','SENTINEL-Q'].forEach((v) => expect(s).to.not.include(v));
  expect(s).to.include('********');           // custom-data redaction
  expect(s).to.include('KEEP-ME');            // near-miss key is NOT scrubbed (proves anchored match, no false confidence)
  expect(b.data.environment).to.eq('development');          // today's label; do not "fix" it
  expect(b.data.client.javascript.code_version).to.match(/^[0-9a-f]{7}$|^dev$/);
});
```
**Negative control (mandatory):** run the same test with `scrubFields: []` and `scrubTelemetryInputs: false` and assert the sentinels **do** appear; otherwise the test cannot fail. **Parity control:** run once against `rollbar@2.26.5` (vue-rollbar) to show 2.x and 4.x give equal results. **Go:** all assertions pass on 4.2.0 and the negative control leaks. **No-go:** any sentinel survives; then pin the SDK differently or add an explicit `transform`/`checkIgnore`. Bundle check: no server entry in the output. The permanent version of this test is built in Phase 7 (reuse the sentinels).

### SPIKE-03 - pinia@4.1.0 + `@vue/devtools-api` under yarn classic (PRE-RUN)

Run in `thinxcloud/console-build-env:vue` (yarn 1.22.22) and under `nvm install 22.15` (resolved `v22.15.1`, the Dockerfile's build Node) [VERIFIED: docker runs]:
```
A: yarn add pinia@4.1.0 vue@3.5.45        -> warning " > pinia@4.1.0" has unmet peer dependency "@vue/devtools-api@^8.2.1".
   ls node_modules/@vue                    -> compiler-core compiler-dom compiler-sfc compiler-ssr reactivity runtime-core runtime-dom server-renderer shared   (no devtools-api)
   node -e import("pinia")                 -> FAIL ERR_MODULE_NOT_FOUND
B: + yarn add @vue/devtools-api@8.2.1      -> ESM import ok (18 exports); require("pinia") ok (Node 24)
C: Node 22.15.1, package.json pins pinia 4.1.0 + vue 3.5.45 + @vue/devtools-api 8.2.1:
   yarn install, rm -rf node_modules, yarn install --frozen-lockfile  -> exit 0; ESM import ok (typeof createPinia = function); require ok
pinia@3.0.4 peerDependencies = {"vue":"^3.5.11","typescript":">=4.5.0"}
```
**Verdict: GO on `pinia@4.1.0` with `@vue/devtools-api@8.2.1` as an explicit dependency** (without it the build/test breaks at import time, not just a warning). Fallback `pinia@3.0.4` is not needed. Re-run formally once inside the real Vue 3 Dockerfile stage in Phase 2 (this pre-run used a minimal project, not `vue/next/`). Note: `type: module` + `require(esm)` working on Node 22.15.1/24 is relevant only if a `.cjs` spec imports a store.

### SPIKE-04 - Vite env / NODE_ENV / Node / plugin-legacy (PRE-RUN)

Scratch Vite **8.3.7** project in the same image (Node `v22.15.1`), `envPrefix: ["VUE_APP_"]`, `process.env.VUE_APP_*` derived at the top of `vite.config.js` exactly like `vue.config.js`, `import.meta.env` printed from `src/main.js` [VERIFIED: docker run output]:

| Run | Result |
|-----|--------|
| `NODE_ENV=development` (the Dockerfile pin), Docker-style `ENV VUE_APP_BUILD_HASH=abcdef0123 ENVIRONMENT=production ROLLBAR_ACCESS_TOKEN=secret1` | `PROD=false DEV=true MODE=production HASH=abcdef0 ENVL=production YEAR=2026 LEAK=undefined` |
| `NODE_ENV=production vite build` (command only) | `PROD=true DEV=false MODE=production HASH=abcdef0 ENVL=production YEAR=2026 LEAK=undefined` |
| `@vitejs/plugin-legacy@8.2.4` build, inline `<script>` bodies in `dist/index.html` | **4 inline scripts**: `import'data:text/javascript,if(!import.meta.resolve)throw Error(...)`, `!function(){if(window.__vite_is_modern_browser)return;console.warn("vite: loading legacy chunks...`, a `noModule` detection snippet, and `System.import(document.getElementById('vite-legacy-entry').getAttribute('data-src'))` |

Answers:
1. **`loadEnv` + Docker `ENV VUE_APP_*`:** yes. The shell/Docker value `abcdef0123` reached the bundle (sliced to `abcdef0` by the config), and **assigning `process.env.VUE_APP_*` inside `vite.config.js` works** under Vite 8.3.7 (the `define` fallback in STACK.md is unnecessary). Unprefixed variables (`ROLLBAR_ACCESS_TOKEN`) are **not** exposed (`LEAK=undefined`), so `envPrefix` must stay `VUE_APP_`, never `''`.
2. **`NODE_ENV=development` under `vite build`:** ships `import.meta.env.PROD === false` / `DEV === true` (Vue dev build). Therefore `NODE_ENV=production` on the build command only (the Dockerfile keeps its `ENV NODE_ENV=development`, which `yarn install` needs to install devDependencies). `MODE` stays `production` regardless, so `import.meta.env.MODE` cannot be used as the environment label.
3. **Base-image Node:** the published `thinxcloud/console-build-env:vue` image is **Node v24.22.3**, yarn **1.22.22**, `NODE_OPTIONS=--openssl-legacy-provider` baked in (from `vue-dev/Dockerfile`: `ENV NODE_OPTIONS=--openssl-legacy-provider`). The shipping `vue/Dockerfile` then installs its own `ENV NODE_VERSION="22.15"` via nvm (resolves `22.15.1`). Both satisfy Vite 8 (`^20.19 \|\| >=22.12`), Cypress 16, ESLint 10 (>= 22.13). Local dev Node is v25.1.0: Cypress 16 drops Node 25 (`^22 \|\| ^24 \|\| >=26`), so document "use Node 22/24 for Cypress".
4. **`plugin-legacy` inline-script claim: confirmed.** Four inline scripts, which the production `script-src` (no `'unsafe-inline'`) blocks, and `tests/security/csp.cjs` asserts "executable script must have an external src". **ESM-only without `plugin-legacy` is the only CSP-compatible choice**, as recommended.
5. Still to carry into Phase 2 (not part of SPIKE-04): `src/mixins/hostnames.js:22-24` has `if (key === 'API' && process.env.NODE_ENV === 'development') { continue; }`, which is **live in production today** because the Dockerfile forces `development`; when `NODE_ENV` becomes `production` this branch flips. Rewrite the condition deliberately so production behaviour is identical (skip `fixUrlProtocol` for `API`).

### SPIKE-05 - operator sign-off and CSP host identity

**Host identity (verified live 2026-11-30):**
- `d37gvrvc0wt4s1.cloudfront.net` resolves to Amazon CloudFront IPs (`13.227.215.x`), presents `subject: CN=*.cloudfront.net, issuer: C=US; O=Amazon; CN=Amazon RSA 2048 M04`, serves `/js/v1.9.1/rollbar.min.js` (HTTP 200, a Rollbar webpack snippet) and its root page is titled "Rollbar" (`<title>Rollbar`). It is **Rollbar's retired snippet CDN** (the repo's `CHANGELOG.md:23` says the same: "the v1.9.1 one that loaded the retired `d37gvrvc0wt4s1.cloudfront.net` CDN (301 to cdnjs)").
- `cdnjs.cloudflare.com` is Cloudflare's public cdnjs; `/ajax/libs/rollbar.js/3.1.0/rollbar.min.js` returns 200 [VERIFIED: curl -I].
- **Neither is used by the Vue console**: `git grep -n "cloudfront\|cdnjs\|cdn.rollbar" -- src public Dockerfile tests scripts` finds nothing in `vue/` apart from `vue/default.conf`'s CSP. Rollbar is bundled via `vue-rollbar`. They are carried for the legacy console and by the shared gluster file.
- **Decision for this milestone:** keep both hosts (CSP unchanged, hard constraint); schedule any subtraction after the rollback window in the 4-file lockstep.
- **Discrepancy to show the operator:** CHANGELOG says they were swapped out of the legacy CSP; `src/default.conf:23`, `vue/default.conf:28` and the **live** header still list both (F8).

**Sign-off packet (what the checkpoint presents):** the 9-path delete list, the 6 dependency removals, the main.js edits, the optional extra orphans (F9), the two hosts + discrepancy, and the statement that `Visits.vue` and `CheckinsTimeline` stay. Record in `01-SPIKES.md`: approver, date, which options were approved. This is a `checkpoint:decision`/`human-verify` task; nothing in CLEAN-01 may start without it.

## Q5 - TEST-01: Cypress 16 on Vue 2, `data-cy` only

### `cypress.json` to `cypress.config.js` (current file, verbatim keys)
`baseUrl: "http://localhost:3000"`, `defaultCommandTimeout: 10000`, `execTimeout: 60000`, `taskTimeout: 60000`, `pageLoadTimeout: 60000`, `requestTimeout: 10000`, `responseTimeout: 30000`, `slowTestThreshold: 10000`, `chromeWebSecurity: false`, `blockHosts: ["fonts.googleapis.com", "fonts.gstatic.com", "*.gvt1.com"]`, `component: { componentFolder: "src", testFiles: "./cypress/**/*.spec.{js,ts,jsx,tsx}" }` [VERIFIED: file read].

```js
// cypress.config.js
const { defineConfig } = require('cypress');
module.exports = defineConfig({
  defaultCommandTimeout: 10000,
  taskTimeout: 60000,
  pageLoadTimeout: 60000,
  requestTimeout: 10000,
  responseTimeout: 30000,
  slowTestThreshold: 10000,
  chromeWebSecurity: false,
  blockHosts: ['fonts.googleapis.com', 'fonts.gstatic.com', '*.gvt1.com'],
  e2e: {
    baseUrl: 'http://localhost:3000',
    specPattern: 'cypress/integration/**/*.spec.js',   // keep the folder; default is cypress/e2e/**/*.cy.*
    supportFile: 'cypress/support/index.ts',          // or rename to e2e.ts
    testIsolation: true,
    setupNodeEvents(on, config) { return config; },    // replaces plugins/index.ts (its `task: {}` was empty)
  },
  // public flags for sync skip gates (see env rewrite below); secrets stay in cy.env()
  expose: { /* LIVE_LOGIN, HAS_LOGIN_CREDS, HAS_ADMIN_CREDS */ },
});
```
Steps: delete `cypress.json`; delete `cypress/plugins/`; **drop `execTimeout`** (removed in 16) and the `component` block (no component tests exist); `blockHosts` may only be set in config, not at test time (it now throws) [CITED: migration guide]; `video` is already off in `cy:test:ci` (`--config video=false`). `cypress/tsconfig.json` keeps `"types": ["cypress"]`. The custom reporter (`--reporter cypress/reporters/junit.js`) is covered by `tests/unit/cypress-junit-reporter.cjs`; confirm with one real `yarn test:ci` run.

### `testIsolation` implications
Default `true` since Cypress 12: each test starts at `about:blank` with cookies/localStorage/sessionStorage cleared. Risk here is **low** [VERIFIED: grep]: there is no `before()`/`after()` hook in any spec (only `beforeEach`), no `cy.session`, and every spec re-visits via `cy.visitApp(...)` in `beforeEach` with per-test `cy.stubThinxApi()`. The dead helpers `saveLocalStorage`/`restoreLocalStorage` (`commands.ts`) are unused by specs. The live-API login path (`startLoggedOut()` + `cy.login()`) is opt-in and skipped in CI. Set `testIsolation: true` explicitly so it is greppable.

### `Cypress.env()` removal (F2) - rewrite plan
Sites: `credentials.js:23` (`Cypress.env(envName)` for `THINX_TEST_USER|LOGIN_USERNAME|THINX_TEST_PASSWORD|LOGIN_PASSWORD`), `credentials.js:48` (`Cypress.env('LIVE_LOGIN')`), `commands.ts:97-98` (`ADMIN_USER`/`ADMIN_PASS`), `admin.spec.js:10-11`. `Cypress.config('baseUrl')` (`oauth-return.spec.js:36`) is unaffected. Rules from the guide [CITED]: secrets go to async `cy.env([...])`; public values go to `Cypress.expose()` (config key `expose`, or `--expose a=b`). `cy.env()` cannot feed `this.skip()` synchronously. Recommended: compute **booleans** in `setupNodeEvents` from `process.env.CYPRESS_*` and publish them as public flags (`LIVE_LOGIN`, `HAS_LOGIN_CREDS`, `HAS_ADMIN_CREDS`) for the `beforeEach` skip gates, and have `cy.login()` / `cy.loginAsAdmin()` read the real secrets with `cy.env([...])` inside the command chain. Never put a password in `expose`. Whether `setupNodeEvents` may populate `config.expose` is untested [ASSUMED]; the fallback is `cypress run --expose LIVE_LOGIN=1` from the CI/dev script.

### Other Cypress 15/16 items checked against the repo [VERIFIED: git grep]
`cy.exec`, `.end()`, `getCookie*`, `getAll*Storage`, `SelectorPlayground`, `httpVersion`, 3-argument `cy.stub(obj,name,fn)`: **none used**. 42 `cy.intercept` sites (Chrome/Edge use the new native network path; the CI image has no Chrome so Electron is used; Electron is "deprecated" but works, so Phase 1 stays on Electron and avoids the new path). `keystrokeDelay` 10 to 0 affects the 33 `.type(` call sites only through timing; watch debounced inputs (build-log search) on the first run. Assertions inside `.then()` no longer retry: no `.then(... expect(` pattern exists (0 hits).

### Version picks
- **cypress `16.3.0`** (see Standard Stack). Needs Node 22/24: CI test job uses the `thinxcloud/console-build-env:vue` image (Node 24.22.3); the Docker build stage uses 22.15.1. Local: Node 22/24 only.
- **eslint-plugin-cypress**: do not bump in Phase 1 (F3). If the planner wants spec linting on the Vue 2 tree: `3.6.0`. The newest-14-day answer for the Vue 3 tree is `7.0.5` (2026-11-13; `7.0.6` 2026-11-19, `7.1.0` 2026-11-19 and `7.2.0` 2026-11-22 are too new today), to be used from Phase 2 with ESLint 10.
- TypeScript support files: `cypress/support/{index,commands}.ts` with `typescript ~4.5.5` and a `target: es5` tsconfig; Cypress 16's preprocessor compatibility with TS 4.5 is untested [ASSUMED]. If the first run fails to compile, convert the two support `.ts` files to `.js` (they carry no type annotations).

### Selector hardening: exact BS4/framework selectors in the specs (to remove)

Target pattern: the repo already has **165 distinct `data-cy` values** (173 attribute occurrences in `vue/src`, 352 `data-cy` references in specs) [VERIFIED: git grep], e.g. `platform-pill-All`, `card-transformers`, `date-from`, `device-row`. Add hooks in the **Vue 2 templates** (test-prep edit allowed by the hard constraints), keep kebab-case domain names. (`b-pane` from the roadmap criterion is literally the substring of `.tab-pane`: 8 occurrences, all `.tab-pane.active`.)

| Selector in specs | Count | Where (spec:line) | Replacement (new `data-cy` unless noted) |
|-------------------|-------|-------------------|------------------------------------------|
| `.custom-control-label` | 9 | `devices.spec.js:152,153`; `device-detail.spec.js:56,70,159`; `profile.spec.js:83`; `history.spec.js:78,261,264` | Select the **input**: `input[data-cy=...]` + `.check({force:true})`/`.uncheck()`. Single checkboxes: put `data-cy` on `<b-form-checkbox>` (it already reaches the `<input>`, see `input[data-cy=auto-update-switch]`). Option groups (`flag-filter`, `transformer-checkboxes`, push-config): scope by the existing group `data-cy` and match `input[value=...]`; confirm Vue 2 renders `value` on the input [ASSUMED]. |
| `.nav-tabs .nav-link` / `.nav-tabs` + `.nav-link` | 16 link selectors (18 `nav-tabs` refs) | `history.spec.js:17,18,35,37,42,67,189,212,222`; `profile.spec.js:27,57,82,97,129,140`; `build-log-search.spec.js:22` | `data-cy=tab-audit-log`, `tab-build-log`; `tab-profile`, `tab-notifications`, `tab-avatar`, `tab-account`, `tab-admin` via `:title-link-attributes="{ 'data-cy': '...' }"` (BootstrapVue 2 prop exists: `node_modules/bootstrap-vue/src/components/tabs/tab.js:36` `titleLinkAttributes: makeProp(PROP_TYPE_OBJECT)`; bootstrap-vue-next equivalent is `title-link-attrs`, a Phase 3/5 codemod item). "Admin tab hidden" assertions become `[data-cy=tab-admin]` `should('not.exist')`. |
| `.tab-pane.active [data-cy=date-from]` etc. | 8 | `history.spec.js:61,62,69,251,256,279,289,291` | Add a wrapper `data-cy=pane-audit` / `pane-build` inside each `<b-tab>`; specs address the pane they just clicked. Do not use `.active`. |
| `.modal-footer .btn-danger` / `.btn-warning` / `.btn-info` / `.btn-secondary`, `.modal-footer` + `contains('button', ...)`, `.modal-body`, `.modal` | 9 + 3 + 1 | `devices.spec.js:104,123,135,154`; `profile.spec.js:103,108`; `rsakeys.spec.js:48,49,60,61,62`; `build-log-search.spec.js:78,81` | **Declarative `<b-modal>`** (`#transfer-modal`, `#push-config-modal`, `BuildLogDialog`): use the `modal-footer` slot with explicit `<b-button data-cy="transfer-ok">` etc. (BV2 slot props `{ ok, cancel }`). **`$bvModal.msgBoxConfirm`** sites (10): BootstrapVue 2 forwards any modal prop including `id` ("Prop ID is allowed, but really only should be used for testing", `bv-modal.js:32-34`) and turns `okTitle`/`cancelTitle` into slot content (`propsToSlots`), so a small shared `utils/confirmDialog.js` can pass `id: 'confirm-dialog'` and VNode titles `h('span', { attrs: { 'data-cy': 'confirm-ok' } }, 'Revoke')`. Add Cypress helpers `cy.confirmOk()` / `cy.confirmCancel()` in `support/` that target `[data-cy=confirm-ok]`/`[data-cy=confirm-cancel]` only. Verify click-through on the span [ASSUMED]. Phase 3's `useConfirm()` then emits the same hooks. |
| `.alert-success` / `.alert-danger` | 12 | `devices.spec.js:110,127,143,161,170`; `device-detail.spec.js:77,141,162`; `profile.spec.js:53,93`; `repositories.spec.js:46`; `login.spec.js:38` | `data-cy=alert-success` / `alert-danger` on the `b-alert` (attrs fall through), or the existing per-card hooks (`[data-cy=card-transformers] [data-cy=alert-success]`). |
| `.table.table-striped`, `table.table`, `.table tbody tr`, `.table-danger` | 15 | `admin.spec.js:22,23,40`; `devices.spec.js:89,93`; `deep-link.spec.js:68`; `repositories.spec.js:18,26-32,45`; `history.spec.js:76,80` | `data-cy=users-table`, `devices-table`, `repos-table`; `data-cy=audit-row` + a `data-flag` attribute for the danger-row count (rather than a Bootstrap contextual class). |
| `.dropdown-toggle` | 1 | `profile.spec.js:115` (`[data-cy=settings-dropdown] .dropdown-toggle`) | `data-cy=settings-dropdown-toggle` via `toggle-attrs` (`b-nav-item-dropdown` prop) [ASSUMED]. |
| `.card` | 2 | `dashboard.spec.js:55,74` | `data-cy=card-checkins`. |
| `.page-title`, `.page-top-line h1` | 17 (+1) | many | Theme/own class, not Bootstrap, so it survives; still add `data-cy=page-title` in the shared page header to remove the last non-hook dependency. |
| Variant-class assertions `have.class 'btn-light'/'btn-primary'/'btn-warning'/'not.have.class btn-link'` | 7 | `devices.spec.js:24`; `dashboard.spec.js:70,72,73`; `device-detail.spec.js:58` | Prefer `aria-pressed`/state attributes where they exist (`platform-pill-*` already has `aria-pressed`); otherwise keep, since `btn-*` names are identical in Bootstrap 5. Note for the Phase 3 wrapper owner. |
| `.platform-bullet`, `.build-log-match--current`, `.widget-auth` | few | `repositories.spec.js:26-28`; `build-log-search.spec.js:31,38,40`; `login.spec.js:38` | App-owned classes; leave. |

Because the same templates are edited by CLEAN-02, do hardening **after** CLEAN-02 on `History.vue`, `Devices.vue`, `DeviceDetail.vue`.

## Q6 - Warning gate and construct gate (TEST-03 groundwork)

### Fail-on-`[Vue warn]` Cypress hook
- Vue 2 dev build reports through `console.error("[Vue warn]: ...")`; Vue 3 through `console.warn`. Wrap **both**. Cypress runs the app with `yarn serve` (development mode) so warnings exist; the production bundle strips them.
- Accumulate in a **module-level array in the spec context** (not on `win`), because `testIsolation` and in-test reloads recreate `win`:

```js
// cypress/support/vue-warn.js  (import from support/index.ts)
const warnings = [];
Cypress.on('window:before:load', (win) => {
  ['error', 'warn'].forEach((level) => {
    const original = win.console[level];
    win.console[level] = function (...args) {
      if (String(args[0]).includes('[Vue warn]')) warnings.push(args.map(String).join(' ').slice(0, 300));
      return original.apply(this, args);
    };
  });
});
beforeEach(() => { warnings.length = 0; });
afterEach(function () {
  const seen = warnings.slice();
  expect(seen, 'Vue warnings during "' + this.currentTest.title + '"').to.deep.equal([]);
});
Cypress.Commands.add('vueWarnings', () => cy.wrap(warnings.slice(), { log: false }));
```
- **Caveats to resolve in the first run:** (1) a failing `afterEach` makes Mocha skip the remaining tests of that suite; run first in a **report-only** mode (`Cypress.expose('FAIL_ON_VUE_WARN')` false) to baseline, then enforce. (2) Six specs already do `cy.stub(win.console, 'error').as('consoleError')` in `onBeforeLoad` (`auth-extras:17`, `dashboard:14`, `device-detail:18`, `devices:14`, `history:12`, `profile:19`), which replaces the wrapper for that visit; the order of `onBeforeLoad` vs `window:before:load` is unverified [ASSUMED], so fold those assertions into the shared gate in the same change. (3) The unit harness already asserts `warnings: []` on rendered pages, so the baseline is expected to be clean.
- **Seeded-violation proof:** a self-test spec `cypress/integration/_gate-selftest.spec.js` calls `cy.window().then((w) => w.console.error('[Vue warn]: seeded'))` and asserts `cy.vueWarnings()` returns exactly one entry, then clears it; and a node-level self-test (below) for the grep gate.

### Construct inventory (read-only, already produced)
Command (repo's installed tools, no config file needed) [VERIFIED: ran]:
```bash
cd services/console/vue
ESLINT_USE_FLAT_CONFIG=false node_modules/.bin/eslint --no-eslintrc --no-ignore \
  --parser vue-eslint-parser --parser-options ecmaVersion:2020 --parser-options sourceType:module --plugin vue \
  --rule vue/no-deprecated-filter:error --rule vue/no-deprecated-destroyed-lifecycle:error \
  --rule vue/no-deprecated-dollar-listeners-api:error --rule vue/no-deprecated-dollar-scopedslots-api:error \
  --rule vue/no-deprecated-slot-attribute:error --rule vue/no-deprecated-slot-scope-attribute:error \
  --rule vue/no-deprecated-v-bind-sync:error --rule vue/no-deprecated-v-on-native-modifier:error \
  --rule vue/no-deprecated-events-api:error --rule vue/no-deprecated-vue-config-keycodes:error \
  --ext .vue,.js -f json src
```
Inventory (75 files scanned, 0 parse errors; same on ESLint 9.39.4 + plugin 10.12.1; `vue/require-explicit-emits` shown from the second run):

| Rule | Hits | Locations |
|------|------|-----------|
| `vue/no-deprecated-slot-attribute` | 9 | `Header.vue:6,17,46`; `Login.vue:30,46`; `PasswordReset.vue:15,51,66`; `Calendar.vue:4` (deleted by CLEAN-01 to 8) |
| `vue/no-deprecated-filter` | 8 | Q2 table (to 0 after CLEAN-02) |
| `vue/no-deprecated-dollar-listeners-api` | 5 (3 lines) | `Widget.vue:127,151,152` |
| `vue/no-deprecated-destroyed-lifecycle` | 3 | `BuildLogDialog.vue:60`, `ImpersonationBanner.vue:28`, `DeviceDetail.vue:500` (`beforeDestroy`) |
| `vue/no-deprecated-slot-scope-attribute` | 1 | `Calendar.vue:4` (gone after CLEAN-01) |
| `vue/require-explicit-emits` (plugin 10 run) | 4 | `IconButton.vue:29` (click), `List.vue:75,87` (selection-update), `Widget.vue:163` (load) |
| `vue/no-deprecated-v-bind-sync`, `-v-on-native-modifier`, `-events-api`, `-dollar-scopedslots-api` | 0 | (`.sync` count is 0) |

Not rule-covered, counted by grep [VERIFIED]: `@dismissed` **18** (`AdminUsers` 2, `Apikeys` 1, `Channels` 1, `DeviceDetail` 4, `Devices` 2, `Enviros` 1, `Profile` 3, `Repositories` 1, `Rsakeys` 1, `TransformerEditor` 1, `Transformers` 1); `Vue.set` 3 sites; `$delete(`/`$on(`: only `this.$api.$delete(...)` (the app's own API method; **a gate regex must not flag it**).

### CI grep gate (`scripts/check-vue2-constructs.cjs`, zero dependencies)
- Roots: `--root src` (report mode, expected non-zero on Vue 2) and default `next/src` (enforce mode; "no Vue 3 tree yet" notice and exit 0 until Phase 2). Scans `*.vue`, `*.js`.
- Patterns (comment-stripped, anchored to avoid the `$api.$delete` false positive): `(^|\s)filters\s*:`; mustache pipe `\{\{[^}]*[^|\s}]\s*\|\s*[A-Za-z_$]` (not `||`); `\bbeforeDestroy\b|\bdestroyed\s*\(`; `\$listeners|\$scopedSlots`; `\.sync\s*=`; `(^|\s)slot\s*=\s*["']|slot-scope`; `\bVue\.(set|delete)\(|this\.\$(set|delete)\(`; `@dismissed|v-on:dismissed`; `this\.\$(on|off|once)\(`; `\.native\b`.
- **Self-test (the "demonstrably fails" criterion):** `scripts/fixtures/vue2-constructs-seed.vue` carries one instance of each pattern; `node scripts/check-vue2-constructs.cjs --selftest` asserts the scan of the fixture exits 1 **and** names every pattern, and a clean fixture exits 0. Chain `node scripts/check-vue2-constructs.cjs --selftest` into `test:unit` so CI exercises it with no parent-repo change.

## Q7 - Suggested internal ordering

| Order | Step | Notes |
|-------|------|-------|
| 0 | Capture the **baseline in the CI image**: `yarn install --frozen-lockfile`, `LC_ALL=C yarn test:unit` (done locally: green), `yarn build:perf`, `yarn test:ci` on Cypress 9 | Proves "still passes" is meaningful; do before any edit |
| 1 | **CLEAN-03 tag `vue2-baseline`** on `b9b0b10` | Moved ahead of SPIKE-05 sign-off (deviation from the roadmap's order, harmless: a tag changes nothing and must precede the first edit; the sign-off gates only deletion) |
| 2 | SPIKE-05 operator packet | Blocks CLEAN-01 only |
| 2' | **SPIKE-01, -02, -03, -04** in scratch dirs | Independent of everything else, run in parallel with the repo steps; 03 and 04 are already evidenced, re-run only to record in `01-SPIKES.md` |
| 3 | CLEAN-01 (git rm, main.js, `yarn remove`, `csp-browser.cjs`/README, `dead-code-guard.cjs`) | Serialize with step 5 because both rewrite `package.json`/`yarn.lock` |
| 4 | CLEAN-02 (filters to methods, `milestone-v116.cjs` anchor, `filter-removal.cjs`) | Independent of step 3 (different files) but same lockfile-free; can parallelize with 3 |
| 5 | TEST-01a: `yarn add -D cypress@16.3.0`, `cypress.config.js`, env rewrite, support TS check, first green run in CI image | Parallelizable with 3/4 on a separate worktree **if** lockfile edits are serialized |
| 6 | TEST-01b: `data-cy` hooks + spec rewrites (after 4) | Touches the same three templates as CLEAN-02 |
| 7 | Gates: `vue-warn.js` (report-only then enforce), `check-vue2-constructs.cjs` + selftest | After 5 (support file lives in Cypress 16) |
| 8 | Freeze guard + `FREEZE.md` + `.husky/pre-push`, then tag `vue2-frozen` | Last commit of the phase |
| 9 | Ship (Vue 2 only): push console `thinx-staging`; bump parent pin; push parent `thinx-staging` (separate commit and push calls, per AGENTS.md); verify with the `amcharts` grep on the served bundle | Phase deploys to production |

**Parallel-safe:** spikes (all) vs repo work; CLEAN-01 vs CLEAN-02 (different files; merge `package.json` carefully); Cypress config migration vs CLEAN steps (separate worktree). **Serial:** anything writing `package.json`/`yarn.lock`; selector hardening after CLEAN-02; freeze tag last.

## Common Pitfalls

### P1: `useModal().hide('x')` hides the wrong modal
`hide(trigger?, id?)` takes the trigger first. **Avoid:** port `$bvModal.hide(id)` as `hide(undefined, id)`; spike assertion (d). **Warning sign:** the wrong or last-opened modal closes.

### P2: Removing `main.js` registrations half-way
Delete `layout.js` without the `Vue.mixin(layoutMixin)` line (or the reverse) and the build fails; remove `v-calendar` without the `VCalendar` import and `yarn build` fails. Do the files, imports, registrations and `yarn remove` in one commit.

### P3: `yarn remove` without a lockfile commit
The Docker stage runs `yarn install --frozen-lockfile` (verified in `Dockerfile`), so a stale `yarn.lock` fails the **production** image build, not just CI.

### P4: A gate that cannot fail
A grep gate over a tree with no violations proves nothing. Ship the seeded fixture self-test and the negative-control Rollbar run.

### P5: `$api.$delete` false positive
The app's own `this.$api.$delete(...)` (`store/*.js`) matches a naive `\$delete\(`. Anchor to `this\.\$delete\(` / `Vue\.delete`.

### P6: Cypress 16 on the wrong Node
Local Node 25 fails the engine check and is unsupported; use the CI image or Node 22/24. The CI test job image is Node 24.22.3; the Docker stage is 22.15.1.

### P7: `afterEach` failure skips the rest of a suite
Baseline warnings in report-only mode first, then enforce (Q6).

### P8: Secrets in committed spike evidence
Use `<32-hex-dummy>` in prose; gitleaks runs on staged changes (AGENTS.md).

## Code Examples
Q3 (tag), Q5 (`cypress.config.js`), Q6 (warn hook), SPIKE-01 (`confirm.js`), SPIKE-02 (payload test) above are the load-bearing snippets. The dead-code guard core:

```js
// tests/unit/dead-code-guard.cjs  (chain into test:unit)
const assert = require('assert'); const fs = require('fs'); const path = require('path');
const root = path.resolve(__dirname, '../..');
const gone = ['src/pages/Visits/components/Map/Map.vue', 'src/pages/Visits/components/Map/Map.scss', 'src/pages/Visits/components/Map/mock.js',
  'src/pages/Visits/components/Calendar/Calendar.vue', 'src/pages/Visits/components/Calendar/Calendar.scss',
  'src/pages/Visits/components/AreaChart/AreaChart.vue', 'src/components/Sparklines/Sparklines.vue', 'src/components/Sparklines/Sparklines.scss', 'src/mixins/layout.js'];
gone.forEach((p) => assert(!fs.existsSync(path.join(root, p)), p + ' must stay deleted'));
const pkg = require('../../package.json');
['@amcharts/amcharts4', '@amcharts/amcharts4-geodata', 'animated-number-vue', 'apexcharts', 'vue-apexcharts', 'v-calendar']
  .forEach((d) => assert(!(pkg.dependencies || {})[d], d + ' must not return'));
const main = fs.readFileSync(path.join(root, 'src/main.js'), 'utf8');
assert(!/VCalendar|VueApexCharts|layoutMixin|apexchart/.test(main), 'main.js must not register the removed libraries');
['src/pages/Visits/Visits.vue', 'src/pages/Visits/components/CheckinsTimeline/CheckinsTimeline.vue']
  .forEach((p) => assert(fs.existsSync(path.join(root, p)), p + ' is live and must exist'));
console.log('dead-code-guard: all ok');
```

## State of the Art

| Old | Current | Impact |
|-----|---------|--------|
| `cypress.json`, `integration/`, `plugins/index` | `cypress.config.js` `e2e`, `setupNodeEvents`, `specPattern` | Q5 |
| `Cypress.env()` | `cy.env()` (secrets) / `Cypress.expose()` (public) | Q5, required by 16.0 |
| `$bvModal.msgBoxConfirm` | `useModal().create(...).show()` returning `event.ok` | SPIKE-01, Phase 3 |
| `vue-moment` / filters | methods (now), dayjs `relativeTime` (Phase 5) | Q2 |

**Deprecated/outdated here:** `eslint-plugin-cypress` 2.x (works on ESLint 8 but unmaintained); Electron as Cypress test browser (deprecated in 16, still works).

## Runtime State Inventory

(This phase deletes code and rewrites template syntax; no string is renamed in runtime systems.)

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | None: the deleted components render no persisted data; no datastore key contains the removed names | None |
| Live service config | The gluster CSP file carries `d37gvrvc0wt4s1.cloudfront.net` and `cdnjs.cloudflare.com`; **intentionally unchanged** | None in Phase 1 (record in SPIKE-05) |
| OS-registered state | None for the console; local `~/Library/Caches/Cypress` holds binary `9.7.0` | Cypress 16.3.0 binary downloads on first `yarn install` (postinstall) |
| Secrets/env vars | CI/Dockerfile ARG/ENV names unchanged. New: `CYPRESS_*` live-login/admin vars now feed `cy.env()` | Update the comment text in `credentials.js`/`commands.ts` that says "auto-promoted to `Cypress.env`" |
| Build artifacts | `vue/dist/` (stale, older bundle, 7.1 MB JS) and `vue/node_modules` still contain the 6 removed packages until `yarn install`; `cypress/results` junit files | `rm -rf dist` before the verification build; `yarn install --frozen-lockfile` after `yarn remove` |

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node (local) | unit tests, scripts | yes | v25.1.0 | n/a (fine for `.cjs` unit tests, which passed) |
| Node 22/24 for Cypress 16 | TEST-01, SPIKE-02 | **no locally** | local is 25.1.0 | CI image `thinxcloud/console-build-env:vue` (Node 24.22.3) or `nvm use 22` |
| Docker | pre-runs, local Cypress | yes | 29.9.3 | n/a |
| `thinxcloud/console-build-env:vue` | spikes, CI parity | yes (pulled) | Node 24.22.3, yarn 1.22.22 | n/a |
| yarn classic | install | yes (local 1.22.22) | 1.22.22 | n/a |
| Playwright | `test:csp:browser` | **no** (not in `package.json`) | n/a | use Cypress for SPIKE-02; install ad hoc for the manual CSP smoke |
| Network to npm / docs / `cloudfront` / `cdnjs` | spikes | yes | n/a | n/a |

**Missing with fallback:** Node 22/24 locally (use the image); Playwright (use Cypress).
**Blocking:** none.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Plain-Node `.cjs` scripts (16 chained in `test:unit`, plus helper `device-detail-deps.cjs`); Cypress 9.7.0 now, **16.3.0** after TEST-01 |
| Config file | `cypress.json` now, `cypress.config.js` after TEST-01; no unit-runner config |
| Quick run command | `cd services/console/vue && LC_ALL=C yarn test:unit` (26 s, green at baseline) |
| Full suite command | `yarn install --frozen-lockfile && LC_ALL=C yarn test:unit && yarn build:perf && yarn test:ci` (exactly the parent `test-vue-console` job) |

### Phase Requirements to Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| CLEAN-01 | 9 paths gone, 6 deps gone, `main.js` clean, Visits/CheckinsTimeline live, build passes | unit + build | `node tests/unit/dead-code-guard.cjs && yarn build:perf` | Wave 0 |
| CLEAN-02 | No pipe filters; replacement text identical | unit | `node tests/unit/filter-removal.cjs` + existing `device-list-parity.cjs` | Wave 0 (new) / exists |
| CLEAN-03 | Tag exists; later commits trailered | script | `git rev-parse vue2-baseline^{tag} && node scripts/check-vue2-freeze.cjs --strict` | Wave 0 |
| SPIKE-01..05 | Verdicts recorded with evidence | manual doc review | n/a (artefact: `01-SPIKES.md`) | Wave 0 |
| TEST-01 | Specs green on Vue 2 under Cypress 16, `data-cy` only | e2e | `yarn test:ci` + `grep -nE "custom-control|nav-tabs|tab-pane|modal-footer|\.btn-" cypress/integration` must be empty | existing specs; hooks Wave 0 |
| (TEST-03 groundwork) | Seeded `[Vue warn]` and seeded construct both fail | e2e + unit | `yarn cy:test --spec cypress/integration/_gate-selftest.spec.js`; `node scripts/check-vue2-constructs.cjs --selftest` | Wave 0 |

### Sampling Rate
- **Per task commit:** `LC_ALL=C yarn test:unit` (+ the touched spec only for Cypress).
- **Per wave merge:** full suite in the CI image.
- **Phase gate:** full suite green on the final commit, and `curl` check of the served bundle after deploy, before `/gsd-verify-work`.

### Wave 0 Gaps
- [ ] `tests/unit/dead-code-guard.cjs`, `tests/unit/filter-removal.cjs`
- [ ] `cypress.config.js`, `cypress/support/vue-warn.js`, `_gate-selftest.spec.js`
- [ ] `scripts/check-vue2-constructs.cjs` (+ fixture), `scripts/check-vue2-freeze.cjs`, `.husky/pre-push`, `vue/FREEZE.md`
- [ ] `yarn add -D cypress@16.3.0 --exact`
- [ ] `01-SPIKES.md`

## Security Domain

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V7 Error handling & logging (sensitive data in telemetry) | yes (SPIKE-02) | Rollbar `scrubFields` + `scrubTelemetryInputs`, proven by payload test |
| V14 Configuration / dependency hygiene | yes (CLEAN-01, spikes) | Remove 6 unused deps (smaller attack surface), `--ignore-scripts` for scratch installs, tracked lockfile |
| V14.4 HTTP security headers / CSP | observe only | **No CSP change**; 4-file lockstep untouched |
| V5 Input validation, V2/V3 auth, V6 crypto | no | not touched in this phase |

### Known Threat Patterns
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Secrets in Rollbar payloads | Information disclosure | Redaction test with sentinels + negative control |
| Supply chain via spike installs (postinstall) | Tampering | scratch dirs, `--ignore-scripts`, exact pins; cypress `postinstall` reviewed and accepted |
| Dummy-token/secret committed in evidence | Information disclosure | placeholders only; gitleaks hook (`npm run setup:secret-hook`) |
| Freeze bypass / tag moved | Tampering | annotated tags, never force-push tags, guard checks trailers |
| Weakening CSP via `plugin-legacy` | Elevation | rejected (4 inline scripts proven) |

## Project Constraints (from AGENTS.md; no `CLAUDE.md` in `services/console`)
- A push to `thinx-staging` **is** the production deploy (CircleCI `api-registry`); Phase 1 ships Vue 2 to production, so every commit must keep the build and suites green. Never push to `main`; keep commit and push in **separate** Bash calls.
- Deploy flow: push `services/console` to `thinx-staging`, bump the parent submodule pointer, push the parent to `thinx-staging`. Verify deploys by grepping a symbol in the served bundle.
- CSP: any edit goes to the gluster `default.conf`, `console-default.conf.prod`, `vue/default.conf`, `src/default.conf` together and keeps `check-console-headers.js` green; no per-`location` `add_header`. **Phase 1 edits none.**
- Edge/nginx changes via `docker service update` only (not relevant here).
- Never log tokens/API keys/request bodies; secrets only at runtime; the console image is public (no token build args); gitleaks pre-commit applies.
- Subagent prompts must not dump the environment (`env`, `export`, `printenv`). (Note: the tooling blocks a bare grep for the literal env-reading token in bash; use the Read tool for such files.)
- `chai-http`, builder-image locks: not relevant.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `d3-color` resolution pin becomes stale after the 6 removals | Q1 | Leaving or removing a pin wrongly; check `yarn why d3-color` |
| A2 | Operator can read the running image digest (rollback anchor) | Q3 | Skip the digest note |
| A3 | `config.expose` can be populated from `setupNodeEvents` | Q5 | Use `--expose` in the npm scripts instead |
| A4 | Cypress 16's TS preprocessing accepts `typescript ~4.5.5` and the es5 tsconfig | Q5 | Convert two support files to `.js` |
| A5 | Vue 2 BV `b-form-checkbox-group` renders `value` on each `<input>` (for `input[value=...]` selectors) | Q5 | Add per-option wrappers or `data-cy` via `options` slots |
| A6 | BV2 `msgBoxConfirm` VNode `okTitle` with `data-cy`, click bubbles to the button | Q5 | Use `modalClass`/`id` + positional footer selector inside the helper only |
| A7 | `b-nav-item-dropdown` `toggle-attrs` accepts `data-cy` | Q5 | Wrap in a `data-cy` span |
| A8 | `onBeforeLoad` vs `window:before:load` ordering | Q6 | Fold the six `cy.stub(win.console,'error')` specs into the gate |
| A9 | The submodule checkout in `test-vue-console` has the `vue2-frozen` tag | Q3 | Guard exits 0 with a warning (non-strict) |
| A10 | Electron deprecation is warning-only in CI | Q5 | Install Chrome in the build-env image or pin `defaultBrowser` |
| A11 | Rollbar 4.x end-to-end redaction equals 2.x | SPIKE-02 | Source diff says yes; the browser test decides |
| A12 | BootstrapVueNext `modelValue: <ms>` toast auto-hide semantics | SPIKE-01 | Spike (f) decides |

## Open Questions

1. **Extra orphans (F9).** Include `Form`, `NotificationsDemo/*.vue`, `screenHelper.js`, `Visits.scss` in the sign-off? Recommendation: list them; delete only if approved. Out of scope otherwise.
2. **CHANGELOG vs live CSP discrepancy (F8).** Which is intended for the legacy console (swapped or not)? No Phase 1 action; operator answers for the post-window CSP subtraction.
3. **Electron vs Chrome for Cypress 16.** Stay on deprecated Electron through the migration (recommended) or add Chrome to `console-build-env`.
4. **Skip-gate design for live-API specs** (`Cypress.env` removal): `expose` flags from `setupNodeEvents` (recommended) vs `--expose` in scripts. Decide in plan.
5. **Who records the SPIKE-05 sign-off, where.** Recommendation: the operator's reply captured in `01-SPIKES.md` by the executor.
6. **Image-level rollback anchor** (digest, or an extra registry tag `thinx/console:vue2-baseline`). Needs the operator; a git tag alone is not enough.
7. **Tag naming** `vue2-baseline` / `vue2-frozen` (proposed) vs a project convention.

## Sources

### Primary (HIGH)
- Repository reads this session: `.planning/{ROADMAP,REQUIREMENTS}.md`, `.planning/research/{SUMMARY,STACK,PITFALLS}.md`, `vue/{package.json,Dockerfile,cypress.json,vue.config.js,perf-budget.json,.eslintrc,.gitignore}`, `vue/src/{main.js,Routes.js,mixins/*,utils/confirmLeave.js,pages/**,components/**}`, `vue/cypress/**`, `vue/tests/**`, `vue-dev/Dockerfile`, parent `.circleci/config.yml`, `CHANGELOG.md`, `AGENTS.md`.
- `npm view` / `npm pack` (`bootstrap-vue-next@1.2.4`, `rollbar@4.2.0` and `@2.26.4`, `unplugin-vue-components@32.1.0`, `@vue/runtime-core@3.5.45`), registry dates, peers, engines, scripts.
- Docker runs in `thinxcloud/console-build-env:vue` (SPIKE-03, SPIKE-04) and a scratch ESLint 9.39.4 / eslint-plugin-vue 10.12.1 run.
- https://docs.cypress.io/app/references/migration-guide (16.0 and 15.0 sections), https://docs.cypress.io/app/guides/environment-variables.

### Secondary (MEDIUM)
- https://docs.cypress.io/app/references/changelog (16.0.0 breaking changes), WebSearch summary of the 16 release.

### Tertiary
- None relied on.

## Metadata

**Confidence breakdown:**
- Deletion/filter/baseline facts: HIGH (grep, graph walk, git, two ESLint runs).
- Cypress 16 migration: HIGH for breaking changes (docs read), MEDIUM for TS/expose mechanics.
- SPIKE-03/04/05: HIGH (executed). SPIKE-01/02: MEDIUM (source read; browser runs pending).
- Selector replacement mechanics (A5-A7): MEDIUM.

**Research date:** 2026-11-30
**Valid until:** 2026-12-14 (fast-moving: Cypress/Vite/eslint-plugin-vue releases weekly; re-check the 14-day cutoff when installing)
