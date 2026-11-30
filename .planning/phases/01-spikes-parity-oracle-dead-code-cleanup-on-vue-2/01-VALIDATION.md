---
phase: "1"
slug: "spikes-parity-oracle-dead-code-cleanup-on-vue-2"
# status lifecycle: draft (seeded by plan-phase) → validated (set by validate-phase §6)
# audit-milestone §5.5 distinguishes NOT-VALIDATED (draft) from PARTIAL (validated + nyquist_compliant: false) (#2117)
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-11-30"
---

# Phase 1 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.
> Phase 1 runs on the **existing Vue 2 test infrastructure** — no new framework is
> installed here (that lands in `vue/next` in later phases). Spikes are throwaway and
> are validated by their recorded go/no-go verdict, not by shipped tests.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | node:test / custom `.cjs` harness (`vue/tests/unit/*.cjs`) + Cypress (parity oracle) |
| **Config file** | `vue/package.json` scripts (`test:unit`, `cy:test`); Cypress moves `cypress.json` → `cypress.config.js` (TEST-01) |
| **Quick run command** | `cd vue && LC_ALL=C yarn --silent test:unit` |
| **Full suite command** | `cd vue && yarn test:unit && yarn cy:test:ci` (Cypress via the CI image / Node 24, not local Node 25) |
| **Estimated runtime** | ~26s for `test:unit`; Cypress suite additional |

---

## Sampling Rate

- **After every task commit:** Run `cd vue && LC_ALL=C yarn --silent test:unit`
- **After every plan wave:** Run the full suite (unit + Cypress)
- **Before `/gsd-verify-work`:** Full suite must be green on the cleaned Vue 2 app
- **Max feedback latency:** ~30s (unit); Cypress on wave boundaries

---

## Per-Task Verification Map

> Seeded scaffold — the planner fills concrete task IDs/commands per PLAN.md. Phase 1
> requirements and their verification shape:

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 1-01-01 | 01 | 0 | CLEAN-03 | — | N/A | manual | `git tag -n vue2-baseline` (annotated tag on prod `b9b0b10`) | ✅ | ⬜ pending |
| 1-01-02 | 01 | 1 | CLEAN-01 | — | N/A | unit | `cd vue && yarn test:unit` (green after 9 files + 6 deps removed; `amcharts` gone from built bundle) | ✅ | ⬜ pending |
| 1-01-03 | 01 | 1 | CLEAN-02 | — | N/A | unit | `cd vue && yarn test:unit` + grep: no `{{ x \| filter }}` in `vue/src` | ✅ | ⬜ pending |
| 1-01-04 | 01 | 1 | SPIKE-01..05 | — | N/A | manual | spike verdict packet recorded in phase dir (go/no-go evidence) | ✅ | ⬜ pending |
| 1-01-05 | 01 | 2 | TEST-01 | — | N/A | e2e | `cd vue && yarn cy:test:ci` green under Cypress 16, selectors on `data-cy` only | ❌ W0 | ⬜ pending |
| 1-01-06 | 01 | 2 | TEST-03(gw) | — | N/A | e2e | seeded-violation self-test: `[Vue warn]` hook + construct grep gate demonstrably fail | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] Cypress upgraded to `16.3.0` and `cypress.config.js` created (TEST-01) — enables the parity-oracle run
- [ ] `[Vue warn]`-fails-test Cypress hook + Vue-2-construct CI grep gate wired, each with a seeded self-test (TEST-03 groundwork)

*Existing `test:unit` infrastructure already covers CLEAN-01/CLEAN-02 regression. The two items above are the only new validation scaffolding Phase 1 adds.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Spike go/no-go verdicts | SPIKE-01..05 | Throwaway scratch work in a Docker/scratch dir; nothing ships, so there is no shipped test | Record each verdict + evidence in the phase dir; planner lists the exact spike to run |
| Operator sign-off to delete dead code | SPIKE-05 / CLEAN-01 | Operator decision under the Vue 2 freeze | Operator confirms the delete list (incl. the extra-orphans question) before CLEAN-01 runs |
| `vue2-baseline` tag is the rollback anchor | CLEAN-03 | Git tag creation is a one-shot manual act | `git tag -a vue2-baseline b9b0b10` before any edit |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 30s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
