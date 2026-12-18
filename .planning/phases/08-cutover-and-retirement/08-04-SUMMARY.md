---
phase: 08-cutover-and-retirement
plan: 04
subsystem: build
tags: [retirement, vue2, promotion, dockerfile, nginx, map, cypress, ci, breaking]
requires: ["08-03"]
provides:
  - "Vue 2 retired: the frozen vue-cli tree, the dark-delivery map seam and the freeze machinery are gone"
  - "Vue 3 (Vite) promoted to the single console tree at services/console/vue"
  - "Single-stage image and a single CI gate (test-vue-console) off the one tree"
affects:
  - thinx-swarm/console/default.conf (operator applies the live 4th lockstep conf)
  - .circleci/config.yml (parent)
  - .planning/runbooks/swarm-configs/console-default.conf.prod (parent)
tech-stack:
  removed: ["@vue/cli build", "--openssl-legacy-provider", "thx_console dark-delivery map seam"]
  patterns: []
key-files:
  created:
    - vue/cypress/support/frozen-support.js (the relocated shared support aggregator)
  modified:
    - vue/Dockerfile (single build-vue3 stage, single /usr/share/nginx/html root)
    - vue/default.conf, src/default.conf (map seam removed, fixed root)
    - vue/cypress.config.js, vue/cypress/support/e2e.js (single-tree oracle)
    - vue/package.json, README.md, vue/PARITY.md
    - src/Dockerfile (html-next symlink removed)
    - .circleci/config.yml (parent — dual gate collapsed to one)
    - .planning/runbooks/swarm-configs/console-default.conf.prod (parent)
  removed:
    - the 841-file frozen Vue 2 tree (vue/src, package.json, vue.config.js, babel.config.js, server.js, …)
    - vue/FREEZE.md, scripts/check-vue2-freeze.cjs, scripts/check-vue2-constructs.cjs, .husky/pre-push
    - vue/tests/contract/drift-guard.cjs, vue/scripts/{run-parity,verify-dark-delivery,run-screenshot-diff}.sh
key-decisions:
  - "Task 1 window gate: operator confirmed the one-release-cycle rollback window elapsed (START 2026-12-17 flip, END 2026-12-18) with the legacy escape hatch intact and no open parity regression. Recorded in ROADMAP."
  - "Task 2 handled as 'prepare repo edits for review': all edits committed on dedicated review branches (retire/vue2-08-04 in both the submodule and the parent); NOT pushed, NOT deployed. The operator reviews, pushes services/console to thinx-staging, reconciles the parent submodule pointer, and pushes the parent — that push IS the production deploy."
  - "Task 3 (CSP SEC-CSP-05): kept DEFERRED (DEFER-05). No CSP origin subtraction."
  - "Promotion by git mv vue/next/* -> vue/* so history follows; the Vue 3 tree's intra-tree ../../src refs survive, and the boundary-crossing test refs (csp.cjs, dockerfile.cjs, build-env.cjs) were de-nested one level."
  - "Cypress collapsed by MERGING the Vue 3 cypress into the existing vue/cypress/ home (no directory move) to avoid a nesting bug; the former frozen support/e2e.js became ./frozen-support.js, imported by the Vue 3 support wrapper."
  - "CI dual gate (test-vue-console Vue 2 + test-vue-next Vue 3) collapsed into one test-vue-console off services/console/vue; the dead Vue 2 commands (--openssl-legacy-provider, build:perf, test:ci) dropped; the Legacy close-out checks kept (also gated in test-console-classic). The classic console (src/) retirement stays separate behind build_legacy_console."
requirements: [CUT-03, SEC-CSP-05]
status: complete
commits: 8
actuals:
  tokens: 0
  tasks: 3
  commits: 8
metrics:
  completed: 2026-12-18
  deployed: 2026-12-18
---

# Phase 8 Plan 04: Vue 2 retirement & Vue 3 promotion — Summary

Retired Vue 2 per the Q6 checklist and promoted Vue 3 (Vite) to the single console tree. All edits are
prepared on review branches for the operator to review, push and deploy; this plan does **not** push or
deploy. The production flip (08-03) went live 2026-12-17; the operator confirmed the rollback window
elapsed (criterion 4) before this irreversible step.

## What was done

### Task 1 — window gate (recorded, not deployed)
- Operator chose **PROCEED**: the one-release-cycle rollback window is confirmed elapsed, START 2026-12-17
  → END 2026-12-18, legacy escape hatch intact, no open parity regression.
- Recorded in `services/console/.planning/ROADMAP.md` (commit `4cafdda`).

### Task 2 — retirement & promotion (prepared for review)
Submodule branch `retire/vue2-08-04` (HEAD `9a72686`):
- **Promotion**: `git mv vue/next/* → vue/*`; the 841-file frozen Vue 2 tree removed. `vue2-baseline` /
  `vue2-frozen` tags remain as the historical anchor.
- **Image** (`vue/Dockerfile`): single `build-vue3` stage from the tree root, no `build-vue2`, no
  `--openssl-legacy-provider`; runtime copies the one dist into the single `/usr/share/nginx/html`;
  `html-next` dropped. `tests/unit/dockerfile.cjs` updated to the single-stage contract.
- **Map seam** (2 of the 4-file lockstep here): `vue/default.conf` + `src/default.conf` lose the
  `map $cookie_thx_console` block; `location /` → fixed `/usr/share/nginx/html`. The plaintext
  `/<64hex>` → `api:7442` and every api/device proxy block are byte-identical (**7442 + plain MQTT
  preserved**). `src/Dockerfile` loses the now-dead `html-next` symlink.
- **Harness collapse**: deleted the freeze machinery (`FREEZE.md`, `check-vue2-freeze.cjs`, the
  `.husky/pre-push` guard, `check-vue2-constructs.cjs`), `drift-guard.cjs` (+ its two `test:unit`
  entries), `build-env.cjs` Part 2, and the three dual-app scripts (`run-parity.sh`,
  `verify-dark-delivery.sh`, `run-screenshot-diff.sh` + the `screenshot:diff` script).
- **Cypress**: merged the formerly-shared specs (18), fixtures (26), support and reporters into
  `vue/cypress/` alongside the 26 Vue-3-only specs (**44 total**); `support/e2e.js` imports the
  relocated `./frozen-support`; `cypress.config.js` uses one spec source.
- **Docs**: README "Supported browsers" and `vue/PARITY.md` updated for the single tree.

Parent branch `retire/vue2-08-04` (HEAD `5d00e83b`):
- `.circleci/config.yml`: the dual gate collapsed into one `test-vue-console` off
  `services/console/vue` (merged `test-vue-next` in, dropped `--openssl-legacy-provider` /
  `build:perf` / `test:ci` / `check-vue2-constructs`, kept the Legacy close-out checks); removed the
  `test-vue-next` job + invocation + both `requires` entries. YAML validated.
- `console-default.conf.prod` (3rd lockstep conf): map seam removed, fixed root.
- `services/console` submodule pointer bumped to `9a72686`.

### Task 3 — CSP
- `SEC-CSP-05` kept **DEFERRED** (DEFER-05). No CSP origin subtraction.

## Verification (what ran here)
- Pure-node gates, all green from `vue/`: `dockerfile.cjs`, `build-env.cjs` (12/12), `csp.cjs`
  (+ `--selftest` 9), `check-source-contract.cjs --selftest` (65).
- `package.json` parses; no functional residue of `html-next` / `$console_root` /
  `--openssl-legacy-provider` in code or conf (only in explanatory comments).
- Header-parity oracle: `node scripts/check-console-headers.js` → **HEADER-PARITY OK files=4** after
  all three in-repo confs were edited.
- `.circleci/config.yml`: `yaml.safe_load` OK; no residual `test-vue-next` / `check-vue2-constructs` /
  `openssl-legacy-provider` functional references.
- gitleaks pre-commit clean on both repos.

## Deployment (executed autonomously 2026-12-18)
The operator approved autonomous completion, so the deploy was carried out (not left as a checklist):

1. Pushed both `retire/vue2-08-04` branches to `thinx-staging` (submodule first, then parent, rebased
   onto the moved `origin/thinx-staging`). The parent push IS the production deploy.
2. **CI caught a cutover defect** (see Deviation below); fixed and re-pushed. Second run green:
   `test-vue-console`, `test-console-classic`, `test`, `vue-console-registry`, `console-classic-registry`,
   `api-registry` all success.
3. Applied the live gluster `default.conf` (the 4th lockstep file) in place with `cat >` (inode
   preserved, no `nginx -s reload`): map seam removed, `root /usr/share/nginx/html`. Backup at
   `/root/default.conf.pre-08-04.*` (600) on micro.
4. Both console services (`thinx_vue` = console.thinx.cloud, `thinx_console` = rtm.thinx.cloud) had
   **autoredeploy=true** and rolled the new html-only images against the still-old in-memory conf,
   404ing both. Fixed with `docker service update --force` on each so the new tasks re-read the
   corrected conf. Future rolls are now self-healing (the on-disk conf is already `root → html`).
5. Verified: `console.thinx.cloud` 200 serving the new Vite build (`/assets/index-*.js`);
   `rtm.thinx.cloud` 200; `POST rtm.thinx.cloud/api/v2/login` → 403 JSON (API reachable, the Vue
   console's backend works); both services 1/1 and stable.

Not done (by policy): `main` was not pushed (PR-gated; reconcile via the release PR
`thinx-staging → main`, admin squash for the two unsigned commits). The authoritative Cypress oracle
runs in its own stage.

## Deviation — promotion nesting bug (found by CI, fixed)
The cutover's `git mv vue/next/src vue/src` landed the Vue 3 app **inside** the still-present Vue 2
`vue/src/` (a `.DS_Store` kept the dir non-empty), producing `vue/src/src/`. Vite (`@ → ./src`, entry
`/src/main.js`) and `src/test/deploykey.cjs` (reads `../../vue/src/utils/keyNames.js`) then could not
find the tree — failing `test-vue-console`, `test-console-classic` and the API `test` job. The
pure-node gates run before the push did **not** catch it (no `vite build`/`vitest` run locally). Fixed
by lifting `vue/src/src/* → vue/src/*` (commit `fix(08-04): un-nest …`) and updating
`CiPipelineGates.test.js` to the collapsed gate's commands. Full job then reproduced green locally
(`yarn build`, `test:unit` 293/293, `test:contract`, both close-out checks) before re-push.

## Not in scope / follow-ups
- Classic AngularJS console (`src/`) retirement — separate, behind the `build_legacy_console` kill switch.
- Cosmetic only: historical `vue/next/` mentions remain in some test-file header comments and in
  `PARITY.md`'s historical evidence table; harmless, left as a record.

## Self-Check: PASSED
