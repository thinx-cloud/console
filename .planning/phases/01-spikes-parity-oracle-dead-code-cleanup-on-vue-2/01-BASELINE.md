# Phase 1 Baseline: Vue 2 console parity reference (pre-edit)

Recorded by plan 01-01 Task 1, before any `vue/` source edit in Phase 1. This is the
reference the dead-code cleanup, filter removal and Cypress upgrade are measured against.

## Anchors

| Item | Value |
|------|-------|
| Console HEAD at run time | `473642c` (branch `thinx-staging`) |
| Production anchor (console) | `ff1c41c` (`ff1c41c2fa4b8fb433b50d5895686e48a1efefc6`) |
| Production anchor (parent pin) | `83438ae7` (`83438ae7838b9b82b36be39f5debb7731a67bac6`, parent `origin/thinx-staging`, pins console `ff1c41c`) |
| `vue/package.json` version | `2.2.0` |
| `vue2-baseline` tag target | `ff1c41c` (created locally in Task 2, push gated by Task 3) |
| Stale anchors NOT used | `b9b0b10`, `v1.999` (the stale anchor that halted Phase 1 on 2026-11-30) |

Verified this run: parent `git ls-tree origin/thinx-staging services/console` prints
`160000 commit ff1c41c2fa4b8fb433b50d5895686e48a1efefc6`, and `git merge-base --is-ancestor ff1c41c HEAD` is true.

## Command

```
bash vue/scripts/ci-image-run.sh 'yarn test:unit && yarn build:perf && yarn test:ci'
```

CI image: `thinxcloud/console-build-env:vue`, id
`sha256:a572d455793a7aac5fbf028035c4c9730e2b73125476da1e5de53ad1e253839f`, Node v24.22.3, yarn 1.22.22.
Overall exit code: **0** (the chained command short-circuits, so a 0 means all three exited 0).

## Results

| Command | Exit | Result |
|---------|------|--------|
| `yarn test:unit` | 0 | 500 `ok` lines; `selftest: 24 passed, 0 failed` |
| `yarn build:perf` | 0 | `All performance budgets passed.` (2 non-fatal WARNs, see below) |
| `yarn test:ci` | 0 | `All specs passed!` 100 tests / 90 passing / 0 failing / 10 pending / 0 skipped, 03:41 |

### yarn test:unit

- 500 `ok` lines on stdout, final line `selftest: 24 passed, 0 failed`.
- Matches the RESEARCH expectation exactly.

### yarn build:perf (bundle sizes)

| Metric | Measured | Budget (`perf-budget.json`) |
|--------|----------|-----------------------------|
| JS total | 9.17 MiB raw / 3.23 MiB gzip | 10.15 MB raw / 3.75 MB gzip |
| CSS total | 622.07 KiB raw / 90.77 KiB gzip | within budget |
| Initial assets | 6 | |

Largest assets:

| Asset | Size raw / gzip |
|-------|-----------------|
| `js/chunk-vendors-legacy.*.js` (initial) | 2.27 MiB / 655.84 KiB |
| `js/chunk-vendors.*.js` (initial) | 2.15 MiB / 614.63 KiB |
| `js/app-legacy.*.js` (initial) | 1.37 MiB / 746.25 KiB |
| `js/app.*.js` (initial) | 1.33 MiB / 739.93 KiB |
| `js/device-map-legacy.*.js` (async) | 1.02 MiB / 276.85 KiB |
| `js/device-map.*.js` (async) | 1.02 MiB / 276.85 KiB |
| `css/app.*.css` (initial) | 504.02 KiB / 67.84 KiB |
| `css/chunk-vendors.*.css` (initial) | 118.04 KiB / 22.93 KiB |

Known non-fatal warnings in this baseline (not regressions, present on production `ff1c41c`):
- `device-map.js` and `device-map-legacy.js` (amCharts 4 lazy chunk) each exceed the 976.56 KiB per-route-asset budget by 71.48 KiB. The overall budget gate still passes.
- Sass `DEPRECATION WARNING [abs-percent]` (build noise).
- yarn peer-dependency warnings (bootstrap, sass-loader, v-calendar, vue-apexcharts, commitlint).

The bundle carries both a modern and a legacy build, so size counts double for app and vendor chunks.

### yarn test:ci (Cypress 9.7.0, Electron 100 headless, Node v24.22.3)

| Spec | Tests | Passing | Pending |
|------|-------|---------|---------|
| admin.spec.js | 4 | - | 4 |
| auth-extras.spec.js | 4 | 4 | - |
| build-log-search.spec.js | 3 | 3 | - |
| dashboard.spec.js | 8 | 8 | - |
| deep-link.spec.js | 8 | 8 | - |
| device-detail.spec.js | 14 | 14 | - |
| device-map.spec.js | 4 | 4 | - |
| devices.spec.js | 12 | 12 | - |
| enviros.spec.js | 2 | 2 | - |
| history.spec.js | 15 | 15 | - |
| login.spec.js | 8 | 2 | 6 |
| oauth-return.spec.js | 1 | 1 | - |
| profile.spec.js | 7 | 7 | - |
| repositories.spec.js | 2 | 2 | - |
| rsakeys.spec.js | 3 | 3 | - |
| support-smoke.spec.js | 3 | 3 | - |
| transformers.spec.js | 2 | 2 | - |
| **Total (17 specs)** | **100** | **90** | **10** |

The 10 pending are the `Cypress.env`-gated live-API tests (`admin.spec.js` 4, `login.spec.js` 6). They show as "Pending" in the Cypress summary rather than "Skipped"; the count matches the expected 10 skips.

## Pre-tag diff gate

`git diff --name-only ff1c41c HEAD -- vue src` lists exactly the three tracked tooling files added after production:
`vue/package.json`, `vue/scripts/check-bundle-symbols.cjs`, `vue/scripts/ci-image-run.sh`.
No `vue/src` or `src/` change exists ahead of the anchor, so `ff1c41c` is behaviourally identical to this tree.

## Rollback note

A git tag does not preserve the running image. Optional (assumption A1): record the running console image digest
from `docker service inspect` here as an image-level rollback anchor. Not captured by this plan (no swarm access
from the executor); operator may add it at the Task 3 checkpoint.
