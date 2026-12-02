---
phase: 01-spikes-parity-oracle-dead-code-cleanup-on-vue-2
plan: 12
subsystem: console-vue2-deploy
tags: [clean-01, clean-03, deploy, production, ci-image, symbol-proof, vue2]
requires: [01-11]
provides:
  - "Production console.thinx.cloud serving the cleaned, frozen Vue 2 build (console e934084)"
  - "CLEAN-01 production verification: served-bundle symbol proof recorded in 01-SPIKES.md"
  - "Parent thinx-device-api submodule pointer bumped to e934084 (cf691249)"
affects: [phase-2]
tech-stack:
  added: []
  patterns:
    - "Deploy = console thinx-staging push -> parent submodule bump -> parent thinx-staging push; CircleCI vue-console-registry builds registry.thinx.cloud:5000/thinx/console:vue"
    - "thinx_vue is digest-pinned (no auto-roll); rollout is docker service update --with-registry-auth --image <new-digest>, never restart.sh (which drops live-only secret mounts)"
    - "Deploy verified by served-bundle symbols (check-bundle-symbols --url), not image digest"
key-files:
  created: []
  modified:
    - .planning/phases/01-spikes-parity-oracle-dead-code-cleanup-on-vue-2/01-SPIKES.md
key-decisions:
  - "The green gate (Task 1) caught a defect introduced in 01-11: the freeze guard exited 2 in the CI image (tree copied without .git), failing test:unit. Fixed in e934084 (no-git -> warn + exit 0 non-strict); the vue2-frozen tag was moved onto the green commit e934084 (operator-authorized, force-updated on origin) so the frozen boundary is the commit proven green with empty drift."
  - "Console thinx-staging was a clean fast-forward (ff1c41c..e934084, 62 ahead/0 behind). The D13 12 local-only commits rode along (operator acknowledged). Parent was 36 behind origin; fast-forwarded to 83438ae7 preserving the in-progress base submodule edit (d4251bbf, an x/net CVE bump), then only the services/console pointer was staged and committed (cf691249)."
  - "thinx_vue serves console.thinx.cloud and was digest-pinned to 95a7ca44; rolled to the new 5a8c3504 digest via docker service update (converged). Swarmpit did not auto-roll (expected — digest pin)."
requirements-completed: [CLEAN-01, CLEAN-03]
open-verification:
  - "human: operator confirms the amCharts device map renders on console.thinx.cloud Dashboard and a Device Detail page, and nothing is visually broken by the dead-code removal (positive symbol proof already passed)."
status: complete
estimate:
  tokens: 36000
actuals:
  tokens: 18000
  tasks: 3
  commits: 2
plan_head_before: 997d07e
plan_head_after: e93408461989b6dea2a0448c68f6fecf1442eed9
duration: "~45 min (two CI-image green-gate runs, guard fix + re-tag, 3-push deploy, CircleCI build watch, service roll, symbol proof)"
completed: 2026-12-02
---

# Phase 1 Plan 12: Production deploy of the cleaned, frozen Vue 2 console Summary

`console.thinx.cloud` now serves the cleaned, frozen Vue 2 build. The final commit was proven green in the CI image (`test:unit && build:perf && test:ci`: 105 tests, 95 passing, 0 failing, 10 pending), deployed via the AGENTS.md flow (console `thinx-staging` push → parent submodule bump → parent `thinx-staging` push → CircleCI `vue-console-registry` → `docker service update` of `thinx_vue`), and proven live by a served-bundle symbol proof. CLEAN-01's production verification and the CLEAN-03 freeze/ship cycle are complete.

## Tasks

| # | Task | Result |
|---|------|--------|
| 1 (tracer) | Final pre-deploy green gate in the CI image | First run RED — caught the 01-11 freeze guard erroring on the CI image's `.git`-less copy (exactly the gate's purpose). Fixed (`e934084`), re-tagged `vue2-frozen`, re-ran: **0 failing, 10 skipped** ✓ |
| 2 (checkpoint:human-action) | Authorize + run the production deploy | Operator pre-authorized. Console `ff1c41c..e934084`; parent bump `cf691249`; parent `83438ae7..cf691249`. CircleCI `vue-console-registry` built & pushed `thinx/console:vue@sha256:5a8c3504…`; `thinx_vue` rolled to it (converged) |
| 3 (auto) | Post-deploy symbol proof + operator map check | Symbol proof PASSED (apexcharts/ApexCharts/vc-container/v-calendar=0; amcharts=24/worldLow=8/device-map=36/confirm-ok=6). Recorded in 01-SPIKES.md. Operator visual map check pending |

## What happened

- **Green gate did its job.** The first CI-image run failed solely because 01-11's freeze guard exited 2 when run on the container's copy of the tree (no `.git`). Fixed the guard to treat "no git repo" like an unresolvable tag (warn + exit 0 non-strict, fatal only under `--strict`), added a no-git selftest case (16/16), and — per the operator — moved `vue2-frozen` onto the fixed green commit `e934084` (force-updated on origin). Re-ran the gate: green.
- **Deploy.** Three separate pushes, never `main`. Console FF `ff1c41c..e934084` (carried the 12 D13 commits; pre-push `--strict` guard passed, tag on HEAD). Parent was 36 behind origin — fast-forwarded to `83438ae7` while preserving the unrelated in-progress `base` submodule edit (`d4251bbf`), then committed only the `services/console` pointer (`cf691249`) and pushed.
- **Rollout.** `thinx_vue` (serves `console.thinx.cloud`) was digest-pinned, so it did not auto-roll. After CircleCI's `vue-console-registry` pushed `thinx/console:vue@sha256:5a8c3504…`, rolled the service with `docker service update --with-registry-auth --image <digest> thinx_vue` (converged). No `restart.sh` (would drop live-only secret mounts).
- **Proof.** Served-bundle symbol proof against the production URL: 4 dead libraries absent, live amCharts device map + new confirm hook present. Recorded in 01-SPIKES.md.

## Verification

- CI image: `test:unit && build:perf && test:ci` → 0 failing, 10 skipped ✓
- Deploy: console + parent `thinx-staging` tips updated; `thinx_vue` image = `…5a8c3504` (converged) ✓
- `check-bundle-symbols.cjs --url https://console.thinx.cloud --absent apexcharts,ApexCharts,vc-container,v-calendar --present amcharts,worldLow,device-map,confirm-ok` → `OK`, exit 0 ✓
- **Open (human):** operator confirms the device map renders on Dashboard + Device Detail and nothing is visually broken.

## Follow-ups noted (not blocking this plan)

- The gluster `thinx.yml` for `thinx_vue` still pins the old `95a7ca44` digest; update it to `5a8c3504` so a future `restart.sh` uses the deployed image (AGENTS.md "edit the yml to match"). Left to the operator / a follow-up since it is a gluster edit outside this repo.

## Self-Check: PASSED (automated); one operator visual check open
