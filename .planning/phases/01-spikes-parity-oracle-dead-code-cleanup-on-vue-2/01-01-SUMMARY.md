---
phase: 01-spikes-parity-oracle-dead-code-cleanup-on-vue-2
plan: 01
subsystem: infra
tags: [baseline, git-tag, rollback-anchor, cypress, ci-image, vue2]
requires: []
provides:
  - "01-BASELINE.md: proven-green CI-image baseline of the Vue 2 tree (pre-edit)"
  - "Local annotated tag vue2-baseline on production commit ff1c41c (push pending operator authorization)"
affects: [01-02, 01-03, phase-07, phase-08]
tech-stack:
  added: []
  patterns: ["annotated tag as rollback anchor", "diff gate over vue+src before anchoring"]
key-files:
  created:
    - .planning/phases/01-spikes-parity-oracle-dead-code-cleanup-on-vue-2/01-BASELINE.md
  modified: []
key-decisions:
  - "vue2-baseline anchors on production ff1c41c (parent pin 83438ae7), never b9b0b10 or v1.999."
  - "Tag created annotated and unsigned (tag.gpgsign is not set); never to be moved or force-pushed once pushed."
status: partial
checkpoint: "Task 3 (human-action, blocking): operator must authorize `git push origin vue2-baseline`"
estimate:
  tokens: 34000
actuals:
  tokens: 1500
  tasks: 2
  commits: 1
plan_head_before: 473642c97a3ad81ad40f6b3abf6e54f6b42d981d
plan_head_after: 1dce01aac4b84976e73a2e6bcf34e9477cec2e3b
duration: "~12 min (dominated by the 280 s build and 3m41s Cypress run in the CI image)"
completed: 2026-12-01
---

# Phase 1 Plan 01: Baseline and vue2-baseline tag Summary

Proven-green CI-image baseline of the Vue 2 tree recorded in `01-BASELINE.md`, and an annotated `vue2-baseline` tag created locally on production commit `ff1c41c`; the tag push is held at the Task 3 operator checkpoint.

## Tasks

| Task | Name | Result | Commit |
|------|------|--------|--------|
| 1 (tracer) | Record CI-image baseline | Green end to end, recorded | `1dce01a` |
| 2 | Diff gate and annotated `vue2-baseline` tag | Tag created locally on ff1c41c, gate passed | no file change (git tag object `6c43b3d`) |
| 3 | Authorize and push the tag | NOT EXECUTED: blocking human-action checkpoint | n/a |

### Task 1: baseline (all expected figures matched RESEARCH)

Command: `bash vue/scripts/ci-image-run.sh 'yarn test:unit && yarn build:perf && yarn test:ci'`, exit 0, CI image `thinxcloud/console-build-env:vue` (Node v24.22.3).

- `yarn test:unit`: 500 `ok` lines, `selftest: 24 passed, 0 failed`.
- `yarn build:perf`: JS 9.17 MiB raw / 3.23 MiB gzip, CSS 622.07 KiB raw / 90.77 KiB gzip, "All performance budgets passed." Two non-fatal WARNs: the amCharts `device-map` chunks exceed the per-route 976.56 KiB asset budget by 71.48 KiB (pre-existing on production).
- `yarn test:ci` (Cypress 9.7.0, Electron 100): 17 specs, 100 tests / 90 passing / 0 failing / 10 pending (the `Cypress.env`-gated live-API tests: `admin.spec.js` 4, `login.spec.js` 6).

Tracer gate: the verify command re-ran green on the first execution; no expansion was blocked.

### Task 2: diff gate and tag

- `git merge-base --is-ancestor ff1c41c HEAD`: true.
- `git diff --name-only ff1c41c HEAD -- vue src` lists exactly `vue/package.json`, `vue/scripts/check-bundle-symbols.cjs`, `vue/scripts/ci-image-run.sh`.
- `git cat-file -t vue2-baseline` = `tag`; `git rev-parse 'vue2-baseline^{commit}'` = `ff1c41c2fa4b8fb433b50d5895686e48a1efefc6` (equals `git rev-parse ff1c41c`).
- Tag message: "Vue 2.6 console, production state before the v2.0 Vue 3.5 migration (parent pin 83438ae7, console ff1c41c, vue/package.json 2.2.0)".
- Not pushed. The post-tag diff gate re-run still lists exactly the same three files (backstop truth satisfied).

## Deviations from Plan

None. The plan executed as written. Two environment notes, not deviations:

- Cypress reports the 10 live-API tests as "Pending" rather than "Skipped"; the count (10) matches the plan's expectation.
- The plan frontmatter note `[HEAD=3-files EXPECT==3-files @f526174]` refers to an older HEAD; the gate was re-verified at the current HEAD `473642c`/`1dce01a` and still lists exactly three files.
- A stale ledger file `gsd-plan-head-before-01-01` from the earlier halted attempt (base `54e9ce2`) existed; it was reset to `473642c` (this run's start) so `commits:` measures only this run (1 commit). The earlier-run tooling commits (`53a7478`, `4729344`) are not counted here.

## Auth gates

None.

## Known Stubs

None. No source files were created or modified.

## Threat Flags

None. No new network endpoints, auth paths or schema changes.

## Pending for the continuation agent (Task 3)

1. Operator authorizes the tag push. Then, as its own separate Bash call (never combined with a commit): `git push origin vue2-baseline` (no `--force`).
2. Verify: `git ls-remote --tags origin refs/tags/vue2-baseline` returns the tag object `6c43b3d803d6ad87420ae42b9543df32acb11e8a`, and its peeled `^{}` entry is `ff1c41c2fa4b8fb433b50d5895686e48a1efefc6`.
3. Optional (A1): operator may add the running console image digest (`docker service inspect`) to `01-BASELINE.md`.
4. After the push: advance the plan counter (`state.advance-plan`), mark CLEAN-03 part 1 progress (CLEAN-03 itself also needs the freeze guard from a later plan, so do not mark it fully complete), and set `status: complete` in this SUMMARY.

## Self-Check: PASSED

- FOUND: `.planning/phases/01-spikes-parity-oracle-dead-code-cleanup-on-vue-2/01-BASELINE.md`
- FOUND: commit `1dce01a`
- FOUND: annotated tag `vue2-baseline` -> `ff1c41c`
