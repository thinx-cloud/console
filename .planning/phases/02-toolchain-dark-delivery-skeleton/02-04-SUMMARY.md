---
phase: 02-toolchain-dark-delivery-skeleton
plan: 04
subsystem: ci-delivery
tags: [circleci, ci, deploy, dark-delivery]
requires:
  - phase: 02-toolchain-dark-delivery-skeleton
    provides: "02-03 dual-dist image + cookie-gated nginx map; 02-01/02-02 vue/next toolchain + gates"
provides:
  - "console .circleci/config.yml: test_vue_next job (no filter) + 'Test Vue 3 console' workflow entry"
  - "parent .circleci/config.yml: test-vue-next job on the publish branch union, wired into vue-console-registry and vue-console-hub requires"
  - "dual-dist image shipped to thinx-staging and live on console.thinx.cloud with Vue 3 dark"
affects: [Phase 8 live gluster map write + default flip]
tech-stack:
  added: []
  patterns:
    - "CI gates the publishing jobs on the Vue 3 toolchain via requires, on every branch where the image publishes"
    - "Production deploy via thinx-staging push; Vue 3 stays dark (no live nginx map)"
key-files:
  created: []
  modified:
    - .circleci/config.yml
    - ../../.circleci/config.yml (parent repo, committed there)
key-decisions:
  - "0c3d405 (nginx bump) was reworded with a 'Vue2-Freeze: security' trailer (operator decision 4) to clear the pre-push freeze guard; this rewrote all Phase-2 commit SHAs (old->new map recorded below)."
  - "Parent thinx-staging had diverged (PR #588 Slowloris/CVE-2007-6750 merged concurrently); the three parent Phase-2 commits were rebased onto it before the push."
  - "Live gluster default.conf NOT edited (D-07): production has no cookie map, so Vue 3 is dark and only Vue 2 is reachable. Live map + default flip is Phase 8."
requirements-completed: [TOOL-01, TOOL-05, TOOL-07]
status: complete
commits: 1
plan_head_before: 2050825892c914625ed0078f438d91c06fb210c0
plan_head_after: 95a509a1af539c9b818056ed6455572bb96b8a10
actuals:
  tokens: 6000
  tasks: 3
  commits: 1
completed: 2026-12-09
---

# Phase 2 Plan 04: CI wiring + dark-delivery deploy Summary

**The Vue 3 toolchain now gates the dual-dist image in both CircleCI configs, and the image is live on `console.thinx.cloud` — Vue 2 unchanged, Vue 3 dark — shipped via `thinx-staging`.**

## What was built

- **Console `.circleci/config.yml`** (submodule): a `test_vue_next` job modelled on `test_vue` (same `working_directory`, `thinxcloud/console-build-env:vue` image, `checkout`) running `cd vue/next` → `yarn install --frozen-lockfile --ignore-scripts` → `yarn test:unit` → `NODE_ENV=production yarn build` → `yarn test:contract` → `cd .. && node scripts/check-vue2-constructs.cjs`; workflow entry `Test Vue 3 console`, no `filters`, no `context`. The `vue` image job and its `--build-arg` list are unchanged.
- **Parent `../../.circleci/config.yml`**: a `test-vue-next` job mirroring `test-vue-console` (submodule fetch, then the same `vue/next` toolchain run) on the `thinx-console`/`thinx-staging`/`main` branch union, listed in the `requires` of both `vue-console-registry` and `vue-console-hub`. `build-vue-console` `--build-arg`/`docker-context` untouched.

## Task commits

| Task | Commit | Repo / scope |
| ---- | ------ | ------------ |
| 1 — console `test_vue_next` | `95a509a` | submodule `services/console` `.circleci/config.yml` |
| 2 — parent `test-vue-next` + requires | `94c25b2b` | parent `thinx-device-api` `.circleci/config.yml` (orchestrator-committed) |
| 3 — pointer bump (deploy) | `863af9b6` | parent submodule pointer → `b9b6b7f` |

(The 02-03 parent snapshot `console-default.conf.prod` is parent commit `795bfbc8`.)

## Verification

- **CI (both pipelines green):**
  - Console `thinx-cloud/console@b9b6b7f`: `Test Vue 3 console` ✅, `Test Vue console` ✅.
  - Parent `suculent/thinx-device-api@863af9b6`: `test-vue-next` ✅, `test-vue-console` ✅, `test` ✅, `test-console-classic` ✅, `console-classic-registry` ✅, `api-registry` ✅, **`vue-console-registry` ✅ (dual-dist image published)**, coveralls ✅.
  - Local pre-push: `CiPipelineGates` 30/30, `ConsoleHeaderParity` 16/16, freeze guard `check-vue2-freeze.cjs --strict` green after the reword.
- **Post-deploy served-bundle proof** (`check-bundle-symbols.cjs --url https://console.thinx.cloud`, no cookie): `amcharts=24, worldLow=8, device-map=36, confirm-ok=6` present; `apexcharts/ApexCharts/vc-container/v-calendar = 0` absent → **exit 0**. Live Vue 2 bundle unchanged, Vue 3 dark.
- **No live edge change:** no gluster `default.conf` write, no `docker service update` (D-07).

## Deploy notes

- Both repos pushed to `thinx-staging` only (never `main`); commit and push were separate operations. Swarmpit rolled console to the new image; Vue 3 ships dark because production has no cookie `map`.

## Phase-2 SHA rewrite (0c3d405 reword)

Rewording `0c3d405` to add its freeze trailer rebased the whole unpushed Phase-2 stack, so every earlier SUMMARY's recorded SHAs were superseded. Old → new (short):

| old | new | commit |
|-----|-----|--------|
| 0c3d405 | 3e14242 | fix(nginx2root): bump nginx 1.31.9 -> 1.31.10-alpine (now trailered) |
| a4a6005 | 51da236 | feat(02-01) scaffold |
| b7e3b1a | 0442cd1 | test(02-01) build-env |
| c9a3a05 | f08e583 | docs(02-01) summary |
| 84c57b7 | 26e3444 | feat(02-02) source-contract gate |
| f7735f5 | 6438ae7 | test(02-02) pins/vite |
| 9cd7072 | 5fc0c15 | test(02-02) amcharts/csp |
| f728e8e | a01f3fb | docs(02-02) summary |
| 0c09558 | 31dfb27 | feat(02-03) dual-dist image (freeze) |
| f3460e5 | 14300f4 | feat(02-03) src/default.conf |
| f8f1026 | 3130d9b | test(02-03) dockerfile gate |
| ae4cf3a | 2050825 | docs(02-03) summary |
| e7bcce3 | 95a509a | ci(02-04) test_vue_next |

The earlier SUMMARY frontmatter SHAs and the `gsd-plan-head-before-*` ledgers were refreshed to the new values in the same close-out.

## Deviations from Plan

- **Parent divergence (Rule 1, environmental):** the parent push was initially rejected because PR #588 (Slowloris / CVE-2007-6750 HTTP-server upgrade) had merged to `thinx-staging` concurrently. Resolved by rebasing the three parent Phase-2 commits onto the new tip (no conflicts; submodule pointer preserved) before the push.

## Known Stubs

None. The Vue 3 dist is now gated end-to-end in CI and shipped dark.

## Threat Flags

None new. T-02-08 (unverified pins/dist reach staging) mitigated by `test_vue_next`/`test-vue-next` gating the publish jobs with `--frozen-lockfile --ignore-scripts` + the contract suite. T-02-09 (production deploy) mitigated by the operator-gated push, separate commit/push, never `main`, no live gluster write, and the served-bundle proof.

## Operator items (surfaced)

- **D-08 / ROADMAP wording mismatch** persists: ROADMAP criterion 5 still says "gluster edit #1 happens here / on the real URL"; the live write was deferred to Phase 8 (D-07). ROADMAP wording is an operator/handler edit, not actioned here.

## Self-Check: PASSED

Console `test_vue_next` commit `95a509a` is an ancestor of the pushed submodule HEAD `b9b6b7f`; parent CI commit `94c25b2b` and pointer bump `863af9b6` are on the pushed parent HEAD. Both remotes are on `thinx-staging`. CI fully green; served-bundle proof exit 0.
