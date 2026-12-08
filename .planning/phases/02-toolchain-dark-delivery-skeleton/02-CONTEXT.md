# Phase 2: Toolchain & Dark Delivery Skeleton - Context

**Gathered:** 2026-12-08
**Status:** Ready for planning

<domain>
## Phase Boundary

A Vue 3 app (`vue/next/`) builds in CircleCI from its own `package.json` and tracked
`yarn.lock` at exact, spike-verified pins, and ships **dark** inside the production image
behind a canary cookie — build/env contract preserved, production behavior unchanged.

Covers TOOL-01…TOOL-07: the `vue/next/` scaffold, `vite.config.js`, a unit-tested
`build-env.cjs`, the `src/env.js` `import.meta.env` chokepoint + dist contract test,
the dual-dist multi-stage Dockerfile, webpack-ism removal + guard, and the cookie-gated
nginx `map` (default = Vue 2).

**Not in this phase:** router guards/auth/shell/stores/primitives (Phase 3), any page port,
the live production flip, and — per the decision below — the **live production gluster write**
(moved to Phase 8). This phase is build-level + dark-delivery skeleton only.

</domain>

<decisions>
## Implementation Decisions

### Dependency pins (vue/next/package.json)
- **D-01:** Lock the **spike-exact** pins — use the versions the Phase 1 spikes actually ran
  against, not newer 14-day-eligible patches. Maximum reproducibility: what was proven is what
  ships. Only revisit a pin if it is withdrawn from the registry or carries a security advisory.
  Confirmed pins (all exact, no caret): `vue 3.5.45`, `vite 8.3.7`, `@vitejs/plugin-vue 6.0.10`,
  `bootstrap-vue-next 1.2.4`, `bootstrap 5.3.8`, `vue-router 4.6.4`, `pinia 4.1.0`,
  `@vue/devtools-api 8.2.1` (explicit — yarn-classic does not auto-install the pinia peer),
  `rollbar 4.2.1`, `cypress 16.3.0`. **No `@vitejs/plugin-legacy`** (ESM-only; SPIKE-04).
  - Patches that became 14-day-eligible after the spikes (`vite 8.3.8`, `@vitejs/plugin-vue 6.0.11`,
    `bootstrap 5.3.9`, `vue-router 4.6.5`) are **deliberately not taken** in Phase 2.
  - `bootstrap-vue-next` stays `1.2.4` regardless (ROADMAP hard constraint: bump to 1.3.0+ only
    after the 14-day rule **and** a green parity suite).

### CI wiring
- **D-02:** Add a dedicated fast **`test_vue_next`** CircleCI job — `yarn install --frozen-lockfile`
  in `vue/next/`, build, the `build-env.cjs` unit test, and the dist-contract + adapted dist-CSP
  checks. It gives fast feedback without a full image build.
- **D-03:** The **dual-dist image build stays in the existing `vue` job** — that job's Dockerfile
  builds both dists from named stages. No second image job.
- **D-04:** Gate `test_vue_next` to run on **all branches including `thinx-staging`** from Phase 2,
  so staging stays shippable-dark (every phase leaves `thinx-staging` shippable; Vue 3 is dark from
  Phase 2). (Contrast: today the `vue` image job is filtered to branch `thinx-console` only — the
  planner decides whether the image job's branch filter also needs to change for the dual-dist build
  to reach staging, or whether that stays a separate concern.)

### Dark delivery / nginx map — scope split with Phase 8
- **D-05:** In Phase 2, land the cookie `map` + root variable in the **in-repo files only**, in
  4-file lockstep: `vue/default.conf`, `src/default.conf`, and the two out-of-repo lockstep files
  (gluster-canonical `default.conf`, `console-default.conf.prod`). Cookie `thx_console` (host-only),
  default = Vue 2. Use **one `default.conf` for both dists** so the parent `check-console-headers.js`
  header-parity gate keeps working. Never add a per-`location` `add_header` (drops HSTS/CSP).
- **D-06:** **Prove dark delivery on the built image / staging** in Phase 2 — `nginx -t` passes
  against the legacy `thinx_console` image (no `html-next` present), and a cookie-vs-no-cookie request
  against the built/staging image shows Vue 2 (no cookie) vs Vue 3 at the same build hash (with cookie).
- **D-07:** **Defer the LIVE production gluster write to Phase 8.** The live `docker service update`
  D-15 edge touch on `console.thinx.cloud` is NOT performed in Phase 2. This isolates the one live
  edge change to the cutover window.
- **D-08 (criterion-5 reinterpretation — for planner + verifier):** Phase 2 success criterion 5
  ("on the real URL … the canary cookie gets the Vue 3 dist") is satisfied in Phase 2 **on staging /
  the built image**, not on `console.thinx.cloud`. The live-URL proof + the map's live introduction
  move into **Phase 8** scope (Phase 8 then owns the map introduction AND the default flip).
  - **Known conflict to resolve in planning:** this contradicts the ROADMAP Phase 2 note
    ("Gluster edit #1 … happens here, not later") and the literal wording of criterion 5. The
    operator chose the deferral but did **not** ask to amend the ROADMAP. The planner/verifier should
    treat this CONTEXT decision as authoritative for Phase 2 and surface the wording mismatch; any
    ROADMAP/criteria edit is an operator/handler change, not made here.

### Phase 2 placeholder page
- **D-09:** Ship a **real mounted `App.vue` skeleton** — `createApp` + minimal Pinia +
  `createWebHashHistory()` router with the `/:pathMatch(.*)*` catch-all — rendering the 7-hex build
  hash, environment label and build year through `src/env.js`. This genuinely exercises the toolchain,
  the webpack-ism guard, the env contract and the dist contract end-to-end, and Phase 3 drops the real
  shell straight in. (TOOL-06's catch-all is formally verified in Phase 3 when the router guards land;
  including the router here is useful groundwork, not a Phase 3 obligation pulled forward.)

### Claude's Discretion
- Exact `vue/next/` scaffold mechanics (hand-written minimal tree vs. `create-vite` then strip),
  `vite.config.js` structure beyond the locked knobs, named Dockerfile stage names, and the
  `build-env.cjs` module shape — all standard Vite/Docker, left to research/planner.
- Node version alignment for the Vue 3 build stage (the SPIKE-04 "CI runs Node 24, Dockerfile
  nvm-installs 22.15; align on one" note). Floor is **22.13** (never Node 20); both 22.13+ and 24
  satisfy `vite@8.3.7` engines (`^20.19.0 || >=22.12.0`). Planner picks; `--openssl-legacy-provider`
  and the global `@vue/cli-service` install stay in the **Vue 2 stage only**.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Locked stack pins, mechanisms & spike verdicts
- `.planning/phases/01-spikes-parity-oracle-dead-code-cleanup-on-vue-2/01-SPIKES.md` — SPIKE-01…05
  verdicts: all stack pins + publish dates, ESM-only / reject-`plugin-legacy` decision, `NODE_ENV`
  and `envPrefix` behavior under `vite build`, the pinia + explicit `@vue/devtools-api 8.2.1` peer,
  the rollbar `4.2.1` pin, the amCharts-4 export-dep exclusion plugin (Vite/Rollup form, carry to
  Phase 2 config), and base-image Node facts (CI Node 24 vs Dockerfile nvm 22.15; `NODE_ENV`
  flips `hostnames.js:22` — must become an explicit variable, not `import.meta.env.DEV`).
- `.planning/research/SUMMARY.md` and `.planning/research/STACK.md` — research stack table (pin
  source, as adjusted by the Phase 1 spikes).
- `docs/superpowers/specs/2026-11-20-vue3-migration-design.md` — approved source design (as
  corrected by `.planning/research/SUMMARY.md`).

### Build / env contract
- `vue/vue.config.js` — the build-hash precedence (`VUE_APP_BUILD_HASH`→`CIRCLE_SHA1`→git short,
  7 chars, `dev` fallback), `ENVIRONMENT`→`VUE_APP_ENVIRONMENT` (only `production` maps to
  production), and build-year logic that `build-env.cjs` must reproduce (TOOL-03). Also the
  `IgnorePlugin` amCharts exclusion to port to Vite.
- `vue/Dockerfile` — current single-stage build (base `thinxcloud/console-build-env:vue`,
  `ENV NODE_ENV=development`, `--openssl-legacy-provider`, nvm Node 22.15); Phase 2 makes it the
  dual-dist multi-stage image (TOOL-05): Vue 2 at `/usr/share/nginx/html`, Vue 3 at `/html-next`.

### CSP / nginx 4-file lockstep & edge procedure
- `vue/default.conf`, `src/default.conf` — two of the four lockstep files (gluster-canonical
  `default.conf` and `console-default.conf.prod` are outside this repo). The cookie `map` edit obeys
  the same 4-file lockstep as CSP edits.
- `../../AGENTS.md` (parent `thinx-device-api`) — D-15 gluster edit procedure, 4-file CSP lockstep,
  deploy flow (`thinx-staging` push = production deploy), `docker service update`-only edge rule.
  Read before touching any nginx/gluster file.

### Requirements / roadmap
- `.planning/ROADMAP.md` — Phase 2 entry (criteria 1–5), the v2.0 **Hard constraints** block, and
  the Phase 2 **Notes** (gluster edit, cookie `thx_console`, Node floor 22.13, webpack-ism scope).
- `.planning/REQUIREMENTS.md` — TOOL-01…TOOL-07 full text + ownership notes.

### CI
- `.circleci/config.yml` (console) — existing `test_vue` + `vue` jobs and their branch filters.
- `../../.circleci/config.yml` (parent) — the parent `test-vue-console` job that runs the suites the
  same stubbed way.

### Existing gates to adapt
- `vue/scripts/check-vue2-constructs.cjs` — the Vue-2-construct grep gate; `--root next/src` is
  report-only until `--enforce`, enforced against Vue 3 from Phase 3 (TEST-03 groundwork).
- `vue/scripts/check-bundle-symbols.cjs` — served-bundle symbol proof; note the Vite chunk-name change
  (`device-map` → `core`/`maps`/`worldLow`/`ColorSet`) if anything keys on the old chunk name.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `vue/vue.config.js` build-env block: the exact precedence/mapping logic to lift into
  `build-env.cjs` (TOOL-03) — do not re-derive, port it.
- `vue/scripts/check-vue2-constructs.cjs` and `check-bundle-symbols.cjs`: existing, Phase-1-built
  gates to point at `vue/next/` rather than reinvent.
- The current `vue/Dockerfile` deployment stage (nginx 1.31.10-alpine, unprivileged `nginx` user,
  `setcap`, `apk del curl`, `__NGINX_HOST__` sed) is the pattern the dual-dist runtime stage reuses.

### Established Patterns
- **Env prefix is `VUE_APP_` only** (never `''`), carried byte-identical through Dockerfile ARG/ENV
  and the parent CI `--build-arg` list. `src/env.js` becomes the sole `import.meta.env` reader.
- **`NODE_ENV=production` on the build command only** — the Dockerfile keeps `ENV NODE_ENV=development`
  and Vite honors it, so the production flag is passed per-command on the Vue 3 build.
- **4-file nginx lockstep** + parent `check-console-headers.js` header-parity gate; one `default.conf`
  for both dists.
- **ESM-only** runtime build, no `unsafe-eval`, no inline scripts (SEC-01 groundwork).

### Integration Points
- CI: new `test_vue_next` job in `.circleci/config.yml`; dual-dist image in the existing `vue` job.
- nginx: cookie `map` + root variable in the shared `default.conf`; `html-next` sibling root in the
  image.
- Deploy: `thinx-staging` push (console submodule → parent submodule bump) = production deploy;
  live edge/gluster touch deferred to Phase 8.

</code_context>

<specifics>
## Specific Ideas

- Cookie name is fixed: `thx_console`, host-only, default = Vue 2 (per research/ROADMAP).
- Dist layout is fixed: Vue 2 `/usr/share/nginx/html`, Vue 3 `/html-next`; flipping which dist is
  served needs no image rebuild.
- `nginx -t` must also pass against the legacy `thinx_console` image (no `html-next` present).

</specifics>

<deferred>
## Deferred Ideas

- **Live production gluster write** (the D-15 edge touch on `console.thinx.cloud`) and the live-URL
  proof of criterion 5 → **Phase 8** (operator decision, 2026-12-08). Phase 8 then owns both the
  map's live introduction and the default flip.
- Node-version alignment between CI (24) and the Dockerfile (nvm 22.15) is a planner call within
  Phase 2, not a separate idea — recorded under Claude's Discretion.
- Patch bumps held back by D-01 (`vite 8.3.8`, `@vitejs/plugin-vue 6.0.11`, `bootstrap 5.3.9`,
  `vue-router 4.6.5`) can be revisited in a later phase / after a green parity suite — not Phase 2.

### Reviewed Todos (not folded)
None — `todo.match-phase 2` returned zero matches.

</deferred>

---

*Phase: 2-Toolchain & Dark Delivery Skeleton*
*Context gathered: 2026-12-08*
