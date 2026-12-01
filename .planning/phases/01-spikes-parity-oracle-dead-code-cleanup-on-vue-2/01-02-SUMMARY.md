---
phase: 01-spikes-parity-oracle-dead-code-cleanup-on-vue-2
plan: 02
subsystem: infra
tags: [spike-05, operator-signoff, dead-code, csp, amcharts, vue2]
requires: []
provides:
  - "01-SPIKES.md: SPIKE-05 operator sign-off packet with fresh reachability and keep-list evidence"
affects: [01-03, 01-04, 01-05]
tech-stack:
  added: []
  patterns: ["fresh pre-delete reachability gate before touching a frozen production tree"]
key-files:
  created:
    - .planning/phases/01-spikes-parity-oracle-dead-code-cleanup-on-vue-2/01-SPIKES.md
  modified: []
key-decisions:
  - "Packet keeps @amcharts/amcharts4(+geodata), DeviceMap.vue and the d3-color pin on the KEEP list; CLEAN-01 removes 9 files and 4 dependencies only."
  - "D13 count is now 20 local-only commits (RESEARCH said 12); all 20 are signed and the push is a pure fast-forward."
status: partial
checkpoint: "Task 2 (checkpoint:decision, gate=blocking-human): operator go/no-go on the CLEAN-01 deletion scope"
estimate:
  tokens: 32000
actuals:
  tokens: 3500
  tasks: 1
  commits: 1
plan_head_before: 745a54a86cffd907052736c5157147622f557e7e
plan_head_after: ccfa25101d40a8d2c798f8489a450d3126259c49
duration: "~10 min"
completed: 2026-12-01
---

# Phase 1 Plan 02: SPIKE-05 operator sign-off packet Summary

`01-SPIKES.md` now holds the full SPIKE-05 sign-off packet (9-path delete list, 4 dependency removals, `main.js` edits, keep-list with the live amCharts 4 device map and d3-color pin, CSP host identities, D12 and D13), backed by freshly run reachability and keep-list gates. The operator decision (Task 2) is pending and nothing was deleted.

## Tasks

| Task | Name | Result | Commit |
|------|------|--------|--------|
| 1 (tracer) | Assemble the SPIKE-05 packet and run the gates | Done; both gates passed | `ccfa251` |
| 2 | Operator go/no-go (`checkpoint:decision`, `blocking-human`) | NOT EXECUTED: awaiting the operator | n/a |

### Task 1 results

- Reachability gate (plan verify command): the only inbound reference to the dead set is `vue/src/main.js:12` (`import layoutMixin from './mixins/layout'`), so the count excluding `main.js` is **0**. A supplementary relative-path scan found no other importer; `src/store/index.js:4 import layout from './layout'` is the Vuex `store/layout` module, not `mixins/layout`.
- Keep-list gate: `KEEPLIST_OK`. `DeviceMap.vue` references amCharts 4 and is consumed by `DeviceDetail.vue:329,342` and `Visits.vue:125,132`. The dead demo `Map/Map.vue` also matches the grep; it is deleted by CLEAN-01, leaving `DeviceMap.vue` as the sole amCharts consumer.
- All 9 delete paths and the 8 extra-orphan paths are tracked at HEAD; the extra orphans have zero inbound references.
- Tracer gate: verify commands ran green on the first execution; no expansion blocked (the only expansion is the checkpoint).

## Deviations from Plan

None in execution. One factual correction to research, recorded in the packet:

- **D13 count is stale.** RESEARCH says 12 local-only commits; at HEAD `745a54a` there are **20** (`origin/thinx-staging..HEAD`), 0 behind, all 20 good-signature signed. The extra commits are Phase 1 planning/baseline docs and plan 01-01 work. Non-`.planning` content that would ship: `dev/Dockerfile`, `vue-dev/Dockerfile`, `vue/package.json`, the two `vue/scripts/*` tooling files and the design spec.

Also noted: commitlint rejects body lines over 100 characters (first commit attempt failed and was redone with a shorter body; no hook was bypassed).

## Auth gates

None.

## Known Stubs

None. No source files were created or modified.

## Threat Flags

None. The only file added is a planning document; no network endpoint, auth path or schema change. T-01-02 is mitigated up to the operator gate (fresh reachability + keep-list grep done; blocking-human sign-off outstanding). No CSP or `default.conf` file was edited (T-01-03 accepted).

## Pending for the continuation agent (Task 2 outcome)

1. Take the operator's choice (`approve-core`, `approve-plus-orphans` or `modify`), approver and date, and fill the "Operator decision" table at the bottom of `01-SPIKES.md` (also CSP hosts confirmed, D12 adopt/modify, D13 acknowledged, CLEAN-01 cleared yes/no).
2. Commit that edit; then mark SPIKE-05 complete, advance the plan counter, and set `status: complete` in this SUMMARY.
3. If the operator chooses `approve-plus-orphans`, make sure 01-05 receives the extra-orphan list from section (e) of the packet; if `modify`, revise the packet and re-run the two gates before 01-05 starts.
4. If the operator adopts D12, schedule the `REQUIREMENTS.md` / `ROADMAP.md` wording change (new device-map requirement, CLEAN-01 text, DEFER-07, Out of Scope row) before Phase 5 planning; it is not Phase 1 implementation work.

## Self-Check: PASSED

- FOUND: `.planning/phases/01-spikes-parity-oracle-dead-code-cleanup-on-vue-2/01-SPIKES.md` (178 lines)
- FOUND: commit `ccfa251` on `thinx-staging`
- FOUND: no deleted files in `ccfa251`; no `default.conf` touched
