# Phase 1 Spike Verdicts

Created by plan 01-02 (SPIKE-05). Plans 01-03 (SPIKE-03/04) and 01-04 (SPIKE-01/02) append their verdicts below.

Baseline for every figure here: console `vue2-baseline` = production `ff1c41c` (parent pin `83438ae7`), evidence gathered 2026-12-01 at HEAD `745a54a`.

## SPIKE-05 — Operator sign-off packet

**Status: APPROVED (approve-core), 2026-12-01.** See "Operator decision" at the bottom. CLEAN-01 (plan 01-05) is cleared to proceed with the core list only. No file has been deleted and no CSP file was touched by this plan.

### (a) Delete list: 9 paths (`git rm`, run from `services/console/vue`)

| # | Path | Why it is dead |
|---|------|----------------|
| 1 | `src/pages/Visits/components/Map/Map.vue` | old USA demo map (`usaHigh`, mock cities, `animated-number-vue`); imported nowhere. NOT the live `components/DeviceMap/DeviceMap.vue` |
| 2 | `src/pages/Visits/components/Map/Map.scss` | only consumer is `Map.vue` |
| 3 | `src/pages/Visits/components/Map/mock.js` | only consumer is `Map.vue` |
| 4 | `src/pages/Visits/components/Calendar/Calendar.vue` | only `v-calendar` user |
| 5 | `src/pages/Visits/components/Calendar/Calendar.scss` | only consumer is `Calendar.vue` |
| 6 | `src/pages/Visits/components/AreaChart/AreaChart.vue` | imported nowhere |
| 7 | `src/components/Sparklines/Sparklines.vue` | only `<apexchart>` user |
| 8 | `src/components/Sparklines/Sparklines.scss` | only consumer is `Sparklines.vue` |
| 9 | `src/mixins/layout.js` | the unused `layoutMixin` |

All 9 are tracked at HEAD (verified with `git ls-files --error-unmatch`).

### (b) Dependency removals: 4, not 6

Remove from `vue/package.json` and `vue/yarn.lock` with `yarn remove`:

- `animated-number-vue` `^1.0.0` (drags out transitive `animejs@^2.2.0`)
- `apexcharts` `^3.24.0`
- `v-calendar` `^1.1.1`
- `vue-apexcharts` `^1.6.0`

Only these 4 go. `@amcharts/amcharts4` and `@amcharts/amcharts4-geodata` are NOT removed (see keep-list).

### (c) `vue/src/main.js` edits (same change as the deletions and `yarn remove`)

```
line 6:       import VCalendar from 'v-calendar';
line 7:       import VueApexCharts from 'vue-apexcharts';
line 12:      import layoutMixin from './mixins/layout';
lines 79-81:  Vue.use(VCalendar, { firstDayOfWeek: 2 });
line 82:      Vue.component('apexchart', VueApexCharts);
line 83:      Vue.mixin(layoutMixin);
```

Removing these half-way breaks the app at startup (RESEARCH P2), so all six go together with the files. Confirmed present at the same line numbers at HEAD (grep output in the evidence section). Forced follow-ups: `tests/security/csp-browser.cjs` lines 142-147 (drop the calendar half, keep the toast half, retitle the PASS line), `tests/security/README.md:43` (drop `v-calendar 1.1.1`), comment-only line shift in `tests/unit/footer-hostnames.cjs:52`, and a new `tests/unit/dead-code-guard.cjs` that asserts amCharts is PRESENT.

### (d) KEEP list (never presented as deletable)

| Keep | Why |
|------|-----|
| `@amcharts/amcharts4` `^4.10.13` and `@amcharts/amcharts4-geodata` `^4.1.19` | LIVE device map. `src/components/DeviceMap/DeviceMap.vue:46-48` lazy-imports `amcharts4/core`, `amcharts4/maps`, `amcharts4-geodata/worldLow`. `tests/unit/device-geo.cjs:188` asserts those exact imports. |
| `src/components/DeviceMap/DeviceMap.vue`, `src/utils/deviceGeo.js` | live; consumed by `pages/Devices/DeviceDetail.vue:329,342` and `pages/Visits/Visits.vue:125,132` (Visits.vue is the live Dashboard) |
| `src/pages/Visits/Visits.vue`, `.../CheckinsTimeline/CheckinsTimeline.vue` | live (`Routes.js:12`); only the `Map`/`Calendar`/`AreaChart` children of `Visits` are dead |
| `src/components/Widget/Widget.vue` | live in Login/PasswordReset; owns the `$listeners` hits |
| `src/components/Notifications/NotificationsDemo/ListGroup.scss` | imported by `Notifications.vue:123` |
| `d3-color` resolution pin: `package.json:57` (`"d3-color": "3.1.0"`) and `:117` (resolutions/overrides); `yarn.lock:3613` | amCharts 4 still depends on `d3-force`/`d3-geo`/`d3-geo-projection`/`d3-selection`/`d3-transition`; `d3-color@1 - 3` has dependents at `yarn.lock:3658` and `:3680`. Do not touch `overrides`/`resolutions`. |
| `vue.config.js:43-54` `IgnorePlugin` for amCharts export deps (`pdfmake`/`xlsx`/`canvg`) | drops about 5.5 MiB of never-loaded chunks from the live map |

### (e) Extra orphans (NOT in CLEAN-01; operator opt-in)

Verified tracked and with zero inbound references in `src`, `tests`, `cypress` (outside their own files):

- `src/components/Form/Form.vue`, `src/components/Form/Form.scss`
- `src/components/Notifications/NotificationsDemo/Messages.vue`, `NewNotificationsList.vue`, `NotificationsList.vue`, `Progress.vue`
- `src/core/screenHelper.js`
- `src/pages/Visits/Visits.scss`

Deleted only if the operator selects `approve-plus-orphans`. Note: `NotificationsDemo/ListGroup.scss` stays regardless.

### (f) CSP host identities (Phase 1 changes NO CSP)

- `d37gvrvc0wt4s1.cloudfront.net` is Rollbar's retired snippet CDN (`/js/v1.9.1/rollbar.min.js` still served 200, `Content-Length: 27494`; host root titled "Rollbar | Error Tracking Tool That Fixes Errors Too"). `cdnjs.cloudflare.com` is cdnjs (`rollbar.js/3.1.0/rollbar.min.js` 200). The Vue console uses neither (`git grep "cloudfront|cdnjs|cdn.rollbar" -- vue/src vue/public vue/Dockerfile vue/tests` finds nothing). Source: RESEARCH SPIKE-05, re-verified by curl in the research session.
- The live header on `https://console.thinx.cloud/` still lists both hosts plus `'unsafe-eval'` in `script-src`. In this repo, `src/default.conf:23` and `vue/default.conf:28` carry both hosts. The other two lockstep files (gluster `default.conf` / `console-default.conf.prod`) live outside this repo.
- Discrepancy for the operator: `CHANGELOG.md:23` says OBS-ROLLBAR-01 replaced the v1.9.1 snippet "that loaded the retired `d37gvrvc0wt4s1.cloudfront.net` CDN", and `CHANGELOG.md:27` says "Legacy CSP swaps `d37gvrvc0wt4s1.cloudfront.net` and `cdnjs.cloudflare.com` for `cdn.rollbar.com`". Yet the live Vue console CSP and both in-repo Vue/legacy confs still list the two old hosts. So either the swap landed only on the legacy conf path, or it was not rolled to the Vue path. Phase 1 records this only; the 4-file CSP lockstep stays untouched (Phase 2/3 owns CSP, SEC-01 in Phase 7).
- Prohibition check: no edit to `default.conf`, `console-default.conf.prod`, `vue/default.conf` or `src/default.conf` in this plan (confirmed by `git status`: only `01-SPIKES.md` added).

### (g) D12: the live device map has no Vue 3 requirement

The device map is live and spec-covered (`device-map.spec.js` is part of the parity oracle), but milestone text is stale: `REQUIREMENTS.md:14` CLEAN-01 lists "amCharts4 `Map`" as dead, `:120` DEFER-07 says "Device map feature (library choice pending; amCharts5 has license strings)", `:126` Out of Scope says "Port amCharts 5 / apexcharts / v-calendar | Dead code in the Vue 2 app", and `research/STACK.md:262` calls a real device map "a separate planned feature". Phase 7's "same Cypress specs green on both apps" cannot pass unless Vue 3 ships the map.

**Research default recommendation (recorded for the operator to accept or modify):**

1. Add a new requirement to port `DeviceMap`: Device-Detail map in Phase 5, Dashboard map in Phase 6.
2. Library for Vue 3: keep amCharts 4 via the same lazy `import()` calls.
3. Reword CLEAN-01 (core list is 9 files + 4 deps, amCharts kept), DEFER-07, and the Out of Scope row accordingly.
4. SPIKE-04 addendum (recorded by plan 01-03) builds the three amCharts imports in the scratch Vite project to confirm chunk sizes and how the `pdfmake`/`xlsx`/`canvg` export deps are excluded; its output feeds this decision and the Phase 2-3 budgets.

### (h) D13: the first push publishes local-only commits

RESEARCH D13 counted 12 local-only commits (11 docs + `632fc51`). That count is stale: at HEAD `745a54a`, `git rev-list --count origin/thinx-staging..HEAD` = **20** and `HEAD..origin/thinx-staging` = **0** (a pure fast-forward). The extra commits are the Phase 1 planning/baseline docs and plan 01-01 work. All 20 verify as good-signature signed (`%G?` = `G`). Non-`.planning` content that would ship on a `thinx-staging` push, which IS the production deploy for the console:

- `dev/Dockerfile`, `vue-dev/Dockerfile` (`632fc51 fix(build-env): move console-build-env to node 24 lts, patch undici and libnotify`)
- `vue/package.json` (1 line), `vue/scripts/check-bundle-symbols.cjs` (new, 408 lines), `vue/scripts/ci-image-run.sh` (new, 102 lines)
- `docs/superpowers/specs/2026-11-20-vue3-migration-design.md` (design spec, 247 lines)

The rest is docs under `.planning`. The 01-01 `diff --name-only ff1c41c HEAD -- vue src` gate showed only the three tooling files, so production runtime behaviour is unchanged. The operator should acknowledge that the first Phase 1 push carries all of this (and that plan 01-16's production-deploy checkpoint should name them).

### Recommended options (operator may accept or modify)

| Item | Recommendation |
|------|----------------|
| Deletion scope | `approve-core`: 9 files + 4 deps, amCharts and DeviceMap kept |
| Extra orphans | defer (outside the researched core); revisit as a separate cleanup |
| CSP hosts | confirm unchanged in Phase 1; record the CHANGELOG-vs-live discrepancy for Phase 2/3 |
| D12 | adopt the default: new requirement (Phase 5 Device Detail, Phase 6 Dashboard), keep amCharts 4 via lazy imports |
| D13 | acknowledge the 20 local commits (listed above) |

## Evidence: fresh pre-delete gates (run 2026-12-01, HEAD `745a54a`, from `services/console`)

### Gate 1: reachability (plan verify command, count must be 0)

Command:
```
git grep -nE "components/Map/Map|components/Calendar/Calendar|components/AreaChart/AreaChart|components/Sparklines/Sparklines|mixins/layout" -- vue/src ':!vue/src/pages/Visits/components/Map/*' ':!vue/src/pages/Visits/components/Calendar/*' ':!vue/src/pages/Visits/components/AreaChart/*' ':!vue/src/components/Sparklines/*' ':!vue/src/mixins/layout.js'
```
Output (all hits):
```
vue/src/main.js:12:import layoutMixin from './mixins/layout';
```
Count of hits excluding `vue/src/main.js`: **0** (PASS). The only inbound import is the `main.js` registration that CLEAN-01 removes.

Supplementary relative-path importer scan across `src`, `tests`, `cypress` (outside the dead directories): only `src/main.js:12` (the same line) and `src/store/index.js:4 import layout from './layout'`, which is the Vuex `store/layout` module, a different file, not `mixins/layout`. No `tests`/`cypress` reference to `Sparklines`, `AreaChart`, `Visits/components/(Map|Calendar)` or `layoutMixin`.

Q1 broad grep (everything matching `Map/Map|Calendar/Calendar|AreaChart|Sparklines|animated-number|layoutMixin|mixins/layout|v-calendar|VCalendar|apexchart|apexcharts|amcharts`, run in `vue/`, dead dirs filtered out) hits only:
```
package.json:27,28 (amcharts, KEEP)   package.json:31,32,42,44 (4 deps to remove)
src/components/DeviceMap/DeviceMap.vue:46-48 (live amCharts imports, KEEP)
src/main.js:6,7,12,79,82,83 (the six edits above)
tests/security/README.md:43, tests/security/csp-browser.cjs:142,147 (forced test/doc edits)
tests/unit/device-geo.cjs:95,97,122,188 (amCharts, KEEP)
vue.config.js:50 (amCharts IgnorePlugin, KEEP)
```
This matches RESEARCH Q1 exactly; no new live consumer of the dead set exists.

### Gate 2: keep-list (amCharts 4 and DeviceMap still live)

Command: `git grep -lE "amcharts4" -- vue/src | grep -q DeviceMap/DeviceMap.vue && echo KEEPLIST_OK`

`git grep -l` output:
```
vue/src/components/DeviceMap/DeviceMap.vue
vue/src/pages/Visits/components/Map/Map.vue      <- the DEAD demo map, deleted by CLEAN-01
```
Result: `KEEPLIST_OK` (PASS). After CLEAN-01 only `DeviceMap.vue` references amCharts 4, so the dependency must stay.

DeviceMap consumers (live):
```
vue/src/pages/Devices/DeviceDetail.vue:329:import DeviceMap from '@/components/DeviceMap/DeviceMap';
vue/src/pages/Devices/DeviceDetail.vue:342:  components: { BuildLogDialog, DeviceMap },
vue/src/pages/Visits/Visits.vue:125:import DeviceMap from '@/components/DeviceMap/DeviceMap';
vue/src/pages/Visits/Visits.vue:132:  components: { CheckinsTimeline, BuildLogDialog, DeviceMap },
```

### Gate 3: d3-color pin

```
package.json:57:    "d3-color": "3.1.0",
package.json:117:   "d3-color": "3.1.0",
yarn.lock:3613:"d3-color@1 - 3", d3-color@3.1.0:
yarn.lock:3658:    d3-color "1 - 3"
yarn.lock:3680:    d3-color "1 - 3"
```

## Operator decision

| Field | Value |
|-------|-------|
| Deletion scope option | **approve-core**: the 9-path delete list and 4 dependency removals exactly as recorded in (a) and (b); keep amCharts 4 / amCharts 4 geodata, `DeviceMap.vue`, `utils/deviceGeo.js` and the d3-color pin |
| CSP hosts confirmed unchanged | Yes. Confirmed unchanged in Phase 1 (cloudfront / cdnjs host identities identified only; no conf edits) |
| D12 recommendation | Adopted. Add a new device-map requirement for Vue 3 (Device Detail in Phase 5, Dashboard in Phase 6); keep amCharts 4 via lazy imports |
| D13 20 local commits acknowledged | Yes. 20 local-only signed commits, push is a fast-forward (push itself remains the operator's call) |
| Extra orphans (section (e)) | Deferred. Not approved for deletion in this phase; the delete list is NOT extended |
| Approver | operator (matej) |
| Date | 2026-12-01 |
| CLEAN-01 (01-05) cleared | Yes. Cleared to proceed with the 9-file + 4-dependency core list only |

## SPIKE-04 — verdict (GO, ESM-only)

**Status: GO, 2026-12-01 (plan 01-03).** Re-run from scratch, not carried from research. Vite `envPrefix` stays `['VUE_APP_']`, `NODE_ENV=production` goes on the build command only, and `@vitejs/plugin-legacy` is rejected (ESM-only). No repo file changed; the scratch project lived outside the repo and was removed.

### Method

Scratch Vite project (outside the repo, session scratchpad), run inside the CI image `thinxcloud/console-build-env:vue` (node v24.22.3, yarn 1.22.22), installed with `yarn add --ignore-scripts --exact`. Pins and their publish dates (`npm view <pkg> time`, checked 2026-12-01):

| Package | Pin | Published |
|---------|-----|-----------|
| vue | 3.5.45 | 2026-11-05 |
| vite | 8.3.7 | 2026-11-09 |
| @vitejs/plugin-vue | 6.0.10 | 2026-10-10 |
| @vitejs/plugin-legacy | 8.2.4 | 2026-11-05 |

14-day-rule cutoff re-checked at run time: today is 2026-12-01, so the cutoff is 2026-11-17 and every pin above is older than it. The research pin table stays valid until 2026-12-14 as the plan says; after that the cutoff moves and the pins need re-checking.

`vite.config.mjs`: `envPrefix: ['VUE_APP_']`, `@vitejs/plugin-vue`, `build.minify: false`, and `process.env.VUE_APP_CFG = 'set-in-config'` assigned inside the config. Shell exports `VUE_APP_FOO=from-shell` and `LEAKY_UNPREFIXED=should-not-leak`. The page logs `import.meta.env`; the built bundle was inspected for the replaced `import.meta.env` object.

### Measured: NODE_ENV and import.meta.env

| Build | Command | Bundle `import.meta.env` |
|-------|---------|--------------------------|
| (a) Docker-style `ENV NODE_ENV=development` | `NODE_ENV=development vite build` | **PROD=false DEV=true MODE=production** |
| (b) command-only production | `NODE_ENV=production vite build` | **PROD=true DEV=false MODE=production** |

Full objects from the bundles:

```
(a) "BASE_URL": "/", "DEV": true,  "MODE": "production", "PROD": false, "SSR": false, "VUE_APP_CFG": "set-in-config", "VUE_APP_FOO": "from-shell"
(b) "BASE_URL": "/", "DEV": false, "MODE": "production", "PROD": true,  "SSR": false, "VUE_APP_CFG": "set-in-config", "VUE_APP_FOO": "from-shell"
```

- `vite build` always reports `MODE=production`; it is `NODE_ENV` that drives `PROD`/`DEV`. With the current `vue/Dockerfile:47` (`ENV NODE_ENV=development`) a Vite build would ship `PROD=false DEV=true` (Vue dev warnings, dev-only branches). The production flag must be passed as `NODE_ENV=production vite build` on the command only.
- `VUE_APP_*` from the shell reaches the bundle, and assigning `process.env.VUE_APP_*` inside `vite.config.mjs` also reaches it (`VUE_APP_CFG`).
- Unprefixed variables do not leak: `LEAKY_UNPREFIXED` is absent from the env object (`LEAK=undefined`) and the value `should-not-leak` matches 0 times in the production bundle. So `envPrefix` stays `['VUE_APP_']`, never `''`, which would put every build-environment variable into the public bundle.

### Measured: @vitejs/plugin-legacy@8.2.4 is rejected

| Build | `<script>` elements with an inline body in `dist/index.html` | External scripts |
|-------|--------------------------------------------------------------|------------------|
| ESM-only (`plugin-vue` only) | **0** | 1 |
| with `@vitejs/plugin-legacy@8.2.4` | **4 inline** scripts | 2 |

The 4 inline scripts are: the modern-browser probe (`import.meta.resolve` check, sets `window.__vite_is_modern_browser`), the legacy-fallback loader (`type="module"`), the `nomodule` Safari-10 `beforeload` fix, and the `nomodule` `vite-legacy-entry` bootstrap (`System.import(...)`). The production `script-src` has no `'unsafe-inline'`, so all four would be blocked, and adding it would be a CSP elevation (threat T-01-04). `dist-legacy/assets/` also gains `polyfills-legacy-*.js` and `index-legacy-*.js` that nothing needs on the supported browsers. **Decision: ESM-only, no `@vitejs/plugin-legacy`.** The plain ESM-only `dist/index.html` contains a single `<script type="module" crossorigin src="...">` and no inline script, which the current CSP allows.

### Base image facts (carried to Phase 2)

- `thinxcloud/console-build-env:vue` is **Node v24.22.3**, yarn 1.22.22 (`docker run ... node --version` re-run in this plan).
- `vue/Dockerfile:60` still has `ENV NODE_VERSION="22.15"` and nvm-installs it (lines 62-69), so the Dockerfile stage runs Node 22.15 while CI runs Node 24. Phase 2 should align on one (`npm view vite@8.3.7 engines` = `^20.19.0 || >=22.12.0`; both satisfy it).
- Carry to Phase 2: `vue/src/mixins/hostnames.js:22` has `if (key === 'API' && process.env.NODE_ENV === 'development') {`, which is live in production today only because `vue/Dockerfile:47` sets `ENV NODE_ENV=development`. It flips as soon as Phase 2 builds with `NODE_ENV=production` on the command, so the Vite port must replace it with an explicit variable (not `import.meta.env.DEV`).

Evidence logs lived in the session scratchpad and were not committed (scratch only, per the prohibition on committing spike code).

## SPIKE-03 — verdict (GO)

**Status: GO, 2026-12-01 (plan 01-03).** `pinia@4.1.0` installs and imports cleanly under yarn classic in the CI image, provided `@vue/devtools-api@8.2.1` is an **explicit** dependency. The `pinia@3.0.4` fallback is not needed. No repo file changed (scratch dir inside the container, thrown away with it).

### Method

Inside `thinxcloud/console-build-env:vue` (node v24.22.3, yarn 1.22.22), empty scratch `package.json`, every install with `--ignore-scripts --exact`. Pins and publish dates (`npm view <pkg> time`, checked 2026-12-01; the 14-day cutoff is 2026-11-17):

| Package | Pin | Published |
|---------|-----|-----------|
| pinia | 4.1.0 | 2026-10-14 |
| @vue/devtools-api | 8.2.1 | 2026-07-25 |
| vue | 3.5.45 | 2026-11-05 |

### Measured

| Step | Result |
|------|--------|
| 1. `yarn add pinia@4.1.0 vue@3.5.45` (no devtools-api) | `warning " > pinia@4.1.0" has unmet peer dependency "@vue/devtools-api@^8.2.1"` |
| 1a. `import('pinia')` and `require('pinia')` | both fail: `Error [ERR_MODULE_NOT_FOUND]: Cannot find package '@vue/devtools-api' imported from .../node_modules/pinia/dist/pinia.js` |
| 2. `yarn add @vue/devtools-api@8.2.1` | no warning; ESM `import('pinia')` OK (`createPinia`, `defineStore` are functions); `require('pinia')` OK |
| 2a. smoke | `createPinia()` + `defineStore` + an action ran: `store n=2` |
| 3. `package.json` dependencies | `{"@vue/devtools-api":"8.2.1","pinia":"4.1.0","vue":"3.5.45"}` |
| 4. `rm -rf node_modules` then `yarn install --frozen-lockfile --ignore-scripts` | **exit 0** (run twice, both exit 0); ESM import still OK after the clean install |

Without the explicit devtools-api, yarn classic does not auto-install peers, so the missing package surfaces only at runtime as `ERR_MODULE_NOT_FOUND`, and a Vite build would fail to resolve it. Phase 2 must list `@vue/devtools-api` `8.2.1` in `vue/next/package.json` `dependencies` next to `pinia` `4.1.0`.

### Peer metadata (assumption A9 resolved)

`pinia@4.1.0` `peerDependencies`: `{"@vue/devtools-api":"^8.2.1","typescript":">=5.6.0","vue":"^3.5.11"}`. `peerDependenciesMeta`: `typescript` is **`optional: true`**; `@vue/devtools-api` is `optional: false`. So the `typescript >=5.6.0` peer produces no warning and no requirement when TypeScript is absent. It only matters if `vue/next` pins TypeScript: then it must be 5.6 or newer (the Vue 2 app stays on `typescript ~4.5.5`, which pinia would reject, but pinia is installed in `vue/next` only).

### Carry to Phase 2

- Pin table entries: `pinia` `4.1.0` and `@vue/devtools-api` `8.2.1`, both exact, both published well before the cutoff.
- Re-run this once in the real Vue 3 Dockerfile stage (the research asked for that; this spike used the CI image, which is the same base image as the Dockerfile's `FROM`).
- Fallback `pinia@3.0.4` recorded as **not needed**.

## SPIKE-04 addendum — amCharts 4 under Vite

**Status: GO, 2026-12-01 (plan 01-03).** The three lazy imports of the live `DeviceMap` resolve and run under Vite 8.3.7 with `vue@3.5.45`, the `pdfmake`/`xlsx`/`canvg` export dependencies can be excluded with a small importer-scoped plugin, and `chart.dispose()` runs under a Vue 3 `beforeUnmount` hook in a real browser. This is the evidence for the D12 decision (operator approved on 2026-12-01: keep amCharts 4 via lazy imports, Device Detail map in Phase 5, Dashboard map in Phase 6). Assumptions A10 (Vite resolves the lazy imports and an exclusion exists) is confirmed.

### Method

Same scratch Vite project as SPIKE-04 (outside the repo, inside `thinxcloud/console-build-env:vue`, node v24.22.3). amCharts at the repo's resolved versions from `vue/yarn.lock`: `@amcharts/amcharts4@4.10.40` and `@amcharts/amcharts4-geodata@4.1.32` (declared `^4.10.13` / `^4.1.19` in `vue/package.json`). Scratch `DeviceMap.vue` copies the live component's three dynamic imports (`vue/src/components/DeviceMap/DeviceMap.vue:46-48`: `@amcharts/amcharts4/core`, `@amcharts/amcharts4/maps`, `@amcharts/amcharts4-geodata/worldLow`), creates a `MapChart` with `MapPolygonSeries` on the world geodata, and calls `chart.dispose()` in `beforeUnmount` (the Vue 3 rename of `beforeDestroy`). Built with `NODE_ENV=production vite build`, default minification. The browser check used the repo's pinned Cypress 9.7.0 (Electron) from the existing CI cache volume against `vite preview`.

### 1. The three lazy imports resolve (Vite 8 / Rolldown)

Both builds succeed (`✓ built`). Each `import()` becomes its own lazy chunk (`core`, `maps`, `worldLow`), plus one shared chunk `ColorSet` for amCharts internals used by both `core` and `maps`. Vite ignores the webpack `/* webpackChunkName: "device-map" */` comment, so the single webpack `device-map` chunk becomes four chunks here; harmless, but a bundle-size check keyed to the chunk name `device-map` must be rewritten for Vite.

### 2. Chunk sizes (minified bytes, gzip in kB)

**Without any exclusion** (469 modules transformed):

| Chunk | Bytes | gzip kB | Loaded when |
|-------|-------|---------|-------------|
| index (entry: Vue + component + preload helper) | 65,067 | 25.72 | page load |
| core | 49,827 | 12.18 | device map mount |
| maps | 227,613 | 55.48 | device map mount |
| worldLow | 245,510 | 94.41 | device map mount |
| ColorSet (shared amCharts internals) | 508,202 | 118.97 | device map mount |
| canvg | 204,249 | 60.42 | only on chart export |
| xlsx | 486,305 | 158.42 | only on chart export |
| vfs_fonts | 870,240 | 427.24 | only on chart export |
| pdfmake | 1,324,420 | 571.55 | only on chart export |

**With the exclusion plugin below** (207 modules transformed): `canvg`, `xlsx`, `vfs_fonts`, `pdfmake` each collapse to a **30-byte** stub chunk (`export default {}`); the device-map chunks are unchanged: `core` 49,827 + `maps` 227,613 + `worldLow` 245,510 + `ColorSet` 508,180 = **1,031,130 bytes (about 1.0 MB raw, about 281 kB gzip)** lazy-loaded when the map mounts. The excluded export chunks total 2,885,214 bytes raw (about 2.75 MiB, 1,217.6 kB gzip). They are **not** tree-shaken away: without the plugin they exist as separate lazy chunks that are only fetched by amCharts' export code, so they cost build time and deploy size, not first-load bytes. (The webpack comment in `vue.config.js:46` quotes "about 5.5 MiB" for the Vue 2 build; that figure is not reproduced here and the two numbers measure different bundlers and minifiers, so do not compare them directly. Use this one for the Vite budget.)

d3 dependencies actually bundled (unminified build with the plugin): `d3-array`, `d3-geo` and `d3-geo-projection`, all inside the `maps` chunk. `d3-force`, `d3-selection` and `d3-transition` (also declared by amCharts 4) are not pulled in by the `core`/`maps` entry points the device map uses. The `d3-color` resolution pin in `package.json` (KEEP list, SPIKE-05 section (d)) matters for the Vue 2 install; whether `vue/next` still needs it is a Phase 2 install-time check, not a bundle concern.

### 3. The exclusion mechanism (webpack `IgnorePlugin` equivalent)

The `pdfmake`, `xlsx` and `canvg` imports sit in amCharts 4's export code behind dynamic `import()`. The Vite/Rollup equivalent of `vue.config.js:48-53` is a small plugin with `enforce: 'pre'` whose `resolveId(source, importer)` returns a virtual id when the importer is inside `@amcharts/amcharts4/` and the specifier matches `(pdfmake|xlsx|canvg)`, and whose `load` returns `export default {};`. It is the same predicate as the existing `IgnorePlugin.checkResource`, ported one-to-one:

```js
const ignoreExportDeps = {
  name: 'ignore-amcharts-export-deps',
  enforce: 'pre',
  resolveId(source, importer) {
    if (!importer || !/[\\/]@amcharts[\\/]amcharts4[\\/]/.test(importer)) return null;
    if (/(^|[\\/])(pdfmake|xlsx|canvg)([\\/.]|$)/.test(source)) return '\0empty-export-dep:' + source;
    return null;
  },
  load(id) { return id.startsWith('\0empty-export-dep:') ? 'export default {};' : null; },
};
```

Same behavioural cost as today: exporting a chart would fail to load these modules (`DeviceMap.vue` does not use amCharts' export feature). Not tested here: `build.rollupOptions.external` and `resolve.alias`; both are alternatives, but `external` leaves a bare specifier the browser cannot resolve and `alias` is not importer-scoped, so the plugin is the recommended form. Side note: the install still downloads `pdfmake` and its transitive tree even though nothing from it is bundled; yarn warned about `crypto-js@4.2.0` (discontinued) and `jpeg-exif@1.1.4` (no longer supported) under `@amcharts/amcharts4 > pdfmake > @foliojs-fork/pdfkit`. These are bundle-excluded but remain in `yarn.lock`, so a dependency scanner will keep reporting them for as long as amCharts 4 stays.

### 4. `chart.dispose()` under `beforeUnmount` (real browser)

Cypress 9.7.0 (Electron) against the built, excluded bundle served by `vite preview`, spec `dispose.spec.js`: **passing**.

- `window.__chartError` undefined and `window.__chartCreated === true` (the three imports loaded and `am4core.create(..., MapChart)` succeeded).
- More than 100 `svg path` elements rendered (world polygons drawn from `worldLow`).
- Before unmount: `chart.isDisposed() === false`, svg present under `#app`.
- `app.unmount()` ran the component's `beforeUnmount`, which called `chart.dispose()`: afterwards the hook flag is set, `chart.isDisposed() === true`, and 0 `svg` elements remain under `#app`.
- The same spec also passes against the no-exclusion build (export chunks present but never fetched at map load).

This matches the live `beforeDestroy` -> `dispose()` pattern and the `destroyed` guard (`if (this.destroyed) return;`) already in `DeviceMap.vue`; the Vue 3 port only renames the hook.

### Verdict and carry-forward for D12

- **GO** on keeping amCharts 4 via lazy imports under Vite 8 (no library change needed for the device-map port).
- Phase 2 budget: about 1.0 MB raw / 281 kB gzip lazy-loaded with the map, zero on pages without it; keep the exclusion plugin in the Phase 2 Vite config and carry the same `pdfmake`/`xlsx`/`canvg` predicate.
- Anything that keys on the webpack chunk name `device-map` (none found in `vue/scripts/check-bundle-symbols.cjs` today) needs rewriting for Vite, which emits `core`/`maps`/`worldLow`/`ColorSet` chunks instead.
- The scratch `DeviceMap` was a faithful copy of the import and dispose pattern, not the full live component (no device markers, no `deviceGeo` util). Parity of the markers is Phase 5/6 scope and is covered by `device-map.spec.js` in the parity oracle.
- Scratch projects and logs lived outside the repo (session scratchpad and throwaway containers) and were removed; nothing but this file changed.

## SPIKE-01 — bootstrap-vue-next 1.2.4 (browser run)

**SPIKE-01 verdict: GO** (2026-12-02, plan 01-04). `bootstrap-vue-next@1.2.4` with `unplugin-vue-components@32.1.0` + `BootstrapVueNextResolver`, `app.use(createBootstrap())` and `<BApp>` passes all six spike-build assertions in a real browser (Cypress 16.3.0, Electron 150) with **zero `[Vue warn]`**. No PascalCase codemod and no root-`setup()` provide fallback is needed. Four port rules came out of the run and are listed under "Findings that change the port" below; none is a blocker. Evidence: 11 of 11 Cypress tests green, 3 consecutive runs plus one more run with the optional peers removed.

### Method

Scratch Vite app outside the repo, run inside the CI image `thinxcloud/console-build-env:vue` (Node v24.22.3, yarn 1.22.22), with a docker volume for the work dir. Every package installed with `yarn add --ignore-scripts --exact`, except `cypress@16.3.0`, whose own postinstall was allowed so the 16.3.0 binary downloaded into a fresh cache volume (the repo's cached 9.x binary was not used). Cypress package 16.3.0, binary 16.3.0, Electron 43.8.4, bundled Node 24.22.1. Test browser: Electron (Cypress 16 prints a deprecation notice for Electron as a test browser; it still runs).

Pins (exact), with publish dates from `npm view <pkg> time`, re-checked at run time 2026-12-02 (14-day cutoff = 2026-11-18):

| Package | Pin | Published | Newer versions on the registry today |
|---------|-----|-----------|----------------------------------------|
| vue | 3.5.45 | 2026-11-05 | 3.5.46 (2026-11-20, too new) |
| vite | 8.3.7 | 2026-11-09 | 8.3.8 (2026-11-11) is now eligible; 8.4.0 / 8.4.1 are not |
| @vitejs/plugin-vue | 6.0.10 | 2026-10-10 | 6.0.11 (2026-11-12) is now eligible |
| bootstrap-vue-next | **1.2.4** | 2026-11-10 | 1.2.5 (2026-11-20), 1.3.0 (2026-11-24), 1.4.0 (2026-12-01): all too new, 1.2.4 is still the newest eligible |
| bootstrap | 5.3.8 | 2025-08-26 | 5.3.9 (2026-11-11) is now eligible |
| unplugin-vue-components | 32.1.0 | 2026-05-20 | none newer |
| vue-router | 4.6.4 | 2025-12-11 | 4.6.5 (2026-11-13) is now eligible |
| cypress | 16.3.0 | 2026-11-10 | 16.4.0 (2026-11-25), 16.5.0 (2026-12-01): too new, 16.3.0 is still the newest eligible |

No pin that matters for the verdict changed. Items that became 14-day-eligible after the research (vite 8.3.8, plugin-vue 6.0.11, bootstrap 5.3.9, vue-router 4.6.5) are patch bumps; the spike deliberately stayed on the research pins, so Phase 2 can take them or keep these, but should re-check the cutoff on its own run date.

**Peer finding (feeds the Phase 2 pin table).** yarn classic does not install peers. After `yarn add bootstrap-vue-next@1.2.4 ...`, `@floating-ui/vue 2.0.1`, `@vueuse/core 14.2.1`, `reka-ui 2.12.0` and `@internationalized/date 3.12.4` were present (they are real `dependencies` or pulled by them), while the peers `@vueuse/integrations` and `focus-trap` were missing. Both are marked `optional: true` in `peerDependenciesMeta`, and `focus-trap` 8.2.2 is already inlined in bootstrap-vue-next's own `useSafeScrollLock` chunk. The scratch app installed `@vueuse/integrations@14.2.1` and `focus-trap@8.2.5` anyway; whether the app runs without them was not tested.

### Thin slice: `useModal()` from a router guard via `app.runWithContext`

Shape under test (scratch `src/confirm.js`, the future `confirmLeave(vm)`):

```js
modalApi = app.runWithContext(() => useModal());   // once, cached
ctl = modalApi.create({ title, body, okTitle, cancelTitle, focus: 'cancel', lazy: true, unmountLazy: true });
const ev = await ctl.show();  return ev.ok === true;   // destroy() in finally
```

Wiring: `app.use(createBootstrap()); app.use(router)`, root template `<BApp><RouterView/></BApp>`, `Components({ resolvers: [BootstrapVueNextResolver()] })`. The guard is an Options-API `beforeRouteLeave` on the `/editor` page that returns `await confirm()`. One kebab `<b-button>` sits on the home page.

Cypress 16.3.0 result (`thin.cy.js`, 2 of 2 passing, 3 s):

- The kebab `<b-button>` resolved: the element has `btn btn-primary` and no raw `<b-button>` element exists in the DOM.
- Clicking the router link on `/editor` opened the dialog from the guard (`.modal.show`, text "Leave without saving?").
- Initial focus was on the cancel button ("Keep editing"), as configured by `focus: 'cancel'`.
- Cancel: the guard resolved false, the route stayed `/editor`, the modal left the DOM (`unmountLazy`).
- OK ("Leave"): the guard resolved true and the route changed to `/`.
- `useModal()` was called exactly once (`window.__useModalCalls === 1`), no confirm error, and the `[Vue warn]` count (app `warnHandler` plus console hook) was **0**.

### Full assertions (Cypress 16.3.0, `full.cy.js`, 11 of 11 passing)

The `[Vue warn]` count comes from the app's `app.config.warnHandler` plus a console hook, and runs on the Vite dev server (a production build strips Vue warnings, so the check has to use dev mode). `vite build` of the same app also succeeds (193 modules, one 341 kB JS chunk, 274 kB CSS).

| # | Assertion | Result |
|---|-----------|--------|
| (a) | The app's **40 distinct kebab `<b-*>` tags** (`git grep -ohE "<b-[a-z0-9-]+"` over `vue/src`, dead files excluded) | **38 resolve**: no raw `<b-*>` element is left in the DOM and `[Vue warn]` is 0 on the page that uses all 38 (incl. `b-nav-item-dropdown`, `b-nav-form`, `b-input`, `b-breadcrumb-item`, `b-input-group-text`, `b-form-checkbox-group`, `b-tooltip`) |
| (a2) | The 2 removed tags `b-input-group-append` (5 uses) and `b-input-group-prepend` (1 use) | Both warn `Failed to resolve component: b-input-group-append` / `...-prepend` and render as raw custom elements: the failure mode is a **silent visual break plus a dev warning**, so the port needs the 6 sites rewritten (Bootstrap 5 has no append/prepend wrapper; put the child directly inside `b-input-group`) |
| (b) | Presence of each component/directive the requirement lists | all **present and functional** (list below) |
| (c) | Confirm dialog outcomes | OK resolves **true**; Esc, backdrop click and the X button each resolve **false**; Enter on the initially focused "Keep editing" button resolves false. After 5 open/close cycles there are **no duplicate element ids**, no leftover `.modal` node (`unmountLazy`), `useModal()` was called once, `[Vue warn]` 0 |
| (d) | `hide(trigger, id)` order and id-based show/hide | see "Findings" 1 and 2: **the trap is real**, and one further limit was found |
| (e) | `useToast().create({ body, variant, modelValue: 2000 })` | renders (`.toast.show.text-bg-success`), fades in over about 0.5 s, shows about 2 s, auto-hides (class `show` removed at about 2.25 s, opacity 0). Assumption A8 (`modelValue: <ms>` = auto-hide delay) is **confirmed** |
| (f) | BApp only, no `createBootstrap()` plugin | the guard path **fails**: `useModal() must be called within setup(), and BApp, useRegistry or plugin must be installed/provided.`; no dialog opens. So `app.use(createBootstrap())` is **mandatory** for `app.runWithContext(() => useModal())` |

**(b) Per-component presence (all PRESENT, kebab tag resolved by the resolver, behaviour exercised in the browser):**

| Component / directive | Present | Behaviour checked |
|-----------------------|---------|-------------------|
| `BFormTags` (`b-form-tags`, `v-model`, `separator=","`, `remove-on-delete`, `input-id`, `placeholder`) | yes | typing `x,` plus Enter adds a tag chip |
| `BFormFile` (`b-form-file`) | yes | renders `input[type=file]` (note: `data-cy` on the tag lands on the **inner input**, not the wrapper) |
| `BTabs` + `BTab` (`b-tabs`, `b-tab`) | yes | `v-model:index` tracks the active tab and switching shows the other pane. BV2's numeric `v-model="activeTabIndex"` (`History.vue`) becomes `v-model:index`; plain `v-model` is now the tab **id** string |
| `BDropdown` + `BDropdownItem` + `BDropdownItemButton` slots | yes | `#button-content` slot renders the custom toggle; default-slot items open and are visible. `BNavItemDropdown`, `BDropdownDivider`, `BNavForm` also resolve (assertion (a)) |
| `BCollapse` (`:visible`) | yes | `show` class toggles with the bound `visible` flag |
| `v-b-tooltip` (`vBTooltip`, `.hover.focus`) | yes, as a **directive** | resolved from the kebab `v-b-tooltip` by the resolver (`directives: true` default); a `.tooltip` with the `title` text appears on hover |

### Findings that change the port

1. **`hide(trigger, id)` argument order (RESEARCH P1, confirmed).** `useModal().hide('m-a')` is **not** `$bvModal.hide('m-a')`: the first argument is `trigger`, so with `id` undefined it hides the **top of the modal stack**. With modal A open and B stacked above it, `hide('m-a')` closed B and left A open. The port must be `hide(undefined, id)`. Applies to the `hide` count of about 17 `$bvModal` references.
2. **`show(id)` / `hide(undefined, id)` work only for orchestrator modals (new, not in RESEARCH).** With modals created through `useModal().create({ id })`, `hide(undefined, 'orch-1')` hides the lower modal and leaves the top one, `show('orch-1')` re-opens it, `hideAll()` closes everything. For **declarative `<b-modal id="...">`** (15 tags in `vue/src`), `show(id)` and `hide(undefined, id)` are **silent no-ops** in 1.2.4. Cause, read from `dist/BModal-DtQlIFNn.js`: `defineExpose({ id: computedId })` exposes a **computed ref**, while `useModal().show/hide` compare `modal.exposed?.id === id` without unwrapping it, so the lookup never matches (`useModalManager` itself uses `toValue(...)`, so the bug is local to those two helpers). What does work for declarative modals: `useModal().get(id).show()` / `.hide()` (uses `toValue`, verified opening a closed lazy modal and closing the lower modal of a stack) and `v-model` / `:model-value`. **Phase 3 rule: port `$bvModal.show/hide('id')` on declarative modals to `useModal().get('id').show()/hide()` or to the modal's `v-model`; use `hide(undefined, id)` only for `create({ id })` modals.** Pin to 1.2.4 until a later version is checked for this.
3. **Toast nodes persist until destroyed (new).** A raw `create()` toast auto-hides but its `.toast` element stays in the DOM (no `show` class, opacity 0) until `controller.destroy()`. A wrapper that does `try { await ctl.show(); } finally { await ctl.destroy(); }` leaves no node (verified: 0 `.toast` nodes after the managed toast hid). The port's `toast()` helper should use that form, same as the confirm wrapper.
4. **Confirm shape, verified as the port template.** `app.runWithContext(() => useModal())` once and cached, `create({ focus: 'cancel', lazy: true, unmountLazy: true, okTitle, cancelTitle })`, `await ctl.show()`, `ev.ok === true`, `await ctl.destroy()` in `finally`. `runWithContext` works because `createBootstrap()` provides the registry at app level; `<BApp>` must still be mounted for `create()` (a missing BApp throws `BApp component must be mounted to use the modal controller`).

### Other facts recorded

- **Peers (feeds Phase 2).** Yarn classic does not install peers, so `@vueuse/integrations` and `focus-trap` (both `optional: true`) were installed by hand first. The whole suite (11 of 11) and `vite build` also pass **with both removed**, so they are not needed for the features the app uses. `bootstrap@5.3.8` reports an unmet optional-style peer `@popperjs/core@^2.11.8` after the removal; nothing in the run needed it (floating-ui does positioning in bootstrap-vue-next). Phase 2 can leave all of them out of `vue/next/package.json` and add them only if a feature needs them.
- **Cypress 16.3.0.** `cypress.config.js` must be ESM (`export default defineConfig`) when the project `package.json` has `"type": "module"`. Cypress 16 prints a deprecation notice for the Electron test browser; the specs ran fine on it.
- **Test-harness lessons for TEST-01.** `cy.type('{esc}')` on a transitioning modal can hit a `.modal` without `show` and fail "requires a valid typeable element" (one flaky run before the fix); assert the focus first (`cy.focused().should('contain.text', 'Keep editing').type('{esc}')`) and the suite was then stable over 4 runs. A toast's `be.visible` check must target `.toast.show`, since the node exists at opacity 0 during fade-in.
- **Pins.** Exact versions run: `vue 3.5.45`, `vite 8.3.7`, `@vitejs/plugin-vue 6.0.10`, `bootstrap-vue-next 1.2.4`, `bootstrap 5.3.8`, `unplugin-vue-components 32.1.0`, `vue-router 4.6.4`, `cypress 16.3.0`; resolved at install time by yarn classic: `@floating-ui/vue 2.0.1`, `@vueuse/core 14.2.1`, `reka-ui 2.12.0`, `@internationalized/date 3.12.4`. **No pin changed versus the research**; `bootstrap-vue-next` 1.2.5 / 1.3.0 / 1.4.0 are still inside the 14-day window (cutoff 2026-11-18 today), so 1.2.4 stays the pin. The research pin table stays valid until 2026-12-14. Four patch versions became eligible after the research (vite 8.3.8, plugin-vue 6.0.11, bootstrap 5.3.9, vue-router 4.6.5); feed that back to Phase 2 planning, not a blocker.
- The scratch app lived outside the repo: sources in the session scratchpad (no `node_modules`, nothing committed), installs and the Cypress 16.3.0 binary in throwaway docker volumes, which were removed. Only this file changed in the repo.

## SPIKE-02 — verdict

**SPIKE-02 verdict: GO on Rollbar 4.x. Adopt `rollbar@4.2.1` (exact) for OBS-01.** Run 2026-12-02 (plan 01-04) with Cypress 16.3.0 on `rollbar@4.2.0` **and** `rollbar@4.2.1`, plus the parity control on `rollbar@2.26.5` (the version `vue-rollbar@1.0.0` installs today). With the app's verbatim options every token/jwt/api_key sentinel is redacted to `********` on all three versions, a near-miss key is **not** scrubbed (the exact-key anchored match is unchanged), and the mandatory negative control leaks every sentinel. Redaction behaviour of 4.2.0, 4.2.1 and 2.26.5 is identical in this test (same 27 `********` markers on all three). Nothing in the Vue 2 app's redaction contract is lost by going to 4.x.

### Method

Scratch page outside the repo (no Vue, since only the Rollbar config matters), built with Vite 8.3.7 (`minify: false` for the bundle checks) and served by `vite preview`, run in the CI image (Node v24.22.3) with Cypress 16.3.0 on Electron. The three Rollbar versions were installed side by side under npm aliases (`rollbar-420`, `rollbar-421`, `rollbar-2265`, `--ignore-scripts`, exact) and selected per build with a Vite alias. The options object is copied **verbatim** from `vue/src/main.js:30-62`: the `/^[0-9a-f]{32,}$/i` token guard (not length-pinned), `captureUncaught`, `captureUnhandledRejections`, the 8 `scrubFields` (`api_key`, `apikey`, `authorization`, `jwt`, `owner_api_key`, `refresh_token`, `session_key`, `token`, appended to Rollbar's defaults, no `overwriteScrubFields`), `scrubTelemetryInputs: true`, `payload.environment`, `payload.client.javascript.source_map_enabled: false`. `vue-rollbar`'s `Vue.use` only forwards this object to `new Rollbar(config)`, so the page calls `new Rollbar(config)` directly. The access token is the placeholder `<32-hex-dummy>`, generated at runtime in the scratch page from two 16-character halves so that no 32-character hex literal exists in any file; nothing token-shaped is in this document. `payload.environment` is a dummy label and is **not** asserted (the CI `ENVIRONMENT` is not `production`).

Cypress intercepts `POST https://api.rollbar.com/api/1/item/` and replies with a stub, so no data left the machine. Per run: visit `/?mode=<m>&token=<sentinel>`, type a sentinel into a text `<input>` and blur it (DOM telemetry), click a button, `fetch('/?fetchq=1&token=<sentinel>')` (network telemetry), then `rollbar.error(new Error(...), data)` with the object below. The assertion is a substring search of the serialized request body.

### Sentinels (reusable in the permanent Phase 7 test)

15 sentinels, each a unique non-hex string `SNT_<where>_QZ<n>`:

| Where | Key / place |
|-------|-------------|
| top-level custom data | `token`, `jwt`, `api_key`, `apikey`, `authorization`, `owner_api_key`, `refresh_token`, `session_key` |
| nested custom data | `nested.token`, `nested.deep.jwt`, `nested.deep.api_key` |
| case-insensitivity | `Token` (capital T) |
| typed `<input>` value | typed with `cy.type`, then blur (telemetry `dom` input event) |
| `?token=` query of the page URL | `/?mode=<m>&token=<sentinel>` (request URL and navigation telemetry) |
| `?token=` query of a `fetch` URL | network telemetry |

Near-miss keys that must **not** be scrubbed: `access_token_x`, `token_x`, `x_token` (values `NEAR_<key>_QZ<n>`).

### Results (all measured)

| Variant | Package | Mode | Sentinels leaked / 15 | `********` markers | Near-misses kept (3 of 3 expected) | Verdict |
|---------|---------|------|-----------------------|--------------------|-----------------------------------|---------|
| 4.2.0 | `rollbar@4.2.0` | verbatim options | **0** | 27 | 3 of 3 | PASS |
| 4.2.0 | `rollbar@4.2.0` | negative control | **15** | 0 | 3 of 3 | LEAKS (as required) |
| 4.2.1 | `rollbar@4.2.1` | verbatim options | **0** | 27 | 3 of 3 | PASS |
| 4.2.1 | `rollbar@4.2.1` | negative control | **15** | 0 | 3 of 3 | LEAKS (as required) |
| parity | `rollbar@2.26.5` | verbatim options | **0** | 27 | 3 of 3 | PASS (reference) |
| parity | `rollbar@2.26.5` | negative control | **15** | 0 | 3 of 3 | LEAKS (as required) |

- **Negative control** = `scrubFields: []` and `scrubTelemetryInputs: false`, otherwise identical. It leaks **all 15** sentinels on every version, including the typed input, the page-URL `?token=` and the `fetch` `?token=`. So the test can fail, every sentinel is actually present in the payload when nothing scrubs it, and the PASS rows above are meaningful (no vacuous sentinel).
- **Anchored exact match.** `access_token_x`, `token_x` and `x_token` appear unscrubbed in the verbatim run, while `token` and `Token` are scrubbed: the scrub is a case-insensitive exact-key match, not a substring match, on 4.x as on 2.x.
- **Telemetry inputs.** With `scrubTelemetryInputs: true` the typed value does not appear in the payload; with `false` (control) it does.
- **Query strings.** Both `?token=` sentinels (page URL and `fetch` URL) are gone with `scrubFields` including `token`, and present without it.

### Bundle resolves the browser entry

Built with `minify: false` and read from the bundle's `// node_modules/...` region markers:

| Version | Rollbar source files bundled | `src/browser/*` | `src/server/*` | Entry |
|---------|------------------------------|-----------------|----------------|-------|
| 4.2.0 | 41 | 13 (`rollbar.js`, `core.js`, `telemetry.js`, `transport/fetch.js`, `transport/xhr.js`, ...) | **0** | `exports["."].browser.import` = `./src/browser/rollbar.js` |
| 4.2.1 | 41 | 13 | **0** | same |
| 2.26.5 | UMD | n/a | **0** | `browser` field = `dist/rollbar.umd.min.js` (its `main` is `src/server/rollbar.js`, not used) |

So Vite resolves the `browser` export condition on 4.x and the `browser` field on 2.x; no server entry is bundled. Minified size of the scratch page: **85.01 kB** (27.22 kB gzip) on 4.2.0 and 4.2.1 vs **80.50 kB** (25.29 kB gzip) on 2.26.5, so +4.5 kB (+1.9 kB gzip).

### 4.2.0 vs 4.2.1 and the pin

`diff -r` of the two packages' `src/` shows exactly one change: `src/defaults.js` `export const version = '4.2.1'`. `exports`, dependencies (`@rrweb/record`, `async`, `error-stack-parser-es`, `json-stringify-safe`, `lru-cache`, `request-ip`, `source-map`) and the absence of install hooks are identical. `4.2.1` is the npm `latest` dist-tag today. Both pass identically, so the choice is the newer one that already satisfies the 14-day rule.

- **Pin for OBS-01: `rollbar@4.2.1`, exact.** Published 2026-11-13, so it passed the 14-day cutoff on 2026-11-27 (today the cutoff is 2026-11-18, and it is eligible).
- **Changed versus the research:** STACK.md pinned `4.2.0`. Feed `4.2.1` back to the Phase 2 pin table before Phase 2 is planned; `4.2.0` remains an acceptable fallback (same source, same result). Re-check the cutoff and `npm view rollbar dist-tags` on the Phase 2 run date.

### Limits of this run (what it does not prove)

- The Rollbar endpoint was stubbed; the real service was never contacted, so server-side acceptance of a 4.x payload is untested here.
- Only the `rollbar.error(err, data)` path with custom data plus click, input, `fetch` and navigation telemetry was exercised. The Vue `errorHandler` hook (`vm.$options.name`, `vueInfo`), `captureUncaught`, `captureUnhandledRejections`, and Rollbar's session replay and tracing (new in 4.x, off by default) were not driven. Phase 7's permanent test should add the uncaught path and a `vueInfo`-bearing error.
- `vue-rollbar@1.0.0` itself is not used on Vue 3 (it is a Vue 2 plugin); OBS-01 wires `new Rollbar(config)` and `app.config.errorHandler` directly, which is what this spike modelled.

---

## CLEAN-01 production deploy proof (01-12, 2026-12-02)

Served-bundle symbol proof against `https://console.thinx.cloud` after rolling `thinx_vue` to the
cleaned, frozen Vue 2 build (console `e934084`, parent `cf691249`, image
`registry.thinx.cloud:5000/thinx/console:vue@sha256:5a8c3504…`). Command:

```
node scripts/check-bundle-symbols.cjs --url https://console.thinx.cloud \
  --absent apexcharts,ApexCharts,vc-container,v-calendar \
  --present amcharts,worldLow,device-map,confirm-ok
```

Result (`OK: 4 scripts scanned`, exit 0):

| Symbol | Count | Expectation |
|--------|------:|-------------|
| amcharts | 24 | present — live device map survived CLEAN-01 ✓ |
| worldLow | 8 | present — amCharts geodata ✓ |
| device-map | 36 | present ✓ |
| confirm-ok | 6 | present — shared confirm hook (01-08) ✓ |
| apexcharts | 0 | absent — dead lib removed ✓ |
| ApexCharts | 0 | absent ✓ |
| vc-container | 0 | absent — v-calendar removed ✓ |
| v-calendar | 0 | absent ✓ |

This is the CLEAN-01 production verification: a served-bundle symbol proof (changing symbols only,
per D4 — never the already-zero animejs/AnimatedNumber/usaHigh/Sparklines), not an image-digest
comparison. The 4 dead libraries are gone from the served JS and the live amCharts device map plus
the new confirm hook are present. Operator visual confirmation of the map on Dashboard + Device
Detail is the remaining human check.
