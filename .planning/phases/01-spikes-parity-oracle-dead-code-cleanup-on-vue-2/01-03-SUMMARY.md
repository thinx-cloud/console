---
phase: 01-spikes-parity-oracle-dead-code-cleanup-on-vue-2
plan: 03
subsystem: infra
tags: [spike-03, spike-04, vite, pinia, amcharts, csp, vue3-prep]
requires: [01-02]
provides:
  - "01-SPIKES.md: SPIKE-04 verdict (GO, ESM-only), SPIKE-03 verdict (GO), amCharts-4-under-Vite addendum"
affects: [01-04, phase-2, phase-5, phase-6]
tech-stack:
  added: []
  patterns: ["throwaway spikes in CI-image containers, only the verdict file committed"]
key-files:
  created: []
  modified:
    - .planning/phases/01-spikes-parity-oracle-dead-code-cleanup-on-vue-2/01-SPIKES.md
key-decisions:
  - "ESM-only Vite build; @vitejs/plugin-legacy@8.2.4 rejected (4 inline scripts the prod script-src blocks)."
  - "NODE_ENV=production goes on the vite build command only; envPrefix stays VUE_APP_."
  - "pinia@4.1.0 requires @vue/devtools-api@8.2.1 as an explicit dependency; pinia@3.0.4 fallback not needed."
  - "amCharts 4 stays for the Vue 3 device map: lazy imports resolve under Vite 8; pdfmake/xlsx/canvg excluded by an importer-scoped resolveId plugin."
status: complete
requirements-completed: [SPIKE-03, SPIKE-04]
estimate:
  tokens: 48000
actuals:
  tokens: 4000
  tasks: 3
  commits: 3
plan_head_before: d1c11d5ab861cff99f4eb844f7482d0287f34271
plan_head_after: 2095dbd2ac8a8c359328e13a94cb35b616dc5a6a
duration: "~20 min"
completed: 2026-12-01
---

# Phase 1 Plan 03: SPIKE-03 / SPIKE-04 / amCharts-under-Vite Summary

`01-SPIKES.md` now carries three measured verdicts: SPIKE-04 GO (ESM-only, `envPrefix` stays `VUE_APP_`, `NODE_ENV=production` on the command only), SPIKE-03 GO (`pinia@4.1.0` with explicit `@vue/devtools-api@8.2.1`), and the amCharts 4 addendum (three lazy imports resolve under Vite 8, about 1.0 MB raw / 281 kB gzip lazy chunk set, export deps excluded by a plugin, `chart.dispose()` runs under `beforeUnmount` in a real browser). No repo code changed and the existing SPIKE-05 sign-off was left untouched.

## Tasks

| Task | Name | Result | Commit |
|------|------|--------|--------|
| 1 (tracer) | SPIKE-04 Vite env / NODE_ENV / plugin-legacy | GO; reproduced `PROD=false DEV=true` under `NODE_ENV=development`, `PROD=true DEV=false` under command-only `NODE_ENV=production`; unprefixed var does not leak; plugin-legacy = 4 inline scripts vs 0 ESM-only | `e41a47f` |
| 2 | SPIKE-03 pinia + devtools-api under yarn classic | GO; `ERR_MODULE_NOT_FOUND` without devtools-api, ESM+CJS import OK with it, `--frozen-lockfile` from clean `node_modules` exits 0; `typescript` peer is optional | `a618684` |
| 3 | amCharts 4 under Vite addendum | GO; chunk sizes, exclusion plugin, Cypress 9.7.0 (Electron) dispose test passing | `2095dbd` |

Tracer gate (task 1): the verify command printed `SPIKE04_MEASURED` on the first run and the measured values were reproduced end to end before moving on, so expansion was not blocked.

## Key measurements

- **14-day rule:** all pins (vue 3.5.45 2026-11-05, vite 8.3.7 2026-11-09, plugin-vue 6.0.10 2026-10-10, plugin-legacy 8.2.4 2026-11-05, pinia 4.1.0 2026-10-14, devtools-api 8.2.1 2026-07-25) predate the 2026-11-17 cutoff; the research pin table stays valid until 2026-12-14.
- **Base image:** `thinxcloud/console-build-env:vue` is Node v24.22.3 / yarn 1.22.22; `vue/Dockerfile:60` still nvm-installs 22.15. `vite@8.3.7` engines `^20.19.0 || >=22.12.0` (both fine).
- **Phase 2 carry:** `vue/src/mixins/hostnames.js:22` branches on `NODE_ENV === 'development'` and is live in production only because `vue/Dockerfile:47` sets `ENV NODE_ENV=development`; it flips when Phase 2 builds with `NODE_ENV=production`.
- **amCharts 4.10.40 + geodata 4.1.32** (the repo's resolved versions): without exclusion `canvg`/`xlsx`/`vfs_fonts`/`pdfmake` are separate lazy chunks totalling 2,885,214 bytes (not tree-shaken); with the plugin they are 30-byte stubs. Vite ignores `webpackChunkName`, so the single `device-map` chunk becomes `core`/`maps`/`worldLow`/`ColorSet`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] First SPIKE-04 runtime check could not execute the bundle**
- **Found during:** Task 1
- **Issue:** running the built bundle under plain node failed (`document is not defined`, Vite's preload polyfill), so the planned "print PROD/DEV/MODE" read-back produced no output.
- **Fix:** read the replaced `import.meta.env` object literal out of the built (unminified) bundle instead; values are unambiguous.
- **Files modified:** none (scratch only).

**2. [Rule 1 - Bug] Inline-script count under-counted legacy output**
- **Found during:** Task 1
- **Issue:** the first count (`grep -v 'src='`) reported 3 for plugin-legacy because the 4th script uses `data-src=`.
- **Fix:** counted `<script>` elements with a non-empty body; result 4 inline, matching the research.

**3. [Rule 1 - Bug] Verdict text corrected before commit**
- A claim that the Dockerfile `ENV NODE_ENV` line must stay (devDependencies install) was unverified and removed; the Vite Node-range claim was replaced by the `npm view vite@8.3.7 engines` output; the chunk-name claim about `check-bundle-symbols.cjs` was corrected after grepping the script (it does not key on chunk names).

### Other notes

- commitlint rejects body lines over 100 characters; the first Task 1 commit attempt failed and was redone with shorter lines (no hook bypassed).
- The amCharts "negative control" ran the same Cypress spec on the no-exclusion build; it also passes, so it confirms the exclusion is not required for the map to work, only for build size.
- The plan said the "three amCharts export deps (d3-*)"; the excluded export deps are `pdfmake`/`xlsx`/`canvg`, and d3 is separate. Recorded precisely: only `d3-array`, `d3-geo` and `d3-geo-projection` end up in the `maps` chunk.

## Auth gates

None.

## Known Stubs

None. No source files were created or modified; the scratch `DeviceMap.vue` and its exclusion plugin lived only in throwaway containers and the session scratchpad (removed).

## Threat Flags

None. T-01-04 (plugin-legacy inline scripts vs prod CSP) mitigated by the rejection recorded in SPIKE-04. T-01-SC mitigated: scratch installs only, `--ignore-scripts`, exact pins, nothing added to the repo. Note for the scanner backlog: amCharts 4's `pdfmake` tree brings deprecated `crypto-js@4.2.0` and `jpeg-exif@1.1.4` into `yarn.lock` even though they are excluded from the bundle.

## Self-Check: PASSED

- 01-SPIKES.md contains the three new sections (grep of the plan's verify patterns printed `SPIKE04_MEASURED`, `SPIKE03_MEASURED`, `ADDENDUM_RECORDED`).
- `git status --porcelain -- vue` empty (`CLEAN_TREE`); scratch directory removed; only `01-SPIKES.md` changed.
- Commits `e41a47f`, `a618684`, `2095dbd` are ancestors of HEAD.
