# Phase 1: Spikes, Parity Oracle & Dead-Code Cleanup (on Vue 2) - Research

**Researched:** 2026-11-30 (force-refresh, second pass, after the production device-map merge)
**Domain:** Execution detail for a Vue 2.6 / vue-cli 5 console (`services/console/vue`): dead-code deletion, template-filter removal, baseline tag + freeze, Cypress 9 to 16 upgrade with selector hardening, warning/construct gates, and five de-risking spikes for the Vue 3 build that follows.
**Confidence:** HIGH for repo facts, deletion list, filter list, baseline anchor, Cypress 16 breaking changes, SPIKE-03/04/05 pre-answers. MEDIUM for bootstrap-vue-next runtime behaviour (source read twice, not yet run in a browser) and Rollbar 4.x end-to-end redaction (source read, payload test not yet run).

**Method note.** This file replaces the first pass written against stale ref `b9b0b10`. Every repo fact below was re-derived this session from the CURRENT tree (console HEAD `f526174`, which contains production `ff1c41c`), not carried over. Facts that did not need re-deriving (registry dates, tarball contents, scratch-build evidence) are marked "carried, spot re-checked". No `CONTEXT.md` exists for this phase, so there are no locked discuss-phase decisions beyond ROADMAP/REQUIREMENTS/STATE. Nothing in the repo was modified except gitignored build output (`vue/dist`, `vue/cypress/results`) by the baseline run.

**Tag legend:** `[VERIFIED: x]` = a command run or file read this session (discrete values quoted beside the claim). `[CITED: url]` = official docs read this session. `[ASSUMED]` = not verified; collected in the Assumptions Log.

<user_constraints>
## User Constraints (from CONTEXT.md)

No `CONTEXT.md` exists for Phase 1 (`has_context=false`). Binding inputs are: the ROADMAP Phase 1 text and its hard constraints, REQUIREMENTS.md, STATE.md decisions (including "Phase 1 must be re-planned against production ff1c41c: keep @amcharts/amcharts4(+geodata) ... only pages/Visits/components/Map demo is dead"), and `AGENTS.md`. Treat the STATE.md re-plan decision as locked.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| CLEAN-01 | Delete dead Visits/demo components + only-consumers | 9-file delete list re-confirmed on the current tree; **4** removable deps (not 6); amCharts 4 stays; `main.js` edit lines; `csp-browser.cjs` coupling (Q1) |
| CLEAN-02 | Remove template filters | 8 usages / 4 files / 3 filters, replacement methods, the one `.cjs` anchor (Q2) |
| CLEAN-03 | Baseline git tag + security-only gate | Correct anchor is production `ff1c41c` (parent pin `83438ae7`); enforceable freeze guard (Q3) |
| SPIKE-01 | bootstrap-vue-next 1.2.4 completeness | Source findings re-checked against the tarball; spike build and assertions (Q4) |
| SPIKE-02 | Rollbar 2.x to 4.x redaction parity | Source diff; Cypress payload test with negative control; test 4.2.1 as well (Q4) |
| SPIKE-03 | pinia@4.1.0 + devtools-api under yarn classic | Pre-run evidence; peers re-checked (Q4) |
| SPIKE-04 | Vite env / NODE_ENV / Node / plugin-legacy | Pre-run evidence plus one new addendum: amCharts 4 under Vite (Q4) |
| SPIKE-05 | Operator sign-off + CSP host identity | Packet contents changed: device map, 4 deps, scope drift (Q4) |
| TEST-01 | Cypress 16 on Vue 2, `data-cy` only | Config migration, `Cypress.env` removal, **TypeScript >= 5 requirement**, selector table, version picks (Q5) |
</phase_requirements>

## Summary

The first research pass was correct about the Vue 2 tree **as of `b9b0b10`**, but production moved: console `ff1c41c` ships a live amCharts 4 device map on the Dashboard and Device Detail. The drafted plans (01-01 .. 01-16) assume the old baseline in at least these places: the tag target (`b9b0b10`), "six dependencies" removed (two of them, `@amcharts/amcharts4` and `@amcharts/amcharts4-geodata`, are now live), the "amcharts gone from the served bundle" proof, the construct inventory (a fourth `beforeDestroy`), and the Cypress spec/stub counts (a new spec). The 9-file dead list itself is unchanged and re-confirmed.

Six further facts change the plan and were not in the first pass: (1) Cypress 15+ requires **TypeScript 5.x or newer** while the repo pins `typescript ~4.5.5` and has three `.ts` Cypress files; (2) `b-nav-item-dropdown` in the installed BootstrapVue 2.21.2 has **no `toggle-attrs` prop** (the first pass assumed it did); (3) `rollbar@4.2.1` (2026-11-13) is now past the 14-day rule, so SPIKE-02 should test it too; (4) `Cypress.expose` can be populated from `setupNodeEvents` (now documented, no longer an assumption); (5) the new `device-map.spec.js` is part of the parity oracle, so the Vue 3 app must eventually ship the map (a milestone scope gap the operator must decide at SPIKE-05); (6) the parent's local checkout was stale: production's parent pin is `83438ae7` -> console `ff1c41c`.

Baseline on the current tree: `yarn test:unit` exits 0 (500 `ok` lines, `selftest: 24 passed, 0 failed`); `yarn build:perf` exits 0 in the CI image (JS 9.17 MiB raw / 3.23 MiB gzip against a 10.15 MB budget); the Cypress 9 suite result is in "Baseline" below.

**Primary recommendation:** Tag production `ff1c41c` as `vue2-baseline` first (read-only, zero risk), run the spikes in scratch dirs in parallel, delete only the 9 dead files plus **four** dependencies (`animated-number-vue`, `apexcharts`, `vue-apexcharts`, `v-calendar`), keep amCharts 4 and the `d3-color` pin, convert the three Cypress `.ts` files to `.js` while moving to Cypress 16.3.0, and prove the deploy with `apexcharts` / `vc-container` / `v-calendar` going to 0 while `amcharts` / `worldLow` stay above 0.

## Findings that change the plan (read first)

| # | Finding | Evidence | Consequence for plans |
|---|---------|----------|-----------------------|
| D1 | **Production is console `ff1c41c`, not `b9b0b10`.** Parent `origin/thinx-staging` = `83438ae7`, which pins `ff1c41c`. The local parent checkout was stale at `440f685b` (pin `b9b0b10`). | After `git fetch origin thinx-staging` in the parent: `git ls-tree origin/thinx-staging services/console` prints `160000 commit ff1c41c2fa4b8fb433b50d5895686e48a1efefc6	services/console`; `git rev-parse origin/thinx-staging` = `83438ae7838b9b82b36be39f5debb7731a67bac6`; console `git rev-parse origin/thinx-staging` = `ff1c41c2fa4b8fb433b50d5895686e48a1efefc6`; `git merge-base --is-ancestor ff1c41c HEAD` true [VERIFIED: git] | Plan 01-01 Task 1 and its verify command must target `ff1c41c`. Gate before tagging: `git diff --stat ff1c41c HEAD -- vue src` prints only `vue/package.json`, `vue/scripts/check-bundle-symbols.cjs`, `vue/scripts/ci-image-run.sh` (tooling, verified identical to production in behaviour). |
| D2 | **amCharts 4 is live; CLEAN-01 removes 4 dependencies, not 6.** | `src/components/DeviceMap/DeviceMap.vue:46-48`: `import(/* webpackChunkName: "device-map" */ '@amcharts/amcharts4/core'),` `.../maps'),` `.../amcharts4-geodata/worldLow'),`. `tests/unit/device-geo.cjs:188`: `assert.deepEqual(imports, ['@amcharts/amcharts4/core', '@amcharts/amcharts4/maps', '@amcharts/amcharts4-geodata/worldLow']);`. `vue.config.js:50` carries an `IgnorePlugin` for `@amcharts/amcharts4` export deps [VERIFIED: file read + git grep] | Remove only `animated-number-vue`, `apexcharts`, `vue-apexcharts`, `v-calendar`. Plans 01-03, 01-06, 01-16 and the `dead-code-guard.cjs` core must change; the guard must assert amCharts is **present**. |
| D3 | **The `d3-color` resolution pin stays.** `@amcharts/amcharts4@4.10.40` depends on `d3-force`, `d3-geo`, `d3-geo-projection`, `d3-selection`, `d3-transition` | `npm view @amcharts/amcharts4 dependencies`; `yarn.lock:3613` `"d3-color@1 - 3", d3-color@3.1.0:` with dependents at lines 3658 and 3680 (`d3-color "1 - 3"`) [VERIFIED] | Closes first-pass assumption A1 (it assumed the pin might vanish). Do not touch `overrides`/`resolutions`. `yarn remove` also drops transitive `animejs` (via `animated-number-vue`) automatically. |
| D4 | **Bundle proof symbols changed.** Dead files are unreachable, so they are not bundled. The bundle carries `apexcharts` / `v-calendar` only because `main.js` registers them globally. | Production served bundle counts (checker in url mode, 4 scripts): `amcharts=24 am4core=20 apexcharts=1514 ApexCharts=50 vc-container=48 v-calendar=20 VCalendar=0 animejs=0 AnimatedNumber=0 sparkline=24 usaHigh=0 worldLow=8 pdfmake=0 xlsx=0 canvg=0 confirm-ok=0 device-map=36 formatRssi=10 msgBoxConfirm=24 decodeHtml=3 appConfig=2 firstDayOfWeek=44 Sparklines=0` [VERIFIED: `node scripts/check-bundle-symbols.cjs --url https://console.thinx.cloud --report ...`] | Post-deploy proof: **`--absent apexcharts,ApexCharts,vc-container,v-calendar`** and **`--present amcharts,worldLow,device-map`**; and `confirm-ok` present once the dialog hooks ship. Do NOT use `animejs`/`AnimatedNumber`/`usaHigh`/`Sparklines` (already 0, cannot prove anything). `decodeHtml`/`appConfig` can drop but may also exist in vendor code: compare local pre/post `--dir` counts instead of expecting 0. The bundle contains both a modern and a legacy build (`app.*.js` and `app-legacy.*.js`), so counts double. |
| D5 | **Cypress >= 15 requires TypeScript 5.x or newer; the repo has `typescript ~4.5.5` and three `.ts` Cypress files.** | "To use TypeScript with Cypress, you need TypeScript 5.x, 6.x, or 7.x." History: "Cypress 15.0.0: Raised minimum required TypeScript version from 4.0+ to 5.0+" [CITED: docs.cypress.io/app/tooling/typescript-support]. Installed `typescript` = `4.5.5` (`node_modules/typescript/package.json`); `.ts` files: `cypress/plugins/index.ts`, `cypress/support/commands.ts`, `cypress/support/index.ts`; none carries a type annotation (grep for `: string/number/boolean/any`, `declare`, `interface`, `namespace` in `commands.ts` = empty); no `.ts` under `src/` [VERIFIED] | TEST-01a: **convert `commands.ts` -> `commands.js`, `index.ts` -> `e2e.js`, delete `plugins/`**; do not bump `typescript` (vue-cli 5 / `@vue/eslint-config-typescript ^10` / `vue-tsc ^0.31` are tied to 4.x). Behaviour of Cypress 16 with TS 4.5.5 was not run [ASSUMED]; conversion removes the question. |
| D6 | **`Cypress.expose` can be populated in `setupNodeEvents`.** | "The guide's example copies a value from `config.env` into `config.expose` inside `setupNodeEvents`, then returns `config`" (`config.expose.FEATURE_FLAG = config.env.FEATURE_FLAG`); `CYPRESS_*` variables populate `env` only; `cy.env()` is async and read-only; `Cypress.expose()` is synchronous [CITED: docs.cypress.io/app/references/migration-guide] | Closes first-pass A3. The skip-gate design is settled: booleans via `config.expose` from `setupNodeEvents`; secrets via `cy.env([...])` inside the login commands. |
| D7 | **First-pass A7 was wrong: BootstrapVue 2.21.2 `b-nav-item-dropdown` has no `toggle-attrs`.** Its props are `pick(BDropdownProps, [..., 'html','lazy','menuClass','noCaret','role','text','toggleClass'])`; the toggle `<a>` gets only `staticClass: 'nav-link dropdown-toggle'` plus `toggleClasses` and `id: toggleId` (`node_modules/bootstrap-vue/src/components/nav/nav-item-dropdown.js:14-30,62-72`) [VERIFIED: file read]. bootstrap-vue-next's `BDropdown` has `toggleAttrs`, so the two apps differ. | Replace the single `[data-cy=settings-dropdown] .dropdown-toggle` selector (`profile.spec.js:115`; template hook `Header.vue:39`) with an **app-owned `toggle-class`** (for example `toggle-class="settings-dropdown-toggle"`) and select that class; add it to the selector-guard allow-list with a comment. Works in both apps. |
| D8 | **First-pass A5 verified.** BV2 checkbox renders `domProps: { value: this.value, checked: this.isChecked }` on the `<input>` and `attrs: this.computedAttrs` (`node_modules/bootstrap-vue/src/mixins/form-radio-check.js:~259-273`). `BASE_PROPS` of `$bvModal` includes `'id'` with the comment "Prop ID is allowed, but really only should be used for testing" (`components/modal/helpers/bv-modal.js:32-38`); `propsToSlots` maps `okTitle`->`modal-ok`, `cancelTitle`->`modal-cancel` [VERIFIED: file read] | `input[data-cy=..]` / `input[value=..]` selectors and the shared `id: 'confirm-dialog'` + VNode `okTitle` approach are mechanically sound in Vue 2. Click-through on a `<span data-cy>` inside the button is DOM bubbling, still to be proven by the first run [ASSUMED]. |
| D9 | **`rollbar@4.2.1` (2026-11-13) is eligible under the 14-day rule today; STACK.md pins 4.2.0.** | `npm view rollbar time`: `4.2.0 2026-10-27T14:21:32.268Z`, `4.2.1 2026-11-13T14:35:20.845Z` (cutoff 2026-11-16) [VERIFIED: npm registry] | SPIKE-02 runs the payload test on **both** 4.2.0 and 4.2.1 and reports which to pin for OBS-01. |
| D10 | **`device-map.spec.js` is now part of the parity oracle**, and DeviceMap adds new framework-coupled facts. | The spec asserts `[data-cy=dashboard-device-map]`, `[role=img]` with `aria-label` `Map with 2 device locations`, and `svg`; fixtures `devices-geo.json`, `devices-no-location.json`; `DeviceMap.vue:58` uses `beforeDestroy()`; `tests/unit/device-geo.cjs:189` asserts `assert.match(src, /beforeDestroy\(\) \{[\s\S]*this\.chart\.dispose\(\)/);` [VERIFIED] | Phase 7 "the same Cypress specs green on both apps" cannot pass unless Vue 3 ships the map. Requirements text does not cover it (D12). The construct gate's `beforeDestroy` count is 4, not 3, and `DeviceMap.vue` is a legitimate permanent hit on the frozen tree. |
| D11 | **Seven specs stub `console.error`, not six.** | `cy.stub(win.console, 'error').as('consoleError')` at `auth-extras:17`, `dashboard:14`, `device-detail:18`, `device-map:18`, `devices:14`, `history:12`, `profile:19` [VERIFIED: git grep] | The `[Vue warn]` hook must not be blinded by a later `cy.stub` replacing the wrapper (Vue 2 warns through `console.error`). Use `cy.spy` (calls through) in those seven, or fold their assertion into the gate; see Q6. |
| D12 | **Milestone documents are stale about amCharts and the device map.** | `REQUIREMENTS.md:14` CLEAN-01 text lists "amCharts4 `Map`"; `:120` `DEFER-07: Device map feature (library choice pending; amCharts5 has license strings)`; `:126` Out of Scope row `Port amCharts 5 / apexcharts / v-calendar | Dead code in the Vue 2 app`; `research/STACK.md:262` says "A real device map is a separate planned feature" [VERIFIED: grep] | Not Phase 1 implementation work, but SPIKE-05's packet must put it to the operator: (a) add a requirement to port `DeviceMap` (suggest owner Phase 5 for Device Detail + Phase 6 for Dashboard), (b) library for Vue 3: keep amCharts 4 via the same dynamic imports, (c) reword CLEAN-01 and DEFER-07 / Out of Scope. Until decided, the parity oracle includes a feature with no Vue 3 requirement. |
| D13 | **Pushing the console branch will also publish 12 local-only commits**, 11 of them docs, one (`632fc51`) a `vue-dev/`+`dev/` Dockerfile change. | `git log --oneline origin/thinx-staging..HEAD` lists 15 commits incl. `632fc51 fix(build-env): move console-build-env to node 24 lts, patch undici and libnotify`; `git diff --stat origin/thinx-staging HEAD -- . ':!.planning'` = `dev/Dockerfile`, `vue-dev/Dockerfile`, `vue/package.json`, the two new scripts, and the design spec [VERIFIED: git] | Surface in the SPIKE-05 / ship packet so the operator knows the first Phase 1 push carries them. Plan 01-16's production-deploy checkpoint should name them. |
| D14 | **Perf budget was raised for the map; headroom exists.** | `perf-budget.json`: `totalJs` `rawBytes` 7950000 -> `10150000`, `gzipBytes` 3150000 -> `3750000`. Measured: `JS total:  9.17 MiB raw / 3.23 MiB gzip`, `CSS total: 622.07 KiB raw / 90.77 KiB gzip` [VERIFIED: diff + run] | CLEAN-01 only shrinks the bundle; budgets are upper bounds. No `perf-budget.json` edit in Phase 1. |

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Dead-code deletion, filter replacement, `data-cy` hooks | Browser/Client (Vue 2 SPA source) | Build/CI | Source edits in `vue/src`; verified by unit + Cypress + build |
| Cypress upgrade, support files, gates | Build/CI (`vue/` scripts + parent `.circleci` job `test-vue-console`) | Browser/Client | The parent job runs by script name (`yarn test:unit`, `yarn build:perf`, `yarn test:ci`), so new gates ride existing scripts |
| Baseline tag + freeze guard | Git (console repo `thinx-cloud/console`) | Build/CI, workstation hook (husky) | Tag lives in the console repo; guard is a script + `.husky/pre-push` |
| Spikes (bootstrap-vue-next, Rollbar, Pinia, Vite, amCharts-under-Vite) | Scratch (outside repo) | Docker build-env image | Throwaway; only verdicts are committed |
| CSP / nginx | CDN-Edge (gluster file) | In-image `default.conf` | **Unchanged in Phase 1**; SPIKE-05 only identifies hosts |
| Rollbar scrubbing | Browser/Client (SDK config) | Rollbar API (third party) | Redaction happens in the browser before the POST |
| Device map rendering | Browser/Client (`DeviceMap.vue`, lazy `device-map` chunk) | Build (webpack `IgnorePlugin`) | Same-origin chunk, no new CSP host (comment in `DeviceMap.vue:10-12`) |

## Standard Stack

### Core (what Phase 1 installs into the repo)

| Library | Version | Purpose | Why / Verification |
|---------|---------|---------|--------------------|
| cypress (devDependency) | **16.3.0** exact | TEST-01 (from `^9.5.4`, installed 9.7.0) | Published 2026-11-10 = 20 days old (14-day cutoff today = 2026-11-16); `16.4.0` (2026-11-25) is too new; `engines.node` = `^22.0.0 \|\| ^24.0.0 \|\| >=26.0.0`; `postinstall` = `node dist/index.js --exec install` [VERIFIED: npm registry]. |
| (no new lint packages) | ESLint 8.57.1 + eslint-plugin-vue 8.7.1 | Migration inventory + gate | Already installed; produced the inventory below [VERIFIED: ran] |
| eslint-plugin-cypress | leave `^2.12.1` (installed 2.15.2) | n/a | `7.x` needs `eslint >=10` (peer), not runnable on ESLint 8; the newest 14-day-old 7.x is `7.0.5` (2026-11-13) for `vue/next` in Phase 2 [VERIFIED: npm view] |

**Removed in CLEAN-01 (4):** `animated-number-vue`, `apexcharts`, `vue-apexcharts`, `v-calendar`.
**Kept (explicit):** `@amcharts/amcharts4`, `@amcharts/amcharts4-geodata` (live `DeviceMap`), `chart.js`, `vue-chartjs` (CheckinsTimeline), `awesome-bootstrap-checkbox` (`src/styles/theme.scss:17`), `vue-moment`, `@dansmaculotte/vue-crisp-chat`, `typescript ~4.5.5`.

### Spike-only (scratch directories, never added to the repo, install with `--ignore-scripts`)

| Package | Pin | Published | Used by |
|---------|-----|-----------|---------|
| vue / vite / @vitejs/plugin-vue | 3.5.45 / 8.3.7 / 6.0.10 (latest now 3.5.46 / 8.4.0 / 6.0.11) | 2026-11-05 / 2026-11-09 / 2026-10-10 | SPIKE-01/02/04 |
| bootstrap-vue-next | **1.2.4** exact (1.2.5 on 2026-11-20 and 1.3.0 on 2026-11-24 are too new) | 2026-11-10 | SPIKE-01 |
| bootstrap / unplugin-vue-components / vue-router | 5.3.8 / 32.1.0 / 4.6.4 (4.6.5 published 2026-11-13 is now eligible; 5.6.0 is latest) | 2025-08-26 / 2026-05-20 / 2025-12-11 | SPIKE-01 |
| pinia / @vue/devtools-api | 4.1.0 / 8.2.1 | 2026-10-14 / 2026-07-25 | SPIKE-03 |
| rollbar | **4.2.0 and 4.2.1** (D9) | 2026-10-27 / 2026-11-13 | SPIKE-02 |
| cypress | 16.3.0 | 2026-11-10 | SPIKE-02 + TEST-01 |
| @amcharts/amcharts4 + geodata | the repo's resolved versions (addendum, Q4) | n/a | SPIKE-04 addendum |

Dates [VERIFIED: `npm view <pkg> time`, 2026-11-30].

**Installation (repo):**
```bash
cd services/console/vue
yarn remove animated-number-vue apexcharts vue-apexcharts v-calendar      # CLEAN-01 (4 packages)
yarn add -D cypress@16.3.0 --exact                                        # TEST-01
# both rewrite yarn.lock; Dockerfile and CI use `yarn install --frozen-lockfile`, so commit package.json + yarn.lock together; serialize these two commands
```

## Package Legitimacy Audit

| Package | Registry | Age (pinned version) | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|----------------------|-----------|-------------|---------|-------------|
| cypress 16.3.0 | npm | 20 days (pin); existing devDependency since the repo began | 6.9M/wk | github.com/cypress-io/cypress | SUS (seam reason `too-new`: it scores `latest` = 16.4.0, published 2026-11-25) | `cypress` [WARNING: flagged as suspicious — verify before using.] Planner: keep one `checkpoint:human-verify` before `yarn add`. The name is not new to the repo (9.x already installed); the pinned 16.3.0 meets the 14-day rule; `postinstall` only downloads the Cypress binary, as today. |
| bootstrap-vue-next 1.2.4, rollbar 4.2.0/4.2.1, vite, vue, @vitejs/plugin-vue | npm | pins >= 14 days (rollbar 4.2.1 is 17 days) | 79k, 571k, 268M, 25M, 15M /wk | official repos | SUS (`too-new` against newer `latest`) | Scratch-only, never installed in the repo in Phase 1. |
| pinia 4.1.0, @vue/devtools-api 8.2.1, unplugin-vue-components 32.1.0 | npm | months | 7.5M, 20M, 2.4M /wk | official repos | OK (pinia re-run this session) | Scratch-only. |

**Packages removed due to SLOP:** none. **Flagged SUS:** cypress (repo install); the rest are scratch-only. All names come from official docs / the milestone STACK research and `npm view`, none from web search alone. `gsd-tools query package-legitimacy check` re-run this session for `cypress`, `rollbar`, `bootstrap-vue-next`, `pinia` [VERIFIED].

## Architecture Patterns

### Phase flow (data/control flow, not files)

```
 operator --SPIKE-05 packet (9-file list, 4 deps, keep-list incl. amCharts, hosts, D12 scope gap, D13 pushed commits)--+
                                                                                                                      v
 git: tag vue2-baseline @ ff1c41c ----------------------------------------------------------------> rollback anchor
      |
      v                              scratch dirs (outside repo, --ignore-scripts)
 SPIKE-01..04 (+ amCharts-under-Vite addendum) ---- verdicts ---> 01-SPIKES.md (only committed artefact)
      |
      v
 CLEAN-01 (git rm 9 + main.js + yarn remove 4 + csp-browser.cjs/README + dead-code-guard) --\
 CLEAN-02 (filters -> methods + milestone-v116.cjs anchor + filter-removal test) -----------+--> yarn test:unit + yarn build:perf + yarn test:ci
 TEST-01a (cypress 16.3.0, cypress.config.js, expose/cy.env, .ts -> .js) ------------------/             |
 TEST-01b..e (data-cy hooks in templates + spec rewrites)                                                 v
 gates (vue-warn hook with spy design, construct gate + selftest)                                  Docker build -> nginx image
      |                                                                                                   |
      v                                                                                                   v
 vue2-frozen tag + freeze guard (pre-push + test:unit) --> push console thinx-staging -> bump parent pin -> parent thinx-staging (= production deploy)
```

### Recommended file layout additions (Vue 2 tree)
```
vue/
├── cypress.config.js            # replaces cypress.json
├── cypress/support/e2e.js       # was index.ts (D5)
├── cypress/support/commands.js  # was commands.ts (D5)
├── cypress/support/vue-warn.js  # fail-on-[Vue warn] hook
├── scripts/check-vue2-constructs.cjs     # construct gate (+ --selftest)
├── scripts/check-vue2-freeze.cjs         # freeze guard (tag-based)
├── scripts/fixtures/vue2-constructs-seed.vue
├── tests/unit/filter-removal.cjs, dead-code-guard.cjs
└── FREEZE.md
.planning/phases/01-.../01-SPIKES.md      # verdict record
```
(`scripts/check-bundle-symbols.cjs` and `scripts/ci-image-run.sh` already exist from plan 01-01 Task 2 and are tree-independent; `check-bundle-symbols.cjs --selftest` is already chained at the end of `test:unit`, verified.)

### Anti-patterns
- **Committing spike code.** Only verdicts are recorded. Keep scratch in the session scratchpad / `mktemp -d`.
- **Editing templates for `data-cy` before CLEAN-02 lands.** Both touch `History.vue`, `Devices.vue`, `DeviceDetail.vue`.
- **Running Cypress 16 on local Node 25.** Unsupported. Local nvm has `v22.15.0` and `v24.15.0` (`ls ~/.nvm/versions/node`), so use `nvm use 22.15.0`, or the CI image (Node 24.22.3).
- **Using `animejs`/`AnimatedNumber`/`usaHigh` as deploy-proof symbols** (D4): already 0 in production.
- **Asserting amCharts absent anywhere** (guards, scripts, README): it is live now.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Filter / `$listeners` / `slot=` / `beforeDestroy` detection | Regexes | `vue/no-deprecated-*` rules of the installed ESLint 8.57.1 + eslint-plugin-vue 8.7.1 | Exact; reproduced the same counts as ESLint 9 + plugin 10 in the first pass |
| Dead-code reachability | Greps only | The `git grep` set in Q1 **plus** a static import-graph walk | Greps miss SCSS `src=` and `@import` edges; the walk re-run this session found the same 9 dead files plus the same extra orphans |
| Cypress-to-Vue-3 selector switching | Per-app `if` in specs | `data-cy` on both apps; one support helper for framework-owned dialog buttons | Roadmap criterion 4 |
| Vite env/NODE_ENV truth | Reasoning from docs | The pre-run `vite build` outputs in Q4/SPIKE-04 | Already measured |
| Deploy proof | Comparing image digests | `check-bundle-symbols.cjs --url` with the D4 symbols | AGENTS.md: verify a deploy by a symbol, not a digest |

## Q1 - CLEAN-01: exact delete list (re-confirmed on current tree)

### Evidence (re-run these at execution time as the pre-delete gate)

```bash
cd services/console/vue
git grep -nE "Map/Map|Calendar/Calendar|AreaChart|Sparklines|animated-number|layoutMixin|mixins/layout|v-calendar|VCalendar|apexchart|apexcharts|amcharts" -- . ':!yarn.lock' ':!dist' ':!scripts/check-bundle-symbols.cjs'
git grep -nE "import\(|require\(|require\.context" -- src
git grep -nE "appConfig|decodeHtml" -- src tests cypress
```
Results this session [VERIFIED: git grep on HEAD `f526174`]: the first command hits `package.json` (lines 27, 28, 31, 32, 42, 44), `src/main.js` (6, 7, 12, 79, 82, 83), the dead files themselves, `tests/security/{README.md:43, csp-browser.cjs:142,147}`, **and the live files** `src/components/DeviceMap/DeviceMap.vue:46-48`, `tests/unit/device-geo.cjs`, `vue.config.js:50`. The second finds, besides the three `DeviceMap.vue` dynamic imports, `Header.vue:97`, `DeviceDetail.vue:336`, `Devices.vue:310`, `Profile.vue:252`, none touching the dead set. The third hits only `src/mixins/layout.js` itself (zero consumers of `appConfig` / `decodeHtml`). Static import-graph walk from `main.js` (script in the session scratchpad) lists the same unreachable set below.

### `git rm` list (9 files, unchanged from the first pass)

| Path | Why |
|------|-----|
| `src/pages/Visits/components/Map/Map.vue` | the old demo map (USA, `usaHigh`, mock cities, `animated-number-vue`); imported nowhere. **Not** the live `components/DeviceMap/DeviceMap.vue` |
| `src/pages/Visits/components/Map/Map.scss`, `.../Map/mock.js` | only consumers are `Map.vue` |
| `src/pages/Visits/components/Calendar/Calendar.vue`, `.../Calendar.scss` | only `v-calendar` user; owns the 9th `slot=` hit |
| `src/pages/Visits/components/AreaChart/AreaChart.vue` | imported nowhere |
| `src/components/Sparklines/Sparklines.vue`, `.../Sparklines.scss` | only `<apexchart>` user |
| `src/mixins/layout.js` | the unused `layoutMixin` |

### `src/main.js` edits (verbatim; same line numbers as production) [VERIFIED: file read]
```
line 6:   import VCalendar from 'v-calendar';
line 7:   import VueApexCharts from 'vue-apexcharts';
line 12:  import layoutMixin from './mixins/layout';
lines 79-81:  Vue.use(VCalendar, {
                firstDayOfWeek: 2
              });
line 82:  Vue.component('apexchart', VueApexCharts);
line 83:  Vue.mixin(layoutMixin);
```
Remove in the **same change** as the files and `yarn remove`. A comment in `tests/unit/footer-hostnames.cjs:52` says "Mirrors src/main.js:23"; the line will shift by 3 (comment only; its logic reads `hostnames.js`).

### Dependencies removable: 4 [VERIFIED: package.json + yarn.lock]
`"animated-number-vue": "^1.0.0"` (yarn.lock:2473, with transitive `animejs@^2.2.0`), `"apexcharts": "^3.24.0"` (2545), `"v-calendar": "^1.1.1"` (8148), `"vue-apexcharts": "^1.6.0"` (8302).

### Test/doc edits forced by the deletion
- `tests/security/csp-browser.cjs` lines 142-147 (verbatim now): `const calendar = new vm.$options._base({ parent: vm, render: h => h('v-calendar') });` ... `await page.locator('.vc-container').waitFor();` ... `console.log('PASS vue-toasted and v-calendar render through their CSP-safe window fallback');`. Keep the toast half, drop the calendar half, retitle the PASS line. `tests/security/README.md:43` drops `v-calendar 1.1.1`. Not run in CI (needs Playwright, not in `package.json`), so a miss would be silent.
- Add `tests/unit/dead-code-guard.cjs` chained into `test:unit`: the 9 paths absent; the **4** deps absent from `package.json` and `yarn.lock`; `@amcharts/amcharts4`, `@amcharts/amcharts4-geodata` **present**; `main.js` free of `VCalendar|VueApexCharts|layoutMixin|apexchart`; `Visits.vue`, `CheckinsTimeline.vue`, `components/DeviceMap/DeviceMap.vue`, `utils/deviceGeo.js` present.

### Must NOT be deleted (explicit)
`pages/Visits/Visits.vue` (imported at `Routes.js:12`; now hosts the map card), `.../CheckinsTimeline/CheckinsTimeline.vue`, `components/DeviceMap/DeviceMap.vue`, `utils/deviceGeo.js`, `components/Widget/Widget.vue` (live in Login/PasswordReset; owns the `$listeners` hits), `components/Notifications/NotificationsDemo/ListGroup.scss` (`Notifications.vue:123`).

### Extra orphans (NOT in CLEAN-01; operator opt-in, unchanged)
`components/Form/Form.{vue,scss}`, `components/Notifications/NotificationsDemo/{Messages,NewNotificationsList,NotificationsList,Progress}.vue`, `core/screenHelper.js`, `pages/Visits/Visits.scss`. List in the sign-off; delete only if approved.

### Verification after deletion
`LC_ALL=C yarn test:unit`, `yarn build:perf`, `yarn test:ci` (CI image). After deploy (D4): `node scripts/check-bundle-symbols.cjs --url https://console.thinx.cloud --absent apexcharts,ApexCharts,vc-container,v-calendar --present amcharts,worldLow,device-map`.

## Q2 - CLEAN-02: filter usages and replacements (re-verified)

8 usages, 4 pages, 3 filter names; `vue/no-deprecated-filter` = 8 [VERIFIED: grep + ESLint run this session]. Definitions: `DeviceDetail.vue:343`, `Devices.vue:315`, `History.vue:185`, `Visits.vue:133`.

| Filter | Used at | Current body (verbatim) | Replacement |
|--------|---------|-------------------------|-------------|
| `fromNow` | `Devices.vue:141,221`; `DeviceDetail.vue:39,272` | `if (!val) return '—'; return moment(val).fromNow();` | `methods: { fromNow(val) {...same body...} }`; `{{ fromNow(device.lastupdate) }}` / `{{ fromNow(build.date) }}`. Keep `import moment from 'moment'` (`Devices.vue:286`, `DeviceDetail.vue:323`) |
| `formatDate` | `History.vue:39,111` | `if (!val) return '—'; return new Date(val).toLocaleString();` | method; `{{ formatDate(item.date) }}` |
| `shortDate` | `Visits.vue:75,91` | `if (!val) return '—'; return new Date(val).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });` | method; `{{ shortDate(item.date) }}` |

- No name collisions (`formatDate` also exists in `AdminUsers.vue` / `Rsakeys.vue` as separate components). Methods, not computed: arguments vary per row. Delete the four `filters:` blocks.
- Unit harnesses pass `filters: def.filters` (7 files; becomes `undefined`, harmless) and stub `moment`. **Edit required:** `tests/unit/milestone-v116.cjs:143` (`filters: { fromNow: v => (v ? String(v) : '—') }` becomes a method stub) and `:435` (`mutate('<td>{{ build.date | fromNow }}</td>', '<td tabindex="0">{{ build.date | fromNow }}</td>')` becomes `{{ fromNow(build.date) }}`). Record this edit: Phase 4's "no `.cjs` spec edited" criterion must be measured against `vue2-frozen`.
- New `tests/unit/filter-removal.cjs`: no `{{ ... | name }}` pipe syntax in `src/**/*.vue`; for each method `''`, `null`, `undefined` give `'—'`; a fixed ISO date equals the old expression; `fromNow` with the moment stub returns the stub value. `Visits.vue` was edited by the map change (`mapPins`, `openDevice`), so re-read it immediately before editing.

## Q3 - CLEAN-03: baseline tag and freeze

### Tag (first; read-only)
```bash
cd services/console
git diff --stat ff1c41c HEAD -- vue src     # must list ONLY package.json, scripts/check-bundle-symbols.cjs, scripts/ci-image-run.sh
git tag -a vue2-baseline ff1c41c -m "Vue 2.6 console, production state before the v2.0 Vue 3.5 migration (parent pin 83438ae7, console ff1c41c, vue/package.json 2.2.0)"
git push origin vue2-baseline               # separate Bash call from any commit (AGENTS.md)
```
- Target `ff1c41c` = what parent `origin/thinx-staging` `83438ae7` pins and deploys [VERIFIED, D1]. `v1.999` is **335** commits behind HEAD (`git describe` prints `v1.999-335-gf526174`) and is not an anchor. Name `vue2-baseline`, not `v2.x` (`vue/package.json` is already `2.2.0`).
- Tags are annotated (`-a`); commits are GPG-signed with pinentry loopback (memory `gpg-signing-loopback`: unlock with `--pinentry-mode ask`, never disable signing); `-s` only if the agent is unlocked.
- Optional: record the running image digest in `01-SPIKES.md` (operator, read-only `docker service inspect`) because a git tag does not preserve the image [ASSUMED: operator has this access].

### Security-only gate a single maintainer can keep
No `.github/` and no `CODEOWNERS` in the console repo [VERIFIED: ls]; `.husky/` contains only `commit-msg` (commitlint) [VERIFIED]. So make the rule mechanical:
1. Tag `vue2-frozen` on the last Phase 1 commit.
2. `scripts/check-vue2-freeze.cjs` (zero deps): `git log --format=%H%x00%B vue2-frozen..HEAD -- vue ':!vue/next'`; every commit in scope needs a trailer `Vue2-Freeze: security|rollback|parity-fix <reason>`, else exit 1; if the tag is unresolvable print a warning and exit 0 unless `--strict`.
3. Wire in: `.husky/pre-push` (strict; installed by `vue/package.json` `"prepare": "cd .. && npx husky install"`) and the end of the `test:unit` chain (non-strict). The parent job `test-vue-console` runs exactly `yarn install --frozen-lockfile`, `LC_ALL=C yarn test:unit`, `LC_ALL=C node ../src/test/deploykey.cjs`, `LC_ALL=C node ../src/test/legacy-close-out.cjs`, `yarn build:perf`, `yarn test:ci` [VERIFIED: parent `.circleci/config.yml:270-289`], so no parent change is needed.
4. `vue/FREEZE.md`: policy, the three trailers, "land the same fix in `vue/next` the same day", review checklist.
5. Each later phase's verifier runs `git diff --stat vue2-frozen..HEAD -- vue ':!vue/next'`.

## Q4 - Spikes

Spike code is throwaway: run in the scratchpad / `mktemp -d`, `--ignore-scripts`, commit only `01-SPIKES.md` (+ small logs). Use obviously fake secrets; a 32+ hex dummy Rollbar token may trip the repo's gitleaks hook if committed, so keep it in scratch or quote it as `<32-hex-dummy>`.

### SPIKE-01 - bootstrap-vue-next 1.2.4 (tarball re-read this session)

| Question | Finding |
|----------|---------|
| Kebab `<b-*>` tags | `unplugin-vue-components@32.1.0` pascal-cases the tag (`const name = pascalCase(rawName);`) before calling the resolver [VERIFIED first pass, `dist/src-S1kwY0Q8.mjs:263,286,509`]. **40 distinct `<b-*>` tags** in `vue/src` today (recounted: 416 tag occurrences excluding the dead files; `b-card` 20, `b-col` 9, `b-row` 6 grew with the map card): 38 resolve, the 2 that do not exist are `b-input-group-append` (5) and `b-input-group-prepend` (1) (Bootstrap 5 removed them). `ls dist/components` shows `BInputGroup` and no append/prepend [VERIFIED]. **No PascalCase codemod needed for tag names**; confirm with the real build. |
| Components present | `BFormTags`, `BFormFile`, `BCollapse`, `BNavItemDropdown`, `BDropdownItem`, `BDropdownItemButton`, `BDropdownDivider`, `BNavForm`, `BInput`; directive `vBTooltip` (7 uses); composables `useModal`, `useToast`, etc. |
| `useModal` outside `setup()` | `dist/src/composables/useModal/index.mjs:8`: `if (!orchestratorRegistry) throw Error("useModal() must be called within setup(), and BApp, useRegistry or plugin must be installed/provided.");` [VERIFIED this session]. Vue 3.5.45 `inject()` resolves `currentApp` provides, so `app.runWithContext(() => useModal())` works **if the registry is provided at app level**: `app.use(createBootstrap())` does that; `<BApp>` alone provides a component-level one [VERIFIED first pass]. **Use `app.use(createBootstrap())` AND render `<BApp>`**; `create()` still needs BApp mounted. |
| id-based show/hide | `dist/composables/useModal/index.d.mts:6-7`: `show: (id?: ControllerKey) => void;` and `hide: (trigger?: string, id?: ControllerKey) => void;` [VERIFIED this session]. **Trap:** `$bvModal.hide('x')` is not `useModal().hide('x')`; port as `hide(undefined, 'x')`. Repo counts: `$bvModal` 41 refs; `show` 14, `hide` 17, `msgBoxConfirm` 10 [VERIFIED: git grep]. |
| Confirm result | `BvTriggerableEvent.ok`: true only on explicit OK; Esc/backdrop/close give `null`; treat only `ok === true` as confirmed; `destroy()` in `finally` (no auto-dispose under `runWithContext`) [VERIFIED first pass]. |
| Alerts / tabs | `grep -c dismissed dist/components/BAlert/BAlert.vue.d.mts` = 0 [VERIFIED this session]: no `@dismissed`, the 18 sites (11 files) need the wrapper. `BTabs`: `"update:modelValue": (value: string \| undefined) => any;` and `"update:index": (value: number) => any;`. `BTab` has `titleLinkAttrs: Readonly<...AttrsValue>;`. |
| Dropdown toggle attrs | `BDropdown` has `toggleAttrs` (`BDropdown.vue.d.mts:78`) and `toggleClass`; BV2's `b-nav-item-dropdown` has only `toggleClass` (D7). |
| Peers | `{"@floating-ui/vue":"*","@internationalized/date":"*","@vueuse/core":"*","@vueuse/integrations":"*","bootstrap":"^5.3.0","focus-trap":"*","reka-ui":"*","vue":"^3.5.13","vue-router":"*"}`; no install hooks in `scripts` [VERIFIED]. |

**Spike build (scratch Vite app, about half a day):** (1) `vue@3.5.45 vite@8.3.7 @vitejs/plugin-vue@6.0.10 unplugin-vue-components@32.1.0 bootstrap-vue-next@1.2.4 bootstrap@5.3.8 vue-router@4.6.4`, `Components({ resolvers: [BootstrapVueNextResolver()] })`, `app.use(createBootstrap()); app.use(router)`, root renders `<BApp><RouterView/></BApp>`. (2) A template with the app's kebab tags exactly as used, plus the two removed tags to record the failure mode. (3) `src/confirm.js` calling `app.runWithContext(() => useModal())` once and `create({...}).show()` per call (`focus: 'cancel'`, `lazy`, `unmountLazy`), `ok === true` only, `destroy()` in `finally`. (4) A `beforeRouteLeave`/guard calling it (the shape of `confirmLeave(vm)`, used at `DeviceDetail.vue` and `TransformerEditor.vue`). (5) Cypress 16.3.0 assertions on `data-cy`: leave-guard prompt from the guard; focus on "Keep editing"; Enter keeps the user on the page; Esc, backdrop, X each resolve false and OK true; `hide(undefined, id)` hides the right modal while `hide(id)` demonstrably does not; two open/close cycles give no duplicate ids; `useToast().create({ body, variant, modelValue: 2000 })` renders and auto-hides; `[Vue warn]` count zero; kebab-tag components render; the two removed tags warn. (6) Run BApp-only (no plugin) once and record that the guard path fails.
**Go / no-go:** GO if all pass with no `[Vue warn]`. Realistic NO-GOs are recorded as wrapper work: "kebab resolution fails" (then PascalCase codemod, about 400 usages) or "`runWithContext` throws" (then root-`setup()` provide + `inject`). Record exact versions and the `hide(trigger, id)` order. Any changed pin is fed back before Phase 2 is planned.

### SPIKE-02 - Rollbar 2.x to 4.x redaction (source re-read this session)
- Unchanged scrub algorithm: `src/scrub.js` builds anchored, case-insensitive, **exact-key** regexes from `scrubFields` (`_getScrubFieldRegexs`, `_getScrubQueryParamRegexs`); `utility.js:843-844` concatenates `scrubFields`; `browser/telemetry.js:106-107`: `this.scrubTelemetryInputs = Boolean(options.scrubTelemetryInputs ?? options.replay?.maskAllInputs,` [VERIFIED: `rollbar@4.2.0` tarball].
- `rollbar@4.2.0`: `type: module`, `exports["."]` = `{"types":"./index.d.ts","node":{"import":"./src/server/rollbar.js","require":"./dist/rollbar.cjs"},"browser":{"import":"./src/browser/rollbar.js","require":"./dist/rollbar.umd.min.js"},"default":"./dist/rollbar.umd.min.js"}`; no `preinstall`/`install`/`postinstall` [VERIFIED]. Vite resolves the `browser` condition; verify by grepping the built bundle for `src/server`.
- Installed Vue 2 stack: `rollbar` 2.26.5 under `vue-rollbar@1.0.0`. Live options are in `main.js:30-62` (token guard `/^[0-9a-f]{32,}$/i`, never length-pinned; 8 `scrubFields`: `'api_key', 'apikey', 'authorization', 'jwt', 'owner_api_key', 'refresh_token', 'session_key', 'token'`; `scrubTelemetryInputs: true`; `payload.environment: process.env.VUE_APP_ENVIRONMENT || process.env.NODE_ENV`; `source_map_enabled: false`) [VERIFIED: file read].

**Spike (Cypress, not Playwright; Playwright is not a repo dependency):** scratch page instantiating Rollbar with the **verbatim** options and a `<32-hex-dummy>` token; Cypress intercepts `POST https://api.rollbar.com/api/1/item/` and asserts none of the sentinels (`token`, `jwt`, `api_key`, nested `token`, a typed `<input>` value, a `?token=` query) appear in `request.body` while `'********'` does and a near-miss key (`access_token_x`) is **not** scrubbed (proves the anchored match). **Mandatory negative control:** same test with `scrubFields: []` and `scrubTelemetryInputs: false` must leak. **Parity control:** run once on `rollbar@2.26.5`. **Run the test on `4.2.0` and `4.2.1`** (D9). Check the bundle for no server entry. The permanent version is built in Phase 7; reuse the sentinels. Go: all pass on the chosen 4.x and the control leaks.

### SPIKE-03 - pinia@4.1.0 + `@vue/devtools-api` under yarn classic (pre-run, peers re-checked)
Pre-run evidence in `thinxcloud/console-build-env:vue` (yarn 1.22.22) and under Node 22.15.1 [VERIFIED first pass, docker]: `yarn add pinia@4.1.0 vue@3.5.45` warns `unmet peer dependency "@vue/devtools-api@^8.2.1"`, `import("pinia")` fails `ERR_MODULE_NOT_FOUND`; adding `@vue/devtools-api@8.2.1` makes ESM import and `require()` work; `yarn install --frozen-lockfile` from a clean `node_modules` exits 0. Re-checked now: `npm view pinia@4.1.0 peerDependencies` = `{"vue":"^3.5.11","typescript":">=5.6.0","@vue/devtools-api":"^8.2.1"}` [VERIFIED]. **Verdict: GO on `pinia@4.1.0` with `@vue/devtools-api@8.2.1` as an explicit dependency**; fallback `pinia@3.0.4` not needed. The `typescript >=5.6.0` peer matters only to `vue/next` (Vue 2 stays on TS 4.5.5; check whether it is marked optional via `peerDependenciesMeta` when installing in Phase 2 [ASSUMED optional]). Re-run once in the real Vue 3 Dockerfile stage in Phase 2.

### SPIKE-04 - Vite env / NODE_ENV / Node / plugin-legacy (pre-run; verdicts stand)
Scratch Vite 8.3.7 in the CI image, Node v22.15.1 [VERIFIED first pass, docker]: with Docker-style `ENV NODE_ENV=development` the bundle shows `PROD=false DEV=true MODE=production`; `NODE_ENV=production vite build` (command only) shows `PROD=true DEV=false`; `VUE_APP_*` from the shell reaches the bundle and assigning `process.env.VUE_APP_*` inside `vite.config.js` works; unprefixed variables do not leak (`LEAK=undefined`), so `envPrefix` stays `VUE_APP_`, never `''`; `@vitejs/plugin-legacy@8.2.4` emits **4 inline scripts** in `dist/index.html` (blocked by the production `script-src` without `'unsafe-inline'`), so ESM-only without `plugin-legacy` is the only CSP-compatible choice. Base image: `thinxcloud/console-build-env:vue` is Node v24.22.3, yarn 1.22.22 [VERIFIED this session: `docker run ... node --version`], `vue/Dockerfile` installs `NODE_VERSION` 22.15 via nvm. Carry to Phase 2: `src/mixins/hostnames.js` has `if (key === 'API' && process.env.NODE_ENV === 'development') {` (`continue;`), which is live in production today because `vue/Dockerfile:47` sets `ENV NODE_ENV=development`; it flips when Phase 2 sets `NODE_ENV=production` on the build command.

**Addendum (new, recommended; same scratch Vite project, about 30 minutes): amCharts 4 under Vite 8.** The live map relies on webpack `IgnorePlugin` (`vue.config.js:43-54`) to drop `pdfmake`/`xlsx`/`canvg` ("drops about 5.5 MiB of never-loaded chunks"). Build `import('@amcharts/amcharts4/core')`, `.../maps`, `.../amcharts4-geodata/worldLow` in the scratch app; record chunk sizes, whether those three export deps are pulled in, the Vite/Rollup mechanism that excludes them, and that `chart.dispose()` still runs under `beforeUnmount`. Output feeds the D12 decision and Phase 2-3 budgets; its absence means the DeviceMap port is unscoped risk [ASSUMED: Vite resolves the lazy imports identically].

### SPIKE-05 - operator sign-off and CSP host identity (re-verified live)
- `d37gvrvc0wt4s1.cloudfront.net/js/v1.9.1/rollbar.min.js` returns `HTTP/1.1 200 OK` (`Content-Type: text/javascript`, `Content-Length: 27494`); the host root page `<title>` is `Rollbar | Error Tracking Tool That Fixes Errors Too`; `cdnjs.cloudflare.com/ajax/libs/rollbar.js/3.1.0/rollbar.min.js` returns `HTTP/2 200` [VERIFIED: curl this session]. They are Rollbar's snippet CDN and cdnjs; the Vue console uses neither (`git grep -n "cloudfront\|cdnjs\|cdn.rollbar" -- vue/src vue/public vue/Dockerfile vue/tests` finds nothing). 
- The live header still lists both hosts and `'unsafe-eval'` in `script-src` [VERIFIED: `curl -sI https://console.thinx.cloud/`, `content-security-policy: ... https://d37gvrvc0wt4s1.cloudfront.net https://cdnjs.cloudflare.com 'unsafe-eval'`]; `src/default.conf:23` and `vue/default.conf:28` carry both; `CHANGELOG.md:27` says "Legacy CSP swaps `d37gvrvc0wt4s1.cloudfront.net` and `cdnjs.cloudflare.com` for `cdn.rollbar.com`": still a discrepancy to show the operator. **Phase 1 changes no CSP.**
- **Packet contents (changed):** the 9-path delete list; the **4** dependency removals; the `main.js` edits; the keep list **including the live amCharts 4 map and `d3-color` pin**; optional extra orphans; hosts + discrepancy; D12 (map has no Vue 3 requirement; library choice; stale requirement text); D13 (12 local commits ride the first push). Record approver, date and chosen options in `01-SPIKES.md`. Nothing in CLEAN-01 starts without it.

## Q5 - TEST-01: Cypress 16 on Vue 2, `data-cy` only

### `cypress.json` to `cypress.config.js` (current keys, verbatim) [VERIFIED: file read]
`baseUrl: "http://localhost:3000"`, `defaultCommandTimeout: 10000`, `execTimeout: 60000`, `taskTimeout: 60000`, `pageLoadTimeout: 60000`, `requestTimeout: 10000`, `responseTimeout: 30000`, `slowTestThreshold: 10000`, `chromeWebSecurity: false`, `blockHosts: ["fonts.googleapis.com", "fonts.gstatic.com", "*.gvt1.com"]`, plus a `component` block (no component tests exist).

```js
// vue/cypress.config.js
const { defineConfig } = require('cypress');
module.exports = defineConfig({
  defaultCommandTimeout: 10000,
  taskTimeout: 60000,
  pageLoadTimeout: 60000,
  requestTimeout: 10000,
  responseTimeout: 30000,
  slowTestThreshold: 10000,
  chromeWebSecurity: false,
  blockHosts: ['fonts.googleapis.com', 'fonts.gstatic.com', '*.gvt1.com'],   // config only; setting it at test time now throws
  e2e: {
    baseUrl: 'http://localhost:3000',
    specPattern: 'cypress/integration/**/*.spec.js',
    supportFile: 'cypress/support/e2e.js',
    testIsolation: true,
    setupNodeEvents(on, config) {
      // CYPRESS_* feed `env` only; publish PUBLIC booleans to `expose` for sync skip gates.
      // Documented pattern: copy from config.env into config.expose, return config.
      config.expose = Object.assign({}, config.expose, {
        LIVE_LOGIN: String(config.env.LIVE_LOGIN) === '1',
        HAS_LOGIN_CREDS: !!(config.env.THINX_TEST_USER || config.env.LOGIN_USERNAME),
        HAS_ADMIN_CREDS: !!(config.env.ADMIN_USER && config.env.ADMIN_PASS),
      });
      return config;
    },
  },
});
```
Steps: delete `cypress.json`; delete `cypress/plugins/` (its `task` map is empty); **drop `execTimeout`** (removed in 16, "Removed, along with `execTimeout`") and the `component` block; `video` is already off in `cy:test:ci`; keep `cypress/tsconfig.json` `"types": ["cypress"]` only if useful, since no TS remains. Mechanism per [CITED: docs.cypress.io/app/references/migration-guide].

### TypeScript (D5): convert, do not bump
`cypress/support/index.ts` -> `e2e.js` (three `import` lines: `./commands`, `./session`, `./api-stubs`, plus the vue-warn import), `cypress/support/commands.ts` -> `commands.js`. They contain no type syntax, so a rename is lossless. `session.js`, `api-stubs.js`, `credentials.js` are already JS. Keep `typescript ~4.5.5` for the vue-cli toolchain.

### `testIsolation`
Default `true` since Cypress 12; set it explicitly so it is greppable. Risk **low** [VERIFIED: grep]: only `beforeEach` hooks, no `before()`/`after()`, no `cy.session`, every spec re-visits through `cy.visitApp(...)` with per-test `cy.stubThinxApi()`. The live-API login path is opt-in and skipped in CI.

### `Cypress.env()` removal: rewrite plan (sites re-verified)
`credentials.js:23` (`Cypress.env(envName)`), `credentials.js:48` (`String(Cypress.env('LIVE_LOGIN')) === '1'`), `commands.ts:97-98` (`Cypress.env('ADMIN_USER')` / `('ADMIN_PASS')`), `admin.spec.js:10-11`; `commands.ts:90,95` and `credentials.js:10` only mention it in comments (update the text). `Cypress.config('baseUrl')` (`oauth-return.spec.js:36`) is unaffected. Rules [CITED]: `cy.env([...])` is async, read-only, 4000 ms default timeout, logs key names only, and "assert on a derived boolean"; `Cypress.expose()` is synchronous and for non-sensitive values. So: skip gates read `Cypress.expose('HAS_ADMIN_CREDS')` etc. (D6); `cy.login()` / `cy.loginAsAdmin()` read the real secrets with `cy.env([...])` inside the chain. Never put a password in `expose`.

### Other Cypress 15/16 items checked against the repo [VERIFIED: git grep]
`cy.exec`, `.end()`, `getCookie*`, `getAll*Storage`, `SelectorPlayground`, 3-argument `cy.stub(obj,name,fn)`: none used. `keystrokeDelay` default 10 -> 0 (33 `.type(` sites; watch debounced inputs such as build-log search on the first run). The CI image has no Chrome/Chromium/Firefox (`command -v` for all returned nothing), so Phase 1 stays on **Electron**, which Cypress 16 deprecates as a test browser but still runs [CITED]; the new native-network path applies only to Chrome/Edge, so `cy.intercept` behaviour is unchanged.

### Version picks
- **cypress `16.3.0`**. Local runs: Node 22.15.0 or 24.15.0 from nvm, or the CI image (Node 24.22.3). Local default Node is v25.1.0 (rejected by Cypress 16).
- **eslint-plugin-cypress**: do not bump in Phase 1 (peer `eslint >=10` for 7.x). `7.0.5` for `vue/next` in Phase 2.

### Selector hardening: framework selectors in the specs (recounted on the current tree)
Existing hooks: **170 distinct** `data-cy` values (178 attribute occurrences) in `vue/src` [VERIFIED]; new ones from the map: `dashboard-device-map`, `device-map-empty`, `device-map`, `device-map-error`, `device-rssi`. Add hooks in the Vue 2 templates (test-prep edits allowed by the roadmap hard constraints).

| Selector in specs | Count (lines) | Replacement |
|-------------------|---------------|-------------|
| `custom-control` (`.custom-control-label`) | 11 (`devices.spec.js:152,153`; `device-detail.spec.js:56,70,159`; `profile.spec.js:83`; `history.spec.js:78,261,264`) | Select the **input** (`input[data-cy=..]`, `.check({force:true})`/`.uncheck()`); single checkboxes: `data-cy` on `<b-form-checkbox>` already reaches the `<input>` (`computedAttrs`, D8); groups (`flag-filter`, `transformer-checkboxes`, push-config): scope by the group `data-cy` and match `input[value=..]` (D8: BV2 sets `domProps.value`). |
| `.nav-tabs`, `.nav-link` | 18 / 17 (`history.spec.js` 21 lines, `profile.spec.js` 11, `build-log-search.spec.js:22`) | `data-cy=tab-audit-log`, `tab-build-log`, `tab-profile`, `tab-notifications`, `tab-avatar`, `tab-account`, `tab-admin` via `:title-link-attributes="{ 'data-cy': '...' }"` (BV2 `tab.js:36` `titleLinkAttributes: makeProp(PROP_TYPE_OBJECT)`; bootstrap-vue-next `title-link-attrs`, a later codemod item). "Admin tab hidden" becomes `[data-cy=tab-admin]` `should('not.exist')`. |
| `.tab-pane` (`.tab-pane.active`, the roadmap's `b-pane`) | 8 | Wrapper `data-cy=pane-audit` / `pane-build` inside each `<b-tab>`; never `.active`. |
| `.modal-footer` / `.modal-body` + `.btn-*` | 9 + 3 (`devices.spec.js:104,123,135,154`; `profile.spec.js:103,108`; `rsakeys.spec.js:48-62`; `build-log-search.spec.js:78,81`) | Declarative `<b-modal>` (`#transfer-modal`, `#push-config-modal`, `BuildLogDialog`): explicit `<b-button data-cy="transfer-ok">` in the `modal-footer` slot. `$bvModal.msgBoxConfirm` (10): shared `utils/confirmDialog.js` passing `id: 'confirm-dialog'` and VNode `okTitle`/`cancelTitle` carrying `data-cy="confirm-ok"` / `confirm-cancel` (D8); support helpers `cy.confirmOk()` / `cy.confirmCancel()` target only those. Phase 3's `useConfirm()` emits the same hooks. |
| `.alert-success` / `.alert-danger` | 12 | `data-cy=alert-success` / `alert-danger` on `b-alert` (attrs fall through), or existing per-card hooks. |
| `.table.table-striped`, `table.table`, `.table tbody tr`, `.table-danger` | 11 | `data-cy=users-table`, `devices-table`, `repos-table`; `data-cy=audit-row` + `data-flag` instead of the contextual class. |
| `.dropdown-toggle` | 1 (`profile.spec.js:115`) | **Corrected (D7):** `toggle-class="settings-dropdown-toggle"` (app-owned class) on the `b-nav-item-dropdown` at `Header.vue:39`; add to the selector-guard allow-list with a comment. |
| `.card` | 0 now | (the first pass counted 2; no longer present) |
| `.page-title`, `.page-top-line h1` | 18 | App/theme class, survives; add `data-cy=page-title` in the shared header to remove the last non-hook dependency. |
| `btn-*` variant assertions | 13 | Prefer state attributes (`aria-pressed` exists on `platform-pill-*`); `btn-*` names are identical in Bootstrap 5, so leave and note for the Phase 3 wrapper owner. |
| `[role=img]`, `svg` in `device-map.spec.js` | 4 | ARIA/structural inside the amCharts container; acceptable, but keep it out of the selector guard's banned list. |

Because CLEAN-02 edits the same templates, do hardening **after** CLEAN-02 on `History.vue`, `Devices.vue`, `DeviceDetail.vue`.

## Q6 - Warning gate and construct gate (TEST-03 groundwork)

### Fail-on-`[Vue warn]` Cypress hook
- Vue 2 dev build reports through `console.error("[Vue warn]: ...")`; Vue 3 through `console.warn`. Wrap **both**. Cypress runs against `yarn serve` (dev mode), so warnings exist; production strips them.
- Accumulate in a module-level array (not on `win`), since `testIsolation` and reloads recreate `win`.

```js
// cypress/support/vue-warn.js  (imported from e2e.js)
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
  if (Cypress.expose('FAIL_ON_VUE_WARN') === false) return;     // report-only baseline mode
  expect(warnings.slice(), 'Vue warnings during "' + this.currentTest.title + '"').to.deep.equal([]);
});
Cypress.Commands.add('vueWarnings', () => cy.wrap(warnings.slice(), { log: false }));
```
- **Caveats:** (1) a failing `afterEach` makes Mocha skip the rest of that suite: baseline in report-only mode first, then enforce. (2) **Seven** specs replace `win.console.error` with `cy.stub(...)` (D11); a stub installed after the wrapper replaces it and blinds the gate for Vue 2. Switch those seven to `cy.spy(win.console, 'error').as('consoleError')` (calls through, `not.have.been.called` still works), which is order-independent; the order of `onBeforeLoad` vs `window:before:load` is unverified [ASSUMED], so the first run must include a seeded warning inside one of those seven specs. (3) The unit harness already asserts `warnings: []` on rendered pages, so the baseline should be clean.
- **Seeded-violation proof:** `cypress/integration/_gate-selftest.spec.js` calls `cy.window().then((w) => w.console.error('[Vue warn]: seeded'))`, asserts `cy.vueWarnings()` returns exactly that one entry, then clears it; plus the node self-test below. A gate that cannot fail proves nothing.

### Construct inventory (read-only, re-run this session on HEAD; 77 files scanned, 0 parse errors)
Command (installed tools, no config file) [VERIFIED: ran]:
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

| Rule | Hits now | Locations | After CLEAN-01/02 |
|------|----------|-----------|-------------------|
| `vue/no-deprecated-destroyed-lifecycle` | **4** | `BuildLogDialog.vue:60`, `DeviceMap.vue:58` (new), `ImpersonationBanner.vue:28`, `DeviceDetail.vue:513` | 4 (all live) |
| `vue/no-deprecated-slot-attribute` | 9 | `Header.vue:6,17,46`; `Login.vue:30,46`; `PasswordReset.vue:15,51,66`; `Calendar.vue:4` | 8 |
| `vue/no-deprecated-filter` | 8 | Q2 | 0 |
| `vue/no-deprecated-dollar-listeners-api` | 5 (3 lines) | `Widget.vue:127,151,152` | 5 |
| `vue/no-deprecated-slot-scope-attribute` | 1 | `Calendar.vue:4` | 0 |
| `-v-bind-sync`, `-v-on-native-modifier`, `-events-api`, `-dollar-scopedslots-api` | 0 | (`.sync` count is 0) | 0 |

Not rule-covered, grep [VERIFIED]: `@dismissed` **18** in 11 files (`AdminUsers` 2, `Apikeys` 1, `Channels` 1, `DeviceDetail` 4, `Devices` 2, `Enviros` 1, `Profile` 3, `Repositories` 1, `Rsakeys` 1, `TransformerEditor` 1, `Transformers` 1); `Vue.set` at `List.vue:74`, `Notifications.vue:85,92`; `this.$api.$delete(...)` is the app's own API method and **must not** be flagged. `vue/require-explicit-emits` (plugin 10 run in the first pass): 4 hits, `IconButton.vue:29`, `List.vue:75,87`, `Widget.vue:163`.

### CI grep gate (`scripts/check-vue2-constructs.cjs`, zero dependencies)
- Roots: `--root src` (report mode; expected non-zero on Vue 2) and default `next/src` (enforce; "no Vue 3 tree yet" notice, exit 0 until Phase 2). Scans `*.vue`, `*.js`.
- Patterns (comment-stripped, anchored to avoid the `$api.$delete` false positive): `(^|\s)filters\s*:`; mustache pipe `\{\{[^}]*[^|\s}]\s*\|\s*[A-Za-z_$]`; `\bbeforeDestroy\b|\bdestroyed\s*\(`; `\$listeners|\$scopedSlots`; `\.sync\s*=`; `(^|\s)slot\s*=\s*["']|slot-scope`; `\bVue\.(set|delete)\(|this\.\$(set|delete)\(`; `@dismissed|v-on:dismissed`; `this\.\$(on|off|once)\(`; `\.native\b`.
- **Self-test (the "demonstrably fails" criterion):** `scripts/fixtures/vue2-constructs-seed.vue` carries one instance of each pattern; `--selftest` asserts the fixture scan exits 1 **and** names every pattern, and a clean fixture exits 0. Chain `node scripts/check-vue2-constructs.cjs --selftest` into `test:unit`.

## Q7 - Suggested internal ordering

| Order | Step | Notes |
|-------|------|-------|
| 0 | Baseline in the CI image: `yarn install --frozen-lockfile`, `yarn test:unit`, `yarn build:perf`, `yarn test:ci` on Cypress 9 | Done this session on HEAD (see Baseline); plan 01-01 should re-record it into `01-BASELINE.md` |
| 1 | **CLEAN-03 tag `vue2-baseline` on `ff1c41c`** | Before any edit; read-only |
| 2 | SPIKE-05 operator packet (D12, D13 included) | Blocks CLEAN-01 only |
| 2' | SPIKE-01..04 (+ addendum) in scratch dirs | Independent; run parallel to repo steps |
| 3 | CLEAN-01 | Serialize with step 5 (both rewrite `package.json`/`yarn.lock`) |
| 4 | CLEAN-02 | Different files from step 3 |
| 5 | TEST-01a: `yarn add -D cypress@16.3.0 --exact`, config, env rewrite, `.ts` -> `.js`, first green run in CI image | |
| 6 | TEST-01b..e: hooks + spec rewrites (after step 4) | Same three templates as CLEAN-02 |
| 7 | Gates: `vue-warn.js` (report-only then enforce), construct gate + selftest | After 5 |
| 8 | Freeze guard, `FREEZE.md`, `.husky/pre-push`, tag `vue2-frozen` | Last commit |
| 9 | Ship (Vue 2 only): push console `thinx-staging`; bump parent pin; push parent `thinx-staging` (separate commit and push calls); D4 symbol proof | Production deploy; first push carries D13 commits |

## Common Pitfalls

### P1: `useModal().hide('x')` hides the wrong modal
`hide(trigger?, id?)`. Port `$bvModal.hide(id)` as `hide(undefined, id)`; spike assertion covers it.

### P2: Removing `main.js` registrations half-way
Deleting `layout.js` without `Vue.mixin(layoutMixin)` (or the reverse) breaks the build; removing `v-calendar` without its import breaks it. One commit: files, imports, registrations, `yarn remove`.

### P3: `yarn remove` without a lockfile commit
The Docker stage and CI run `yarn install --frozen-lockfile`; a stale `yarn.lock` fails the **production** image build.

### P4: A gate that cannot fail
Ship the seeded fixture self-test and the Rollbar negative control.

### P5: `$api.$delete` false positive
Anchor to `this\.\$delete\(` / `Vue\.delete`.

### P6: Cypress 16 on the wrong Node
Node 25 and 20 are unsupported; use nvm 22.15.0/24.15.0 or the CI image.

### P7: `afterEach` failure skips the rest of a suite
Report-only baseline first, then enforce.

### P8: Secrets in committed spike evidence
Use `<32-hex-dummy>`; gitleaks runs on staged changes.

### P9 (new): Removing amCharts "because the roadmap says amCharts4 is dead"
`REQUIREMENTS.md:14` still names "amCharts4 `Map`". Only `pages/Visits/components/Map/Map.vue` is dead. `yarn remove @amcharts/amcharts4*` breaks `DeviceMap.vue`, `device-geo.cjs` and `device-map.spec.js`. The guard must assert presence.

### P10 (new): A gate that counts `beforeDestroy` as a failure on the frozen tree
`DeviceMap.vue:58` is live and `device-geo.cjs:189` pins its exact text. The construct gate runs in **report** mode on `src` (enforce only on `next/src`); do not "fix" `beforeDestroy` in the frozen tree (a `.cjs` spec would have to change too). The Vue 3 port renames it in Phase 5/6 and must update/port that assertion (TEST-02).

### P11 (new): Pushing carries unrelated commits
The first Phase 1 push to `thinx-staging` also publishes the 12 local docs/tooling commits (D13), including `632fc51` (Dockerfiles under `vue-dev/` and `dev/`).

## Code Examples

Q3 (tag), Q5 (`cypress.config.js`), Q6 (warn hook), SPIKE-01 (`confirm.js` shape), SPIKE-02 (payload test) above. The dead-code guard core (updated, amCharts asserted present):

```js
// tests/unit/dead-code-guard.cjs  (chain into test:unit)
const assert = require('assert'); const fs = require('fs'); const path = require('path');
const root = path.resolve(__dirname, '../..');
const gone = ['src/pages/Visits/components/Map/Map.vue', 'src/pages/Visits/components/Map/Map.scss', 'src/pages/Visits/components/Map/mock.js',
  'src/pages/Visits/components/Calendar/Calendar.vue', 'src/pages/Visits/components/Calendar/Calendar.scss',
  'src/pages/Visits/components/AreaChart/AreaChart.vue', 'src/components/Sparklines/Sparklines.vue', 'src/components/Sparklines/Sparklines.scss', 'src/mixins/layout.js'];
gone.forEach((p) => assert(!fs.existsSync(path.join(root, p)), p + ' must stay deleted'));
const pkg = require('../../package.json'); const deps = pkg.dependencies || {};
['animated-number-vue', 'apexcharts', 'vue-apexcharts', 'v-calendar'].forEach((d) => assert(!deps[d], d + ' must not return'));
['@amcharts/amcharts4', '@amcharts/amcharts4-geodata'].forEach((d) => assert(deps[d], d + ' is LIVE (DeviceMap) and must stay'));
const lock = fs.readFileSync(path.join(root, 'yarn.lock'), 'utf8');
['animated-number-vue', 'apexcharts', 'vue-apexcharts', 'v-calendar'].forEach((d) => assert(!new RegExp('^"?' + d + '@', 'm').test(lock), d + ' must not be in yarn.lock'));
const main = fs.readFileSync(path.join(root, 'src/main.js'), 'utf8');
assert(!/VCalendar|VueApexCharts|layoutMixin|apexchart/.test(main), 'main.js must not register the removed libraries');
['src/pages/Visits/Visits.vue', 'src/pages/Visits/components/CheckinsTimeline/CheckinsTimeline.vue', 'src/components/DeviceMap/DeviceMap.vue', 'src/utils/deviceGeo.js']
  .forEach((p) => assert(fs.existsSync(path.join(root, p)), p + ' is live and must exist'));
console.log('dead-code-guard: all ok');
```

## State of the Art

| Old | Current | Impact |
|-----|---------|--------|
| `cypress.json`, `integration/`, `plugins/index` | `cypress.config.js` `e2e`, `setupNodeEvents`, `specPattern` | Q5 |
| `Cypress.env()` | `cy.env()` (secrets) / `Cypress.expose()` (public) | Required by 16.0 |
| Cypress TS 4.x | Cypress 15+ needs TS 5.x+ | D5: convert the 3 support files to JS |
| `$bvModal.msgBoxConfirm` | `useModal().create(...).show()` returning `event.ok` | SPIKE-01, Phase 3 |
| vue-moment / filters | methods now, dayjs `relativeTime` in Phase 5 | Q2 |

**Deprecated/outdated here:** `eslint-plugin-cypress` 2.x (works on ESLint 8, unmaintained); Electron as a Cypress test browser (deprecated in 16, still works).

## Runtime State Inventory

(This phase deletes code and rewrites template syntax; no string is renamed in runtime systems.)

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | None: deleted components render no persisted data; no datastore key contains the removed names | None |
| Live service config | The gluster CSP file carries `d37gvrvc0wt4s1.cloudfront.net` and `cdnjs.cloudflare.com` and `'unsafe-eval'`; intentionally unchanged | None in Phase 1 (record in SPIKE-05) |
| OS-registered state | None for the console; `~/Library/Caches/Cypress` holds binary `9.7.0` | Cypress 16.3.0 binary downloads on first install (postinstall) |
| Secrets/env vars | CI/Dockerfile ARG/ENV names unchanged. `CYPRESS_*` live-login/admin vars now feed `cy.env()` / `config.expose` booleans | Update comments in `credentials.js`/`commands.js` that say "auto-promoted to `Cypress.env`" |
| Build artifacts | `vue/dist/` (replaced by the baseline run), `vue/node_modules` still contain the 4 removed packages until `yarn install`; `cypress/results` | `rm -rf dist` before the verification build; `yarn install --frozen-lockfile` after `yarn remove` |

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node (local default) | unit tests, scripts | yes | v25.1.0 | fine for `.cjs` unit tests (passed) |
| Node 22/24 for Cypress 16 | TEST-01, SPIKE-02 | **yes via nvm** | `v22.15.0`, `v24.15.0` in `~/.nvm/versions/node` (first pass said "no", wrong) | CI image Node 24.22.3 |
| Docker | pre-runs, CI-image runs | yes | 29.9.3 | n/a |
| `thinxcloud/console-build-env:vue` | spikes, CI parity | yes (local) | Node 24.22.3, yarn 1.22.22, **no Chrome/Chromium/Firefox** | Electron only |
| yarn classic | install | yes | 1.22.22 | n/a |
| Playwright | `test:csp:browser` | no (not in `package.json`) | n/a | use Cypress for SPIKE-02 |
| Network (npm, docs, cloudfront, cdnjs, console.thinx.cloud) | spikes, symbol proof | yes | n/a | n/a |

**Blocking:** none.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Plain-Node `.cjs` scripts (17 chained in `test:unit` incl. `device-geo.cjs` and the bundle-checker `--selftest`); Cypress 9.7.0 now, **16.3.0** after TEST-01 |
| Config file | `cypress.json` now, `cypress.config.js` after TEST-01 |
| Quick run command | `cd services/console/vue && LC_ALL=C yarn test:unit` (about 22 s locally) |
| Full suite command | `bash vue/scripts/ci-image-run.sh 'yarn test:unit; yarn build:perf; yarn test:ci'` (mirrors the parent `test-vue-console` job) |

### Phase Requirements to Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| CLEAN-01 | 9 paths gone, 4 deps gone, amCharts present, `main.js` clean, live files present, build passes | unit + build | `node tests/unit/dead-code-guard.cjs && yarn build:perf`; post-deploy `node scripts/check-bundle-symbols.cjs --url https://console.thinx.cloud --absent apexcharts,ApexCharts,vc-container,v-calendar --present amcharts,worldLow,device-map` | Wave 0 |
| CLEAN-02 | No pipe filters; replacement text identical | unit | `node tests/unit/filter-removal.cjs` + `device-list-parity.cjs` | Wave 0 / exists |
| CLEAN-03 | Tag exists on `ff1c41c`; later commits trailered | script | `git rev-parse 'vue2-baseline^{commit}'` equals `ff1c41c...` and `node scripts/check-vue2-freeze.cjs --strict` | Wave 0 |
| SPIKE-01..05 | Verdicts with evidence | manual doc review | artefact `01-SPIKES.md` | Wave 0 |
| TEST-01 | Specs green on Vue 2 under Cypress 16, `data-cy` only | e2e | `yarn test:ci`; `grep -nE "custom-control|nav-tabs|nav-link|tab-pane|modal-footer|modal-body|\.btn-(danger|warning|info|secondary)" cypress/integration` must be empty (allow-list `settings-dropdown-toggle`) | existing + hooks Wave 0 |
| TEST-03 groundwork | Seeded `[Vue warn]` and seeded construct both fail | e2e + unit | `yarn cy:test --spec cypress/integration/_gate-selftest.spec.js`; `node scripts/check-vue2-constructs.cjs --selftest` | Wave 0 |

### Sampling Rate
- **Per task commit:** `LC_ALL=C yarn test:unit` (+ the touched spec only for Cypress).
- **Per wave merge:** full suite in the CI image.
- **Phase gate:** full suite green on the final commit, then the symbol proof after deploy, before `/gsd-verify-work`.

### Wave 0 Gaps
- [ ] `tests/unit/dead-code-guard.cjs`, `tests/unit/filter-removal.cjs`
- [ ] `cypress.config.js`, `cypress/support/{e2e,commands}.js`, `cypress/support/vue-warn.js`, `_gate-selftest.spec.js`
- [ ] `scripts/check-vue2-constructs.cjs` (+ fixture), `scripts/check-vue2-freeze.cjs`, `.husky/pre-push`, `vue/FREEZE.md`
- [ ] `yarn add -D cypress@16.3.0 --exact`
- [ ] `01-SPIKES.md`

## Security Domain

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V7 Error handling & logging (sensitive data in telemetry) | yes (SPIKE-02) | Rollbar `scrubFields` + `scrubTelemetryInputs`, proven by payload test with negative control |
| V14 Configuration / dependency hygiene | yes (CLEAN-01, spikes) | Remove 4 unused deps, `--ignore-scripts` for scratch installs, tracked lockfile |
| V14.4 HTTP security headers / CSP | observe only | **No CSP change**; 4-file lockstep untouched. The live map adds no host (`DeviceMap.vue:10-12`) |
| V5 Input validation | observe | DeviceMap tooltips are plain text from pre-escaped pins (`DeviceMap.vue:89-92`); `device-geo.cjs` asserts no `tooltipHTML|innerHTML|v-html` |
| V2/V3 auth, V6 crypto | no | not touched |

### Known Threat Patterns
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Secrets in Rollbar payloads | Information disclosure | Redaction test with sentinels + negative control |
| Supply chain via spike installs (postinstall) | Tampering | scratch dirs, `--ignore-scripts`, exact pins; cypress `postinstall` reviewed |
| Dummy secret committed in evidence | Information disclosure | placeholders only; gitleaks hook |
| Freeze bypass / tag moved | Tampering | annotated tags, never force-push tags, guard checks trailers |
| Weakening CSP via `plugin-legacy` | Elevation | rejected (4 inline scripts proven) |
| Deleting live code under a stale list | Denial of service | D2/P9: dead-code guard asserts amCharts present; fresh `git grep` is the pre-delete gate |

## Project Constraints (from AGENTS.md; no `CLAUDE.md` in `services/console`)
- A push to `thinx-staging` **is** the production deploy; Phase 1 ships Vue 2 to production. Never push to `main`; keep commit and push in **separate** Bash calls (the classifier denies one call that does both).
- Deploy flow: push `services/console` to `thinx-staging`, bump the parent submodule pointer, push the parent to `thinx-staging`. Verify deploys by grepping a symbol in the served bundle (D4).
- CSP: any edit goes to the gluster `default.conf`, `console-default.conf.prod`, `vue/default.conf`, `src/default.conf` together; no per-`location` `add_header`. **Phase 1 edits none.**
- Never log tokens/API keys/request bodies; secrets only at runtime; the console image is public on Docker Hub (no token build args; memory `console-image-publishing`); gitleaks pre-commit applies; commits are GPG-signed (memory `gpg-signing-loopback`: unlock with `--pinentry-mode ask`, never disable signing).
- Subagent prompts must not dump the environment (`env`, `export`, `printenv`); the CI-image runner passes no env/secrets.
- Memory `rollbar-wiring`: classic token is 96 hex, vue 32; never pin token length; CI `ENVIRONMENT` is not `production` (do not "fix" the environment label in SPIKE-02 assertions). Memory `device-map-shipped-vue2`: never `yarn remove` amcharts.
- Pass `--ws <name>` on every gsd call in a workstream; run `dispatch-isolation --force-isolation none` before spawning an executor (AGENTS.md "GSD / Claude workflow").

## Baseline (current tree, HEAD f526174)

| Check | Result |
|-------|--------|
| `LC_ALL=C yarn --silent test:unit` (local, Node 25.1.0) | exit 0, 500 `ok` lines, last lines `device-geo: all checks passed`, `selftest: 24 passed, 0 failed`; no tracked file modified [VERIFIED: run] |
| `yarn build:perf` in `thinxcloud/console-build-env:vue` (Node 24.22.3) | `EXIT build=0`; `JS total:  9.17 MiB raw / 3.23 MiB gzip`, `CSS total: 622.07 KiB raw / 90.77 KiB gzip`; `js/device-map.30142fc2.js` 1048.04 KiB (277.88 KiB gz), `js/chunk-vendors.c5a2e3fe.js` 2202.43 KiB [VERIFIED: run] |
| `yarn test:ci` (Cypress 9.7.0, 17 specs, Electron) in the CI image | `EXIT cypress=0`; `All specs passed!  03:16  100 tests  90 passing  10 skipped` (skips: `admin.spec.js` 4 of 4 and `login.spec.js` 6 of 8, the live-API/admin-credential gates) [VERIFIED: run, ~5 min wall clock for build + Cypress after `yarn install`] |

The 10 skipped tests are exactly the ones gated by `Cypress.env(...)`; after the D6 rewrite the same 10 must still skip with no credentials (compare `100 / 90 / 10`), otherwise the `expose` booleans are wrong. Parity target for Cypress 16 on the cleaned tree: the same totals, 0 failing.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Operator can read the running image digest (rollback anchor) | Q3 | Skip the digest note |
| A2 | Cypress 16 with `typescript 4.5.5` would misbehave or warn (docs say TS >= 5); not run | D5 | None: the plan converts to JS anyway |
| A3 | A click on a `<span data-cy>` VNode inside the BV2 confirm button bubbles to the button | Q5 | Fall back to a `modal-class`-scoped footer selector inside the helper only |
| A4 | `onBeforeLoad` vs `window:before:load` ordering | Q6 | The spy design is order-independent; seeded-warning proof covers it |
| A5 | The submodule checkout in `test-vue-console` has the `vue2-frozen` tag | Q3 | Guard warns and exits 0 (non-strict) |
| A6 | Electron deprecation is warning-only in CI | Q5 | Add Chrome to the build-env image or pin `defaultBrowser` |
| A7 | Rollbar 4.x end-to-end redaction equals 2.x | SPIKE-02 | Source diff says yes; the browser test decides |
| A8 | bootstrap-vue-next `modelValue: <ms>` toast auto-hide semantics | SPIKE-01 | Spike assertion (f) decides |
| A9 | pinia's `typescript >=5.6.0` peer is optional (`peerDependenciesMeta`) | SPIKE-03 | Pin TS 5.x in `vue/next` only |
| A10 | Vite 8 resolves the lazy amCharts 4 imports like webpack and an exclusion exists for `pdfmake`/`xlsx`/`canvg` | SPIKE-04 addendum | Larger Vue 3 bundle or a different library for the map |

(First-pass A1 `d3-color` is resolved: keep the pin. First-pass A3 `expose` is resolved by docs. A4 TS is replaced by D5. A5 verified. A7 disproved.)

## Open Questions (RESOLVED)

**Disposition (Phase 1 planning, revision pass 1 — each item resolved or deferred below):**
- Q1 (device map / D12) → **operator decision** at the 01-02 SPIKE-05 `checkpoint:decision` (adopts the default: new requirement, Device-Detail map Phase 5 + Dashboard map Phase 6, amCharts 4 via lazy imports; SPIKE-04 addendum in 01-03 is the evidence). Surfaced again at the 01-12 ship checkpoint only as awareness.
- Q2 (extra orphans) → **operator decision** at the 01-02 SPIKE-05 checkpoint (`approve-plus-orphans` option); default is list-only, delete only if approved.
- Q3 (CHANGELOG vs live CSP) → **no Phase 1 action** — recorded in the 01-02 packet; Phase 1 changes no CSP.
- Q4 (Electron vs Chrome) → **settled: stay on Electron** (CI image has no Chrome); encoded in 01-07's precondition/prohibition.
- Q5 (image-level rollback anchor) → **optional operator note** in 01-01 Task 3 (A1): record the running image digest in 01-BASELINE.md if the operator has `docker service inspect`.
- Q6 (tag names) → **settled: `vue2-baseline` / `vue2-frozen`** (used by 01-01 and 01-11).
- Q7 (first push carries 12 local commits / D13) → **operator confirmation** at the 01-12 ship `checkpoint:human-action` (and surfaced in the 01-02 packet).

1. **Device map in the Vue 3 milestone (D12).** What we know: it is live, spec-covered, and absent from every requirement; REQUIREMENTS lists a "device map" as DEFER-07 and amCharts as dead. Unclear: the Vue 3 library and which phase owns it. Recommendation: SPIKE-05 asks the operator; default proposal is a new requirement (Device Detail map in Phase 5, Dashboard map in Phase 6) keeping amCharts 4 via lazy imports, with the SPIKE-04 addendum as evidence.
2. **Extra orphans (F9).** Include `Form`, `NotificationsDemo/*.vue`, `screenHelper.js`, `Visits.scss` in the sign-off? Recommendation: list; delete only if approved.
3. **CHANGELOG vs live CSP discrepancy.** Which is intended for the legacy console? No Phase 1 action.
4. **Electron vs Chrome for Cypress 16.** Recommendation: stay on Electron through the migration.
5. **Image-level rollback anchor** (digest or an extra registry tag). Needs the operator.
6. **Tag names** `vue2-baseline` / `vue2-frozen` (proposed).
7. **Does the first push carry the 12 local commits (D13)?** Operator confirmation at the ship checkpoint.

## Sources

### Primary (HIGH)
- Repository reads/greps this session on HEAD `f526174`: `vue/{package.json,Dockerfile,cypress.json,vue.config.js,perf-budget.json,yarn.lock}`, `vue/src/{main.js,Routes.js,mixins/*,components/DeviceMap/DeviceMap.vue,utils/deviceGeo.js,pages/**}`, `vue/cypress/**`, `vue/tests/**`, `vue/scripts/*`, `.planning/{REQUIREMENTS,STATE,ROADMAP}.md`, `.planning/research/*`, `CHANGELOG.md`, parent `.circleci/config.yml`, `AGENTS.md`.
- Git: parent `git fetch origin thinx-staging` then `ls-tree`; console `rev-parse`, `merge-base`, `diff --stat`.
- `npm view` / `npm pack` (`bootstrap-vue-next@1.2.4`, `rollbar@4.2.0`/`4.2.1`, `pinia@4.1.0`, `cypress@16.3.0`, `@amcharts/amcharts4`), `gsd-tools query package-legitimacy check`.
- Docker: `thinxcloud/console-build-env:vue` (Node 24.22.3, browsers absent), baseline build + Cypress 9 run; ESLint 8.57.1 migration-rule run.
- https://docs.cypress.io/app/references/migration-guide (16.0, `cy.env`, `Cypress.expose`, `expose` config key, `setupNodeEvents`), https://docs.cypress.io/app/tooling/typescript-support (TS 5.x/6.x/7.x, 15.0.0 history row).
- `curl` this session: `console.thinx.cloud` CSP header; cloudfront and cdnjs rollbar URLs.

### Secondary (MEDIUM)
- First-pass scratch evidence for SPIKE-03/04 (docker `vite build` and `yarn` runs, same day), carried, with peers and package contents spot re-checked.

### Tertiary
- None relied on.

## Metadata

**Confidence breakdown:**
- Baseline anchor, deletion/filter/construct facts, spec/selector counts: HIGH (re-derived this session).
- Cypress 16 migration: HIGH for breaking changes and TS requirement (docs read), MEDIUM for first-run mechanics.
- SPIKE-03/04/05: HIGH (executed, same-day carry). SPIKE-01/02: MEDIUM (source read twice; browser runs pending).
- Selector replacement mechanics: HIGH for checkbox/tabs/modal id (source read), MEDIUM for confirm-button click-through.

**Research date:** 2026-11-30
**Valid until:** 2026-12-14 (fast-moving: Cypress, Vite, bootstrap-vue-next release weekly; re-check the 14-day cutoff when installing)
