# Phase 2: Toolchain & Dark Delivery Skeleton - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-08
**Phase:** 2-Toolchain & Dark Delivery Skeleton
**Areas discussed:** Gluster map edit (who & when), CI wiring & branch gating, Dependency pin freshness, Placeholder page scope

---

## Gluster map edit: who & when

| Option | Description | Selected |
|--------|-------------|----------|
| Operator runs it, in-phase | Operator runs live D-15 gluster write at a Phase 2 checkpoint; Claude stages diff + verification | |
| Repo + staging now, live edit at Phase 8 | Phase 2 lands the map in the 4 in-repo files + proves dark delivery on built image/staging; live production write deferred to Phase 8 | ✓ |
| Operator runs it as final ship step | Same as in-phase but sequenced as the last Phase 2 plan | |

**User's choice:** Repo + staging now, live edit at Phase 8.
**Notes:** Isolates the one live edge touch to the cutover window. Triggered a follow-up on criterion 5 (below).

### Follow-up — criterion 5 recording

| Option | Description | Selected |
|--------|-------------|----------|
| Reinterpret: staging proves it | Keep criterion 5 but satisfy it on staging/built image in Phase 2; live proof + map introduction move to Phase 8; note as scope adjustment for planner+verifier | ✓ |
| Also update ROADMAP note | Same, plus amend the conflicting ROADMAP Phase 2 note / criteria wording before planning | |
| Reconsider — keep live edit in Phase 2 | Keep the live gluster write in Phase 2 so criterion 5 holds on the real URL | |

**User's choice:** Reinterpret — staging proves it.
**Notes:** Claude records the decision as authoritative for Phase 2 and flags the ROADMAP-note conflict for the planner; does NOT edit the ROADMAP (operator/handler change).

---

## CI wiring & branch gating

| Option | Description | Selected |
|--------|-------------|----------|
| Standalone job + staging gating | New fast `test_vue_next` job (install/build/build-env unit test/dist-contract+CSP); image build stays in existing `vue` job; gate to run on `thinx-staging` from Phase 2 | ✓ |
| Fold into Docker build only | No standalone job; Dockerfile Vue 3 stage runs build + dist tests at image-build time | |
| Keep behind thinx-console | Build/test vue/next only on the `thinx-console` feature branch; not on `thinx-staging` yet | |

**User's choice:** Standalone job + staging gating.
**Notes:** Fast feedback; keeps `thinx-staging` shippable-dark from Phase 2.

---

## Dependency pin freshness

| Option | Description | Selected |
|--------|-------------|----------|
| Lock spike-exact pins | Use the exact versions the spikes ran against; only revisit on withdrawal/security | ✓ |
| Take newest-eligible patches at plan time | Re-check 14-day rule and take newest eligible patch bumps; re-run relevant spike smoke | |
| Decide per-dependency at plan time | No blanket policy; planner weighs each dep individually | |

**User's choice:** Lock spike-exact pins.
**Notes:** Maximum reproducibility — what was proven is what ships. bootstrap-vue-next stays 1.2.4 regardless per hard constraint.

---

## Placeholder page scope

| Option | Description | Selected |
|--------|-------------|----------|
| Mounted App.vue skeleton | Real createApp + minimal Pinia + hash router with catch-all, rendering build hash/env/year via src/env.js | ✓ |
| Bare build-info page | Single static-ish component showing the three env values, no router/Pinia | |
| Skeleton + visible canary banner | Mounted App.vue with router/Pinia AND a visible 'Vue 3 canary' banner | |

**User's choice:** Mounted App.vue skeleton.
**Notes:** Exercises the full toolchain, webpack-ism guard, env + dist contract end-to-end; Phase 3 drops the shell straight in.

## Claude's Discretion

- `vue/next/` scaffold mechanics, `vite.config.js` structure beyond locked knobs, Dockerfile stage names, `build-env.cjs` module shape.
- Node version alignment for the Vue 3 build stage (floor 22.13, never Node 20; CI 24 vs Dockerfile nvm 22.15).

## Deferred Ideas

- Live production gluster write + live-URL criterion-5 proof → Phase 8.
- Held-back patch bumps (vite 8.3.8, @vitejs/plugin-vue 6.0.11, bootstrap 5.3.9, vue-router 4.6.5) → later phase / after green parity suite.
