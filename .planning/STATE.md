---
gsd_state_version: "1.0"
milestone: v2.0
milestone_name: Vue 3.5 Migration
current_phase: 01
current_phase_name: Spikes, Parity Oracle & Dead-Code Cleanup (on Vue 2)
status: executing
stopped_at: Completed 01-13-PLAN.md
last_updated: "2026-12-02T15:50:46.823Z"
last_activity: 2026-12-02
last_activity_desc: Phase 01 execution started
state_head: 88b954a5388a1f53cf70b0bf3caedc81614beeff
progress:
  total_phases: 8
  completed_phases: 0
  total_plans: 13
  completed_plans: 11
  percent: 0
---

# Project State

## Project Reference

See: `.planning/PROJECT.md` (updated 2026-11-23 after starting milestone v2.0)

**Core value:** Device owners can fully manage their IoT fleet through the Vue console without ever needing the legacy AngularJS UI.
**Current focus:** Phase 01 — Spikes, Parity Oracle & Dead-Code Cleanup (on Vue 2)

## Current Position

Phase: 01 (Spikes, Parity Oracle & Dead-Code Cleanup (on Vue 2)) — EXECUTING
Plan: 11 of 13
Status: Executing Phase 01
Last activity: 2026-12-02 — Phase 01 execution started

Progress: [░░░░░░░░░░] 0%

## Performance Metrics

**Velocity:**
- Total plans completed: 0
- Average duration: -
- Total execution time: 0.0 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| - | - | - | - |

*Updated after each plan completion*
**Per-Plan Metrics:**

| Plan | Duration | Tasks | Files |
|------|----------|-------|-------|
| Phase 01 P01 | 12min | 2 tasks | 1 files |
| Phase 01 P02 | 10min | 1 tasks | 1 files |
| Phase 01 P02 | ~15 min | 2 tasks | 2 files |
| Phase 01 P03 | 20min | 3 tasks | 1 files |
| Phase 01 P05 | 25min | 2 tasks | 15 files |
| Phase 01 P06 | 20min | 2 tasks | 7 files |
| Phase 01 P04 | ~1h 20m | 4 tasks | 1 files |
| Phase 01 P07 | 35min | 3 tasks | 12 files |
| Phase 01 P08 | ~2h | 3 tasks | 26 files |
| Phase 01 P09 | 25min | 3 tasks | 8 files |
| Phase 01 P10 | 40min | 3 tasks | 14 files |
| Phase 01 P13 | 25min | 2 tasks | 10 files |

## Milestones

- ✅ **v1.999 Vue Console Feature-Parity GA** (shipped 2026-05-27): `.planning/MILESTONES.md`, `.planning/milestones/v1.999-ROADMAP.md`
- 🚧 **v2.0 Vue 3.5 Migration** (started 2026-11-23): `.planning/ROADMAP.md`, `.planning/REQUIREMENTS.md`, `.planning/research/SUMMARY.md`

## Accumulated Context

### Decisions

Full log in PROJECT.md Key Decisions. Recent decisions affecting v2.0:

- [v2.0]: Rewrite-at-parity on Vue 3.5 + Vite in `vue/next/` (Approach C strangler, no `@vue/compat`); Vue 2 frozen to security-only.
- [v2.0]: Whole-app cutover via cookie-gated nginx `map` over one dual-dist image (hash router rules out `location` strangling). Vue 3 ships dark from Phase 2.
- [v2.0]: Phases 1-8 renumbered fresh. Research "Phase 4" view groups split into Roadmap Phases 5 (fleet: CRUD, Devices, Detail) and 6 (History, Profile/Admin, Transformers, Dashboard) to isolate the two research-flagged pages and keep 2-5 criteria per phase.
- [v2.0]: TEST-03, SEC-01 and STATE-01 are owned by Phases 7, 7 and 4 respectively; their groundwork lands earlier (Phase 1 gates, Phase 2-3 build/CSP, Phase 3 shell stores).
- [Phase 01]: Phase 1 must be re-planned against production ff1c41c: keep @amcharts/amcharts4(+geodata) (live DeviceMap.vue on Dashboard+DeviceDetail); only pages/Visits/components/Map demo is dead; fix view->pages paths; post-deploy symbol-gone proof uses apexcharts/v-calendar/vc-container + confirm-ok, never amcharts; anchor baseline on ff1c41c. Plan 01-01 Task 2 (scripts/check-bundle-symbols.cjs, scripts/ci-image-run.sh) already committed & tree-independent.
- [Phase 01]: vue2-baseline annotated tag created locally on production ff1c41c (diff gate: only 3 tooling files differ); push gated on operator (01-01 Task 3).
- [Phase 01]: Plan 01-02: SPIKE-05 packet keeps amCharts4(+geodata), DeviceMap.vue and the d3-color pin; CLEAN-01 = 9 files + 4 deps. D13 is now 20 local commits (signed, fast-forward), not 12. Operator go/no-go pending.
- [Phase 01]: SPIKE-05 approve-core: CLEAN-01 deletes 9 files + 4 deps only; amCharts4, DeviceMap.vue, deviceGeo.js, d3-color pin kept; extra orphans deferred
- [Phase 01]: D12 adopted: new Vue 3 device-map requirement (Device Detail Phase 5, Dashboard Phase 6), amCharts 4 via lazy imports; CSP hosts unchanged in Phase 1
- [Phase 01]: SPIKE-04: ESM-only Vite build, plugin-legacy rejected (4 inline scripts vs prod CSP); NODE_ENV=production on the build command only; envPrefix stays VUE_APP_
- [Phase 01]: SPIKE-03: pinia@4.1.0 needs @vue/devtools-api@8.2.1 as explicit dependency; pinia@3.0.4 fallback not needed
- [Phase 01]: SPIKE-04 addendum: amCharts 4 via lazy imports works under Vite 8; exclude pdfmake/xlsx/canvg with an importer-scoped resolveId plugin (about 1.0 MB raw lazy device-map chunks)
- [Phase 01]: 01-05: CLEAN-01 deleted core 9 dead files + 4 deps; amCharts 4, DeviceMap, deviceGeo and d3-color pin kept and guarded by dead-code-guard.cjs; extra orphans stay deferred
- [Phase 01]: 01-06: template filters converted to same-body methods (not computed); guard detects filters via compiled _f() calls
- [Phase 01]: SPIKE-01 GO: bootstrap-vue-next 1.2.4 with createBootstrap() + BApp + app.runWithContext(useModal) works from a router guard; port hide as hide(undefined, id); declarative b-modal show/hide by id need get(id) or v-model
- [Phase 01]: SPIKE-02 GO: rollbar 4.2.0/4.2.1 redact identically to 2.26.5 under the verbatim main.js options, negative control leaks; adopt rollbar@4.2.1 exact for OBS-01 (STACK pinned 4.2.0)
- [Phase 01]: 01-07: Cypress 16.3.0 on Vue 2; TS Cypress files converted to JS (typescript stays ~4.5.5); skip gates via Cypress.expose booleans, secrets via cy.env
- [Phase 01]: 01-08: cy.confirmOk/confirmCancel wait for the enclosing button to be enabled (BV disables msgBox buttons while transitioning; a click on the data-cy span inside a disabled button is silently swallowed)
- [Phase 01]: 01-08: unit-test mocks normalise VNode confirm titles to text; never assert directly on a VNode (a failed equality prints its circular tree and OOMs)
- [Phase 01]: 01-09: History panes are data-cy wrapper divs inside each b-tab; tabs use title-link-attributes
- [Phase 01]: 01-10: warn gate ships enforcing (FAIL_ON_VUE_WARN unset enforces); suite total pinned at 104 tests / 0 failing / 10 skipped
- [Phase 01]: 01-10: construct gate default next/src enforces, explicit --root is report-only unless --enforce
- [Phase 01]: 01-13: Enviros delete confirm covered by one new test inside enviros.spec.js (suite now 105/95/10); Apikeys/Channels have no spec and Repositories has no delete confirm, none invented

### Pending Todos

None yet.

### Blockers/Concerns

- [Phase 1]: Operator sign-off needed before deleting dead components (SPIKE-05). Note `Visits.vue` is the live Dashboard, only its `Map`/`Calendar`/`AreaChart` children are dead.
- [Phase 1]: bootstrap-vue-next 1.2.4 vs 1.3.0 and pinia 4.1.0 vs 3.0.4 are spike-gated; Phase 2 pins wait on the verdicts.
- [Phase 7-8]: Rollback window length (suggested at least 7 days), gluster-file ownership and the browser target are undecided operator calls.
- [Docs]: REQUIREMENTS.md said 39 requirements; the file actually defines 50. `store/index.js` registers 14 Vuex modules, not the 17 STATE-01 cites (17 = files in `store/`). Resolve the wording in Phase 4 planning.
- [Housekeeping]: `.planning/state.json` is stale (still lists the 11 v1.999 phases). It is per-session, gitignored and regenerated by gsd tooling. v1.999's `.planning/phase-N` directories are still at the planning root; the roadmap analyzer ignores them (no collision with v2.0 phase numbers).
- [Phase 1 / plan 01-01] Production runs console ff1c41c (parent thinx-staging 83438ae, 2026-11-19), not b9b0b10: device map (DeviceMap.vue, uses amCharts) is live on Dashboard and DeviceDetail. vue2-baseline target, CLEAN-01 amcharts removal and the baseline need operator re-decision.
- [Phase 1 HALT 2026-11-30] Phase 1 was planned against stale ref b9b0b10; production (origin/thinx-staging=ff1c41c, parent pin 83438ae7) ships a LIVE device map (DeviceMap.vue, deviceGeo.js) that USES @amcharts/amcharts4(+geodata). CLEAN-01 would delete live deps; rollback anchor + 'amcharts gone' gate are invalid. Local thinx-staging diverged: 12 ahead / 9 behind origin. Needs re-anchor to ff1c41c + Phase 1 re-plan before execution resumes. Plan 01-01 Task 2 (bundle checker + CI runner) committed (4729344, 53a7478) and is tree-independent.

## Deferred Items

Items acknowledged and deferred at milestone close, most recent first:

| Category | Item | Status | Deferred At | Milestone |
|----------|------|--------|-------------|-----------|
| carry-over | DASH-04 zip-download walk (blocked on `OPS-builder-broken`) | Deferred | 2026-05-27 | v1.999 |
| carry-over | PROF-04 non-admin negative case (needs a non-admin account) | Deferred | 2026-05-27 | v1.999 |

## Cross-Project Touchpoints

- **Parent monorepo** (`thinx-device-api`, two levels up from this submodule): Vue console is a submodule. Deploy unit is a submodule bump pushed to the parent's `thinx-staging` (a push is the production deploy). Parent `AGENTS.md` holds ssh, deploy-flow and nginx/CSP lockstep rules; read it before Phase 2 and Phase 8.
- **Gluster `default.conf`** is shared with legacy `thinx_console`; edit in 4-file lockstep (see ROADMAP hard constraints).
- **`.planning/v1.x-backlog.md`**: v1.x candidates, out of scope for v2.0.

## Session Continuity

Last session: 2026-12-02T16:45:00Z (paused ~17:43 CET; operator asked to resume autonomously after 22:00 CET)
Stopped at: 01-12 deploy DONE and committed (1f63094); paused before Phase-01 completion gates.
Resume file: None (handoff is this note + the scheduled task prompt)

State at pause:
- 01-11 COMPLETE (freeze guard + hook + FREEZE.md + test:unit chain; vue2-frozen tag on e934084, pushed/force-updated on origin). Guard fixed for CI (no-git -> warn+exit0 non-strict).
- 01-12 COMPLETE (automated): production deploy done. console thinx-staging=e934084; parent thinx-staging=cf691249 (submodule -> e934084); thinx_vue rolled to image …5a8c3504 (converged). CI green gate passed (0 failing, 10 skipped). Served-bundle symbol proof PASSED (apexcharts/ApexCharts/vc-container/v-calendar=0; amcharts=24/worldLow=8/device-map=36/confirm-ok=6), recorded in 01-SPIKES.md.
- All 13 Phase-01 plans now have SUMMARYs. Local thinx-staging is 1 commit ahead of origin (1f63094, docs-only; NOT pushed — a .planning-only push would trigger a wasteful console rebuild and is unnecessary).

Next action (autonomous resume): finish Phase 01 completion gates with `/gsd-execute-phase 01` (it finds all plans summarized -> resumes at the phase gates: aggregate_results -> verify_phase_goal [code review + verifier] -> update_roadmap/phase.complete -> transition). NO production writes remain. The ONE open human item is operator visual confirmation that the amCharts device map renders on console.thinx.cloud Dashboard + a Device Detail page — record it as an open UAT item, do NOT block phase completion on it (the positive symbol proof already passed). Do not push the docs-only commit to thinx-staging. Then report Phase 01 complete and the next phase (Phase 02).
