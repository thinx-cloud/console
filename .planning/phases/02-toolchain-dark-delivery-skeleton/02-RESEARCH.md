# Phase 2: Toolchain & Dark Delivery Skeleton - Research

**Researched:** 2026-12-08
**Domain:** Vite 8 / Vue 3.5 build toolchain, multi-stage Docker dual-dist image, cookie-gated nginx `map`, CircleCI wiring
**Confidence:** HIGH (every mechanism below was built or run in a scratch project this session; the open items are wording/ownership questions, not technical unknowns)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Lock the **spike-exact** pins — use the versions the Phase 1 spikes actually ran against, not newer 14-day-eligible patches. Maximum reproducibility: what was proven is what ships. Only revisit a pin if it is withdrawn from the registry or carries a security advisory. Confirmed pins (all exact, no caret): `vue 3.5.45`, `vite 8.3.7`, `@vitejs/plugin-vue 6.0.10`, `bootstrap-vue-next 1.2.4`, `bootstrap 5.3.8`, `vue-router 4.6.4`, `pinia 4.1.0`, `@vue/devtools-api 8.2.1` (explicit — yarn-classic does not auto-install the pinia peer), `rollbar 4.2.1`, `cypress 16.3.0`. **No `@vitejs/plugin-legacy`** (ESM-only; SPIKE-04).
  - Patches that became 14-day-eligible after the spikes (`vite 8.3.8`, `@vitejs/plugin-vue 6.0.11`, `bootstrap 5.3.9`, `vue-router 4.6.5`) are **deliberately not taken** in Phase 2.
  - `bootstrap-vue-next` stays `1.2.4` regardless (ROADMAP hard constraint: bump to 1.3.0+ only after the 14-day rule **and** a green parity suite).
- **D-02:** Add a dedicated fast **`test_vue_next`** CircleCI job — `yarn install --frozen-lockfile` in `vue/next/`, build, the `build-env.cjs` unit test, and the dist-contract + adapted dist-CSP checks. It gives fast feedback without a full image build.
- **D-03:** The **dual-dist image build stays in the existing `vue` job** — that job's Dockerfile builds both dists from named stages. No second image job.
- **D-04:** Gate `test_vue_next` to run on **all branches including `thinx-staging`** from Phase 2, so staging stays shippable-dark. (Contrast: today the `vue` image job is filtered to branch `thinx-console` only — the planner decides whether the image job's branch filter also needs to change for the dual-dist build to reach staging, or whether that stays a separate concern.)
- **D-05:** In Phase 2, land the cookie `map` + root variable in the **in-repo files only**, in 4-file lockstep: `vue/default.conf`, `src/default.conf`, and the two out-of-repo lockstep files (gluster-canonical `default.conf`, `console-default.conf.prod`). Cookie `thx_console` (host-only), default = Vue 2. Use **one `default.conf` for both dists** so the parent `check-console-headers.js` header-parity gate keeps working. Never add a per-`location` `add_header` (drops HSTS/CSP).
- **D-06:** **Prove dark delivery on the built image / staging** in Phase 2 — `nginx -t` passes against the legacy `thinx_console` image (no `html-next` present), and a cookie-vs-no-cookie request against the built/staging image shows Vue 2 (no cookie) vs Vue 3 at the same build hash (with cookie).
- **D-07:** **Defer the LIVE production gluster write to Phase 8.** The live `docker service update` D-15 edge touch on `console.thinx.cloud` is NOT performed in Phase 2. This isolates the one live edge change to the cutover window.
- **D-08 (criterion-5 reinterpretation — for planner + verifier):** Phase 2 success criterion 5 ("on the real URL … the canary cookie gets the Vue 3 dist") is satisfied in Phase 2 **on staging / the built image**, not on `console.thinx.cloud`. The live-URL proof + the map's live introduction move into **Phase 8** scope. Known conflict: this contradicts the ROADMAP Phase 2 note ("Gluster edit #1 … happens here, not later") and the literal wording of criterion 5. The operator chose the deferral but did **not** ask to amend the ROADMAP. The planner/verifier should treat this CONTEXT decision as authoritative for Phase 2 and surface the wording mismatch; any ROADMAP/criteria edit is an operator/handler change, not made here.
- **D-09:** Ship a **real mounted `App.vue` skeleton** — `createApp` + minimal Pinia + `createWebHashHistory()` router with the `/:pathMatch(.*)*` catch-all — rendering the 7-hex build hash, environment label and build year through `src/env.js`. (TOOL-06's catch-all is formally verified in Phase 3 when the router guards land.)

### Claude's Discretion
- Exact `vue/next/` scaffold mechanics (hand-written minimal tree vs. `create-vite` then strip), `vite.config.js` structure beyond the locked knobs, named Dockerfile stage names, and the `build-env.cjs` module shape — all standard Vite/Docker, left to research/planner.
- Node version alignment for the Vue 3 build stage (the SPIKE-04 "CI runs Node 24, Dockerfile nvm-installs 22.15; align on one" note). Floor is **22.13** (never Node 20); both 22.13+ and 24 satisfy `vite@8.3.7` engines (`^20.19.0 || >=22.12.0`). Planner picks; `--openssl-legacy-provider` and the global `@vue/cli-service` install stay in the **Vue 2 stage only**.

### Deferred Ideas (OUT OF SCOPE)
- **Live production gluster write** (the D-15 edge touch on `console.thinx.cloud`) and the live-URL proof of criterion 5 → **Phase 8** (operator decision, 2026-12-08). Phase 8 then owns both the map's live introduction and the default flip.
- Node-version alignment between CI (24) and the Dockerfile (nvm 22.15) is a planner call within Phase 2 (recorded under Claude's Discretion).
- Patch bumps held back by D-01 (`vite 8.3.8`, `@vitejs/plugin-vue 6.0.11`, `bootstrap 5.3.9`, `vue-router 4.6.5`) can be revisited in a later phase / after a green parity suite — not Phase 2.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| TOOL-01 | `vue/next/` scaffold, own `package.json` + tracked `yarn.lock`, exact pins | Pin table verified on registry + installed in scratch (all 10 resolve to the exact pin); **root `.gitignore:12` ignores `yarn.lock`, needs `!vue/next/yarn.lock`**; `--ignore-scripts` install verified; `engines` guard verified |
| TOOL-02 | `vite.config.js`: `envPrefix` incl. `VUE_APP_`, hash-router-compatible output, `server.proxy`, `assetsInlineLimit: 0`, no plugin-legacy | Full config shape built + asserted via `resolveConfig` (Code Examples 1, 6) |
| TOOL-03 | Unit-tested `build-env.cjs` reproducing vue.config.js hash/env/year logic | Pure-function port written; 15-case test incl. a parity oracle that runs the frozen `vue.config.js` passed (Code Examples 2, 3) |
| TOOL-04 | `src/env.js` sole `import.meta.env` reader; no `process.env` in dist; dist contract asserts `PROD` true | Measured: constant-folding marker technique, no `process.env` in dist even with libs imported; dist-contract script red on a `NODE_ENV=development` build, green on production (Code Examples 4, 5) |
| TOOL-05 | Multi-stage Dockerfile: dual dist, `NODE_ENV=production` on build command only, named stages, `.dockerignore` `**/node_modules` | Skeleton built end-to-end into an image, `nginx -t` inside it; `.dockerignore` semantics proven by experiment (Code Example 7) |
| TOOL-06 | Webpack-isms removed + a gate that stops them returning | Source-contract gate written with self-test (Code Example 5); Vue 2 inventory of what Phase 3/5 must convert (2 `require.context`, 2 `require(`, ~84 extensionless imports) |
| TOOL-07 | Dark behind cookie `map` (default Vue 2); both dists in image; no rebuild to flip | `map` + `root $console_root` verified with nginx: no cookie = Vue 2, cookie = Vue 3, `nginx -t` OK without `html-next`, header parity gate stays green (Code Example 8) |
</phase_requirements>

## Summary

Everything this phase needs is standard Vite 8 / Docker / nginx machinery, and I built and ran each mechanism in a scratch project (outside the repo) inside the real CI image `thinxcloud/console-build-env:vue` (Node 24.22.3, yarn 1.22.22). The pinned set installs cleanly with `yarn install --frozen-lockfile --ignore-scripts` (285 packages, `yarn audit` 0 vulnerabilities, only warning is `bootstrap`'s optional `@popperjs/core` peer). The measured facts that shape the plan: (1) `import.meta.env.PROD` folds to a compile-time constant, so a one-line marker (`import.meta.env.PROD ? 'thx-mode:prod' : 'thx-mode:dev'`) in `src/env.js` makes "PROD is true" checkable by grepping the dist, and it fails loudly on a `NODE_ENV=development` build; (2) no `process.env` survives in the dist even with `vue`, `pinia`, `vue-router`, `rollbar`, `bootstrap-vue-next` and the amCharts 4 lazy imports bundled; (3) the oxc minifier emits **backtick** string literals, so any dist grep for a build value must accept `"`, `'` and `` ` ``; (4) a bare `import.meta.env` reference inlines every `VUE_APP_*` value (including the Rollbar token) and defeats constant folding, so `src/env.js` must read properties one by one.

The delivery side is equally mechanical. A shared `env` stage carrying the byte-identical ARG/ENV block, two build stages (`build-vue2` with the existing nvm/legacy-provider RUN untouched, `build-vue3` on the base image's Node 24 with no nvm), and the nginx runtime stage with `COPY --from` for both dists works and `nginx -t` passes inside the built image. The cookie `map` plus `root $console_root;` in a single `default.conf` leaves the parent `check-console-headers.js` gate green (its parser starts at the first `server {`, so the `map` block above it is invisible to it), serves Vue 2 with no cookie and Vue 3 with `thx_console=next`, and `nginx -t` succeeds against a bare nginx image that has no `html-next`.

Four planning hazards are NOT in CONTEXT.md and need decisions: (a) **the root `.gitignore` ignores `yarn.lock`** (only `!vue/yarn.lock` is whitelisted), so `vue/next/yarn.lock` would silently stay untracked; (b) **the Vue 2 freeze guard covers `vue/Dockerfile`, `vue/default.conf` and `vue/.dockerignore`** (everything under `vue/` except `vue/next/`), so those edits need a `Vue2-Freeze:` trailer, and the guard **already fails today** on the unpushed commit `0c3d405` (nginx bump, no trailer), which also blocks the strict pre-push hook; (c) **the deploy image is built by the parent repo's `build-vue-console` job** (branches `thinx-console`, `thinx-staging`, `main`), not by the console repo's `vue` job (branch `thinx-console` only), so the dual-dist reaches staging with no filter change, but the new fast job must also exist in the parent config to gate it; (d) the **`console-default.conf.prod` snapshot lives in the parent repo** and is defined as a bit-exact copy of the live gluster file, which D-05 (edit it in lockstep) and D-07 (do not touch live) pull in opposite directions.

**Primary recommendation:** Build `vue/next/` hand-written (no `create-vite`) with the verified config in Code Examples; put all new gates inside `vue/next/` (they are outside the freeze scope); touch only `vue/Dockerfile`, `vue/default.conf`, `vue/.dockerignore` in the frozen tree (one commit with a `Vue2-Freeze:` trailer); edit `src/default.conf` and the two parent-repo/CI files separately; and prove D-06 by running the built image standalone (no gluster mount) with `docker exec … wget --header 'Cookie: …'`.

## Project Constraints (from AGENTS.md and project memory)

No `./CLAUDE.md` exists in the console repo (global `~/.claude/CLAUDE.md` only holds SSH aliases). The parent `../../AGENTS.md` and project memory carry these directives that bind this phase:

- **Deploy flow:** push `services/console` to `thinx-staging`, update the parent submodule pointer, push the parent to `thinx-staging`; CircleCI builds; Swarmpit rolls out. A `thinx-staging` push **is** the production deploy; `services/console` keeps `main` and `thinx-staging` at the same commit; never push the parent to `main` directly. Commit and push go in **separate Bash calls**.
- **Edge changes** are `docker service update` only (never `restart.sh` / `docker stack deploy`); the live gluster edit follows D-15 and is **deferred to Phase 8** here. `/mnt/gluster/deployment/swarm` on micro is a git checkout; edit in the workstation repo and ff-merge, never in place.
- **Never add per-`location` `add_header`** (it drops HSTS/CSP); the 4-file nginx lockstep and `scripts/check-console-headers.js` gate apply to the map edit too.
- **No secrets in logs/commits**; `npm run setup:secret-hook` installs gitleaks on staged changes; allowlist entries need a comment. `thinxcloud/console` is **public on Docker Hub** (memory: console-image-publishing), so any local verification image is built with **no token build args**, and no new secret-bearing ARG/ENV may be introduced (the build-arg list stays byte-identical).
- **Subagent prompts must forbid env-dumping commands** (`export`, `env`, `set`, bare `printenv`).
- Conventional commits are enforced (`.husky/commit-msg` runs commitlint); `.husky/pre-push` runs `node vue/scripts/check-vue2-freeze.cjs --strict`.
- Plaintext device port 7442 / plain MQTT stay (not touched by this phase). The swarm is "staging-grade" but `thinx-staging` still deploys production; there is no separate staging environment, so "prove on staging" (D-06/D-08) means **run the built image standalone**, not the live service.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Deriving build hash / env label / year | Build tooling (Node, `build-env.cjs`) | — | Pure build-time derivation; values are inlined as `import.meta.env.VUE_APP_*` constants. Never a runtime concern. |
| Exposing env to app code | Browser app (`src/env.js` only) | — | Single chokepoint; the app never touches `process.env`. |
| Choosing which dist a request gets | CDN/Static tier (nginx `map` on `$cookie_thx_console`) | — | Hash router means nginx only ever sees `GET /`; the cookie picks the static root. No API or app involvement. |
| Serving both dists + headers/CSP | CDN/Static tier (one `default.conf`) | — | One server-level header set for both dists; parity gate enforces it. |
| API proxying (`/api`, `/device`, 64-hex) | CDN/Static tier (nginx locations) | API / Backend | Unchanged; the cookie also reaches the API, which ignores it. |
| Dev-time API access | Dev server (`vite` `server.proxy`) | — | Replaces vue-cli `devServer.proxy`; dev only. |
| Dist correctness gates | CI (Node scripts) | Docker build stage | Contract/CSP/source gates run in both `test_vue_next` and the Vue 3 build stage. |

## Standard Stack

### Core (all exact, locked by D-01; versions re-verified against the registry this session)

| Library | Version | Purpose | Notes |
|---------|---------|---------|-------|
| vue | 3.5.45 | Runtime | `[VERIFIED: npm view]` published 2026-11-05 (SPIKE-04 table); not deprecated |
| vite | 8.3.7 | Build/dev server | `[VERIFIED: npm view]` engines `^20.19.0 \|\| >=22.12.0`; published 2026-11-09 (SPIKE-04) |
| @vitejs/plugin-vue | 6.0.10 | SFC compiler | `[VERIFIED: npm view]` engines `^20.19.0 \|\| >=22.12.0`; published 2026-10-10 (SPIKE-04) |
| vue-router | 4.6.4 | Hash router (D-09) | `[VERIFIED: npm view]` |
| pinia | 4.1.0 | Store (D-09) | `[VERIFIED: npm view]`; needs explicit `@vue/devtools-api` (SPIKE-03) |
| @vue/devtools-api | 8.2.1 | pinia peer | explicit dependency, yarn classic does not install peers |
| bootstrap-vue-next | 1.2.4 | UI (Phase 3) | installed, not imported in Phase 2 |
| bootstrap | 5.3.8 | CSS (Phase 3) | installed, not imported in Phase 2; yarn warns about its `@popperjs/core` peer (benign per SPIKE-01) |
| rollbar | 4.2.1 | Error reporting (Phase 3) | installed, not imported in Phase 2 |
| cypress | 16.3.0 | E2E (Phase 3) | engines `^22.0.0 \|\| ^24.0.0 \|\| >=26.0.0`; has an install-time binary download, skipped by `--ignore-scripts` |

Installed versions printed from `node_modules/*/package.json` after `yarn install --frozen-lockfile --ignore-scripts`: vue 3.5.45, vite 8.3.7, @vitejs/plugin-vue 6.0.10, pinia 4.1.0, vue-router 4.6.4, @vue/devtools-api 8.2.1, rollbar 4.2.1, bootstrap-vue-next 1.2.4, bootstrap 5.3.8, cypress 16.3.0 `[VERIFIED: scratch install in thinxcloud/console-build-env:vue, 2026-12-08]`.

### Supporting
None for Phase 2. Deliberately **not** added: `sass` (no SCSS until Phase 3 UI-04), `unplugin-vue-components` (Phase 3, pin `32.1.0` from SPIKE-01), `vitest` / `@vue/test-utils` (Phase 4, TEST-02), `eslint*` (Phase 3+). All Phase 2 tests are plain Node scripts, matching the existing `vue/tests/unit/*.cjs` harness, so no test-framework install risk.

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Hand-written scaffold | `create-vite` then strip | `create-vite` pulls template deps/versions that fight D-01; the tree is ~10 files. Hand-write. |
| Vitest for build-env test | plain Node `assert` `.cjs` | Matches the Vue 2 harness, zero new deps, runs in <1 s. Vitest arrives in Phase 4. |
| Base-image Node 24 in the Vue 3 stage | nvm Node 22.15 (as the Vue 2 stage) | Using the base image's Node removes a `curl | bash` nvm download from the Vue 3 stage, makes CI and Docker identical, and satisfies the 22.13 floor. Guard with `engines` (verified: yarn 1 aborts with `The engine "node" is incompatible with this module`). |

**Installation (generate the lock once, commit it):**
```bash
cd vue/next
yarn install --ignore-scripts            # first time only, creates yarn.lock; package.json already carries exact versions
yarn install --frozen-lockfile --ignore-scripts   # everywhere else (CI, Docker)
```

**Version verification:** `npm view <pkg>@<ver> version engines.node deprecated` run for all ten pins on 2026-12-08: all exist, none deprecated. `yarn audit` on the scratch lock (285 packages): **0 vulnerabilities**. Newer registry versions exist (vite 8.4.2 latest, 8.3.8 eligible, etc.) and are intentionally not taken (D-01).

## Package Legitimacy Audit

| Package | Registry | Age (pinned release) | Downloads/wk | Source Repo | Seam verdict | Disposition |
|---------|----------|----------------------|--------------|-------------|--------------|-------------|
| vue | npm | 3.5.45 = 2026-11-05 | 28.4M | github.com/vuejs/core | SUS (`too-new`) | Approved by D-01 (see note) |
| vite | npm | 8.3.7 = 2026-11-09 | 312M | github.com/vitejs/vite | SUS (`too-new`) | Approved by D-01 |
| @vitejs/plugin-vue | npm | 6.0.10 = 2026-10-10 | 17.0M | github.com/vitejs/vite-plugin-vue | SUS (`too-new`) | Approved by D-01 |
| vue-router | npm | 4.6.4 = 2025-12-11 | 14.5M | github.com/vuejs/router | SUS (`too-new`) | Approved by D-01 |
| pinia | npm | 4.1.0 = 2026-10-14 | 8.2M | — | OK | Approved |
| @vue/devtools-api | npm | 8.2.1 = 2026-07-25 | 23.1M | — | OK | Approved |
| bootstrap-vue-next | npm | 1.2.4 = 2026-11-10 | 101k | github.com/bootstrap-vue-next/bootstrap-vue-next | SUS (`too-new`) | Approved by D-01 |
| bootstrap | npm | 5.3.8 = 2025-08-26 | 8.6M | github.com/twbs/bootstrap | SUS (`too-new`) | Approved by D-01 |
| rollbar | npm | 4.2.1 = 2026-11-13 | 677k | — | SUS (`too-new`) | Approved by D-01 |
| cypress | npm | 16.3.0 = 2026-11-10 | 8.0M | — | SUS (`too-new`) | Approved by D-01 |

`gsd-tools query package-legitimacy check --ecosystem npm …` was run. Every SUS reason is the single string `too-new`, and the signal it used is the **package's latest publish timestamp** (e.g. vite 2026-12-08, vue 2026-12-03, bootstrap-vue-next 2026-12-07), not the age of the pinned release. All pinned releases are 14+ days old as of the Phase 1 spike runs (publish dates in 01-SPIKES.md), each pin was installed and exercised in the Phase 1 spikes, the operator locked them (D-01), `postinstall` is `null` for all except cypress (binary download, skipped by `--ignore-scripts`), and `npm view <pkg>@<pin> deprecated` is empty for all ten. **Packages removed (SLOP): none. Packages flagged SUS: 8 of 10.**
The protocol would add a `checkpoint:human-verify` per SUS package. Because the SUS verdict is an artifact of "latest release is recent" on actively released projects and every pin is operator-locked and previously proven, **recommended disposition: one consolidated human-verify checkpoint on the generated `yarn.lock`** (confirm the ten top-level resolved versions equal the D-01 list; the `pins.cjs` test in Code Example 9 automates that). The orchestrator may overrule this deviation from per-package checkpoints.

## Architecture Patterns

### System Architecture Diagram

```
 BUILD TIME (one Dockerfile, build context = services/console/vue)
 ┌──────────────────────────────────────────────────────────────────────────────┐
 │ stage env  (FROM thinxcloud/console-build-env:vue)                           │
 │   ARG/ENV contract (byte-identical)  +  ENV NODE_ENV=development            │
 │        │                                   │                                 │
 │        ▼                                   ▼                                 │
 │ stage build-vue2 (frozen)           stage build-vue3 (new)                   │
 │  ENV NODE_OPTIONS=--openssl-…        COPY next/package.json + yarn.lock      │
 │  nvm 22.15, global cli-service       yarn install --frozen-lockfile          │
 │  yarn build, test:csp:dist           --ignore-scripts                        │
 │        │ /home/node/build/dist       COPY next/ + default.conf               │
 │        │                             NODE_ENV=production yarn build          │
 │        │                             && test:contract && test:csp:dist       │
 │        │                                   │ /home/node/build-next/next/dist │
 │        ▼                                   ▼                                 │
 │ stage runtime (nginx:1.31.10-alpine)                                         │
 │   /usr/share/nginx/html       <- Vue 2 dist                                  │
 │   /usr/share/nginx/html-next  <- Vue 3 dist                                  │
 │   /etc/nginx/conf.d/default.conf (map + root $console_root), sed host, nginx -t
 └──────────────────────────────────────────────────────────────────────────────┘

 REQUEST TIME (hash router: nginx only sees GET /, assets, and the API paths)
 browser ──▶ nginx :80
              │  http level:  map $cookie_thx_console $console_root
              │                  default → /usr/share/nginx/html       (Vue 2)
              │                  "next"  → /usr/share/nginx/html-next  (Vue 3)
              ├─ location /            root $console_root      ──▶ static dist
              ├─ location ~* ^/api/    proxy_pass api:7442     (CSP hidden, unchanged)
              ├─ location ~* ^/device/ proxy_pass api:7442
              ├─ location ~ 64-hex     proxy_pass api:7442
              └─ location = /50x.html  root /usr/share/nginx/html (fixed)
 PRODUCTION TODAY: the gluster file is bind-mounted over this conf and has NO map
                   → Vue 3 is unreachable (dark) until Phase 8 edits the gluster file.
```

### Recommended Project Structure
```
services/console/
├── .gitignore                    # ADD  !vue/next/yarn.lock   (line 12 ignores yarn.lock)
├── .circleci/config.yml          # ADD  test_vue_next job + workflow entry (no branch filter)
├── src/default.conf              # ADD  map + root $console_root   (legacy conf, lockstep)
└── vue/                          # FROZEN except the three files below (need Vue2-Freeze trailer)
    ├── Dockerfile                # named stages, build-vue3, COPY --from, nginx -t
    ├── default.conf              # map + root $console_root
    ├── .dockerignore             # node_modules/ -> **/node_modules  (+ **/dist)
    └── next/                     # NEW, outside the freeze scope
        ├── package.json          # "type":"module", exact pins, engines >=22.13, no "prepare"
        ├── yarn.lock             # tracked
        ├── index.html            # Vite root entry, no inline script
        ├── vite.config.js
        ├── build-env.cjs
        ├── public/favicon.ico    # copy of vue/public/favicon.ico
        ├── src/{main.js,env.js,App.vue,router.js,stores/build.js}
        └── tests/
            ├── unit/{build-env.cjs,pins.cjs,ignore-amcharts.cjs,vite-config.mjs,dockerfile.cjs}
            ├── contract/{check-source-contract.cjs,dist-contract.cjs}
            └── security/csp.cjs  # adapted copy of vue/tests/security/csp.cjs
(parent repo)  .circleci/config.yml   # ADD test-vue-next + requires on both build-vue-console jobs
(parent repo)  .planning/runbooks/swarm-configs/console-default.conf.prod   # see Open Question 2
```

### Pattern 1: Derived build env as a pure function, applied once in `vite.config.js`
**What:** `build-env.cjs` exports `deriveBuildEnv(env, { gitShortHash, now })` returning only `VUE_APP_BUILD_HASH`, `VUE_APP_BUILD_YEAR`, `VUE_APP_ENVIRONMENT`; `vite.config.js` does `Object.assign(process.env, deriveBuildEnv(process.env))` before returning the config. Vite resolves the config file first and calls `loadEnv` afterwards, so the assignments reach `import.meta.env` `[VERIFIED: SPIKE-04 measured VUE_APP_CFG set inside the config reaching the bundle; reconfirmed by the scratch build where hash 0123456 / env production / year 2026 appear in the dist]`.
**When to use:** always; it is what makes the logic unit-testable without a build. See Code Examples 1-3.

### Pattern 2: Constant-folding marker for "PROD is true"
**What:** `src/env.js` contains `export const MODE_MARKER = import.meta.env.PROD ? 'thx-mode:prod' : 'thx-mode:dev';`. Vite replaces `import.meta.env.PROD` with a literal, the minifier drops the dead branch, so the dist holds exactly one of the two markers `[VERIFIED: scratch builds — NODE_ENV=development dist had only thx-mode:dev, NODE_ENV=production dist only thx-mode:prod]`.
**Anti-pattern it avoids:** `const raw = import.meta.env; raw.PROD ? …` keeps both strings (measured) and inlines every `VUE_APP_*` value.

### Pattern 3: One shared ARG/ENV stage
**What:** `FROM thinxcloud/console-build-env:vue AS env` carries the ARG/ENV block once; `FROM env AS build-vue2` and `FROM env AS build-vue3` inherit the **ENV values** (ARG declarations do not cross `FROM`, ENV does) `[VERIFIED: image built; Vue 3 stage saw VUE_APP_BUILD_HASH and the inherited NODE_ENV=development]`. This makes "ARG/ENV names byte-identical" trivially true and keeps `NODE_OPTIONS=--openssl-legacy-provider` out of the Vue 3 stage.

### Pattern 4: Verify the image standalone, from inside the container
**What:** `docker run -d <image>` then `docker exec <ctr> wget -qO- --header 'Cookie: thx_console=next' http://127.0.0.1/` `[VERIFIED: busybox wget in nginx:alpine supports --header and -S]`. Do not rely on `-p` + `curl localhost`: in CircleCI `setup_remote_docker` the daemon is remote and published ports are not reachable from the job container `[ASSUMED]`.

### Anti-Patterns to Avoid
- **`envPrefix: ''` or a bare `import.meta.env`** — inlines build-environment variables (`ROLLBAR_ACCESS_TOKEN`, etc.) / all `VUE_APP_*` values into the public bundle (SPIKE-04 measured unprefixed variables do not leak only because `envPrefix` stays `['VUE_APP_']`).
- **`NODE_ENV=production` as a Dockerfile `ENV`** — `yarn install` then drops devDependencies (vite lives there). Keep `ENV NODE_ENV=development` and pass `NODE_ENV=production` on the build command.
- **A helper `location` with its own `add_header`** (e.g. to set the canary cookie) — nginx replaces, not merges, inherited headers; HSTS/CSP vanish on that path and the parity checker reports `LOCATION-ADD-HEADER`.
- **Template-string components (`{ template: '<div/>' }`) in Vue 3 code** — need the runtime compiler, which the CSP (no `unsafe-eval`) forbids. SFCs only.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Static-asset layout / hashing | custom Rollup output config | Vite defaults (`assets/*-[hash].js`) | Keeps `perf-budget` re-baselining (Phase 7) simple; no collision with the nginx regex locations (`api`, `device`, 64-hex) `[CITED: ARCHITECTURE.md rules for the seam]` |
| Build-env precedence | a second implementation | port of `vue/vue.config.js:6-37`, with a parity test that executes the frozen file | Parity oracle already written and passing (Code Example 3) |
| amCharts export-dep exclusion | `rollupOptions.external` / `resolve.alias` | importer-scoped `resolveId` plugin from SPIKE-04 addendum | `external` leaves a bare specifier the browser cannot resolve; `alias` is not importer-scoped |
| Legacy-browser support | `@vitejs/plugin-legacy` | nothing (ESM-only) | Measured 4 inline scripts vs prod CSP (SPIKE-04) |
| Canary cookie setter | nginx helper location | `document.cookie = "thx_console=next; Path=/; Secure; SameSite=Lax"` in DevTools/bookmarklet | A helper location drops the inherited headers |
| Dev proxy | custom express server | `server.proxy` | Built in |

**Key insight:** every gate in this phase is a small Node script over text (dist, source, Dockerfile, conf). That is why all of it can run in the existing CI image in seconds with no new dependencies.

## Common Pitfalls

### Pitfall 1: `vue/next/yarn.lock` is gitignored
**What goes wrong:** `yarn.lock` is created, `git add` skips it silently, CI `--frozen-lockfile` has nothing to freeze and the Docker `COPY next/yarn.lock` fails.
**Why:** `git check-ignore -v vue/next/yarn.lock` prints `.gitignore:12:yarn.lock	vue/next/yarn.lock` `[VERIFIED: git check-ignore]`; only `!vue/yarn.lock` is whitelisted.
**How to avoid:** add `!vue/next/yarn.lock` to the root `.gitignore`; first plan task asserts `git ls-files vue/next/yarn.lock` is non-empty. (Matches project memory "only root package-lock.json is committed; SCA tools silently skip the other projects".)

### Pitfall 2: The Vue 2 freeze guard covers the Dockerfile, conf and dockerignore — and is already red
**What goes wrong:** `vue/Dockerfile`, `vue/default.conf`, `vue/.dockerignore` are in scope of `git log … -- vue ':!vue/next'`, so each commit touching them needs a trailer `Vue2-Freeze: security|rollback|parity-fix <reason>`. `node vue/scripts/check-vue2-freeze.cjs --strict` currently **FAILS**: `FAIL: 1 in-scope commit(s) since vue2-frozen lack a Vue2-Freeze: … trailer` — the commit is `0c3d405` (`fix(nginx2root): bump nginx 1.31.9 -> 1.31.10-alpine`, touches `vue/Dockerfile`), which is **not on any remote branch** (3 commits ahead of `origin/thinx-staging`). The pre-push hook (`node vue/scripts/check-vue2-freeze.cjs --strict`) will therefore block the first Phase 2 push, and `yarn test:unit` runs the same guard non-strict (a resolvable tag still fails).
**How to avoid:** a pre-flight task (operator decision, history rewrite of an unpushed commit is the operator's call) rewords `0c3d405` with `Vue2-Freeze: security nginx 1.31.10 CVE-2026-123007`. For the Phase 2 edits pick a type honestly: none of the three types describes "delivery skeleton"; `parity-fix` with a reason such as `dual-dist delivery skeleton, Vue 2 output unchanged` is the closest fit, or the operator extends the guard's pathspec to exempt these three files (itself a trailered change). Put all new gates under `vue/next/` (out of scope) and do **not** edit `vue/package.json`, `vue/scripts/*` or `vue/tests/*`.

### Pitfall 3: The deploy image is built by the parent repo, not the console `vue` job
**What goes wrong:** D-03/D-04 talk about "the existing `vue` job" (console `.circleci/config.yml`, filter `only: - thinx-console`). The job that produces `registry.thinx.cloud:5000/thinx/console:vue` for `thinx-staging` is the **parent** `build-vue-console` (filters `thinx-console`, `thinx-staging`; `requires: test-vue-console`), invoked with `docker-context: services/console/vue` and the same `--build-arg` list. A new `test_vue_next` that exists only in the console config never gates a staging deploy.
**How to avoid:** the dual-dist reaches staging with **no filter change** (the shared Dockerfile is picked up by both). Add `test-vue-next` to the **parent** config too (same branch union `thinx-console, thinx-staging, main` as `test-vue-console`, per the comment "CircleCI 2.1 skips a job whose required job is filtered out of the branch"), and add it to `requires` of `vue-console-registry` and `vue-console-hub`. Then run `node --test spec/node/CiPipelineGates.test.js` (it asserts `requires` entries resolve on every branch where the dependant runs) `[ASSUMED: not run this session]`. Console config: `test_vue` has no filters, so an unfiltered `test_vue_next` runs on every branch including `thinx-staging` (D-04 satisfied there).

### Pitfall 4: `.dockerignore` `node_modules/` only matches the context root
**What goes wrong:** `vue/next/node_modules` (from a local install) is copied into the Vue 2 stage by `COPY . .`.
**Measured:** with `node_modules/`, `/ctx/next/node_modules/x/f` **was copied**; with `**/node_modules` it was not; `**/dist` additionally removes a stale local `next/dist` `[VERIFIED: docker build experiment]`.
**How to avoid:** `**/node_modules` is the TOOL-05 requirement; add `**/dist` (a stale local dist can never be shipped; both stages rebuild it). Accepted cost: the Vue 2 stage's `COPY . .` also sees `next/`, so any `next/` change re-runs the Vue 2 stage's single `RUN` (it already reruns on any `src` change). `COPY --exclude` would avoid it but needs the `dockerfile:1.7-labs` frontend; not worth it.

### Pitfall 5: Minified literals are backtick strings
**What goes wrong:** a dist grep for `"0123456"` finds nothing and the contract test fails on a good build. The oxc minifier emits `` `0123456` ``.
**Measured:** `var Pc=\`thx-mode:prod\`,Fc=\`0123456\`,Ic=\`2026\`,Lc=\`production\`` `[VERIFIED: scratch dist]`. **How to avoid:** `hasLiteral(text, v)` accepts `"`, `'` and `` ` `` (Code Example 4).

### Pitfall 6: `NODE_ENV` flips `hostnames.js:22` when Phase 3 ports it
`vue/src/mixins/hostnames.js:22` is `if (key === 'API' && process.env.NODE_ENV === 'development') {` and is live in production today only because the Dockerfile sets `ENV NODE_ENV=development`. Phase 2 does not port it, but `src/env.js` must be designed so Phase 3 can replace it with an **explicit** variable (not `import.meta.env.DEV`, per SPIKE-04). Export the raw values only; do not export a derived "is development" flag in Phase 2.

### Pitfall 7: Asset requests need the same cookie
With the map, `/assets/index-xxxx.js` without the cookie hits the Vue 2 root and returns **404** (measured). A tab that loaded Vue 3 and then lost the cookie, or a Vue 2 tab open across the Phase 8 flip, fails on its next lazy chunk until reloaded. Not a Phase 2 defect; record it for the Phase 8 rollback runbook.

### Pitfall 8: Local-dev IPv4/IPv6 mismatch
`server.host: '127.0.0.1'` (needed so `start-server-and-test` can wait on `http://127.0.0.1:3000/`) makes `localhost:3000` (the Cypress `baseUrl`) unreachable when `localhost` resolves to `::1` first. Phase 2 has no Cypress run, so just keep `host`/`port`/`strictPort` as in Code Example 1 and note it for Phase 3.

### Pitfall 9: `curl` is not in the runtime image, and `nginx -t` order matters
The runtime stage runs `apk del curl`; use busybox `wget` for any in-image probe. Run `nginx -t` as root **after** the `sed` that substitutes `__NGINX_HOST__` and after the `user`/`pid` edits, and **before** `USER nginx` `[VERIFIED: nginx -t during image build on nginx:alpine]`.

### Pitfall 10: Do not reuse `check-bundle-symbols.cjs --url` for the cookie proof
It sends no cookie (`fetchText` sets only Cache-Control/Pragma/Accept/User-Agent). It remains the right tool for the **post-deploy Vue 2-unchanged proof** (`--url https://console.thinx.cloud`, same symbols as 01-12) and, with `--dir`, for `--absent process.env`.

## Code Examples

Everything below was run in the scratch project (CI image) unless marked otherwise. Full working copies of the scripts live in the session scratchpad `…/scratchpad/app/` (not durable; the snippets here are authoritative).

### 1. `vite.config.js` `[VERIFIED: resolveConfig test + vite build]`
```js
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { deriveBuildEnv } from './build-env.cjs';
import ignoreAmchartsExportDeps from './vite-plugins/ignore-amcharts-export-deps.js'; // or inline, see below

// Vite resolves this file before loadEnv, so these reach import.meta.env.
Object.assign(process.env, deriveBuildEnv(process.env));

export default defineConfig({
  base: '/',                                   // hash router served from the nginx root
  envPrefix: ['VUE_APP_'],                     // NEVER ''
  plugins: [vue(), ignoreAmchartsExportDeps],  // no @vitejs/plugin-legacy
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: { assetsInlineLimit: 0, sourcemap: false },
  server: {
    host: '127.0.0.1', port: 3000, strictPort: true,
    proxy: {
      '/api':    { target: 'https://console.thinx.cloud', changeOrigin: true },
      '/device': { target: 'https://console.thinx.cloud', changeOrigin: true },
    },
  },
});
```
`import { deriveBuildEnv } from './build-env.cjs'` works from an ESM config (`"type": "module"`). The vue-cli shorthand `devServer.proxy: 'https://console.thinx.cloud'` proxied everything non-static; the explicit `/api` + `/device` pair covers the app's API paths (the 64-hex and `/login`/`/logout` locations are not used by the Vue console in dev) `[ASSUMED: dev-time proxy behavior against the live host not exercised]`.

The amCharts plugin is the SPIKE-04 addendum form, ported one-to-one from `vue.config.js:48-53`. No amCharts dependency exists in Phase 2, so the plugin is inert; unit-test its predicate (`tests/unit/ignore-amcharts.cjs`: importer `…/@amcharts/amcharts4/…` + `pdfmake|xlsx|canvg` → virtual id; same specifier from an app file → `null`). **Real effect measured in the scratch project with amCharts 4.10.40 / geodata 4.1.32 added:** `canvg`, `pdfmake`, `vfs_fonts`, `xlsx` each became a 0.03 kB stub chunk; `core` 49.82 kB, `maps` 227.67 kB, `worldLow` 245.51 kB, `ColorSet` 507.18 kB (minified) `[VERIFIED: scratch build]`. Phase 5/6 adds the dependency and re-asserts those chunk sizes.

### 2. `build-env.cjs` `[VERIFIED: 15/15 tests]`
```js
'use strict';
const { execSync } = require('child_process');
const gitShort = () => execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();

// Port of vue/vue.config.js:6-37. Pure; returns only the derived values.
function deriveBuildEnv(env, opts) {
  const o = opts || {};
  const git = o.gitShortHash || gitShort;
  const now = o.now || (() => new Date());
  const out = {};
  try {
    out.VUE_APP_BUILD_HASH = (env.VUE_APP_BUILD_HASH || env.CIRCLE_SHA1 || git()).slice(0, 7);
  } catch (e) {
    out.VUE_APP_BUILD_HASH = 'dev';            // no git / not a repo (the Docker build context has no .git)
  }
  out.VUE_APP_BUILD_YEAR = env.VUE_APP_BUILD_YEAR || String(now().getUTCFullYear());
  out.VUE_APP_ENVIRONMENT = env.VUE_APP_ENVIRONMENT
    || (env.ENVIRONMENT === 'production' ? 'production' : 'development');
  return out;
}
module.exports = { deriveBuildEnv };
```
Quoted source being ported, `vue/vue.config.js:12-16` and `:35-37`: `process.env.VUE_APP_BUILD_HASH = ( process.env.VUE_APP_BUILD_HASH || process.env.CIRCLE_SHA1 || execSync('git rev-parse --short HEAD').toString().trim() ).slice(0, 7);` and `if (!process.env.VUE_APP_ENVIRONMENT) { process.env.VUE_APP_ENVIRONMENT = process.env.ENVIRONMENT === 'production' ? 'production' : 'development'; }`. The original's `catch` assigns `'dev'` only when `VUE_APP_BUILD_HASH` is falsy, which is the only state in which `execSync` ever runs, so the port's unconditional `'dev'` is equivalent.

### 3. `tests/unit/build-env.cjs` (cases, all passed)
Unit cases: env hash wins and is cut to 7; `CIRCLE_SHA1` used when `VUE_APP_BUILD_HASH` is `''`; git is the third choice; no git → `dev`; git not even called when an env hash exists; only the exact `production` maps to production (`Production`, `PRODUCTION`, ` production`, `prod`, `staging`, `''`, `undefined` → `development`); preset `VUE_APP_ENVIRONMENT` kept; UTC-year boundary via injected clock (`2030-12-31T23:30:00-05:00` → `2031`); preset year kept; input env not mutated.
**Parity oracle** (keeps the port honest until the Vue 2 file is retired in Phase 8): spawn a clean child (`env = { PATH, …vars }`, never a copy of `process.env`), preload a stub for `require('webpack')` (`Module._load` returns `{ IgnorePlugin: class {} }`) so `vue/vue.config.js` loads **without `vue/node_modules`**, then compare `{hash, year, env}` with `deriveBuildEnv` for four env tables plus the no-git/no-env `dev` case. This makes the oracle runnable in the `test_vue_next` job, which installs only `next/` `[VERIFIED: ran against the real vue/vue.config.js]`. Run the no-git cases in an `os.tmpdir()` `mkdtemp` directory (as `footer-hostnames.cjs:289-300` does).

### 4. `src/env.js` and `tests/contract/dist-contract.cjs`
```js
// src/env.js — the ONLY file allowed to read import.meta.env. Property access only, never the bare object.
export const MODE_MARKER = import.meta.env.PROD ? 'thx-mode:prod' : 'thx-mode:dev';
export const buildHash   = String(import.meta.env.VUE_APP_BUILD_HASH || '');
export const buildYear   = String(import.meta.env.VUE_APP_BUILD_YEAR || '');
export const environment = String(import.meta.env.VUE_APP_ENVIRONMENT || '');
// Phase 3 additions, same style (the full list of VUE_APP_* readers in vue/src today):
//   VUE_APP_API_HOSTNAME, VUE_APP_CONSOLE_HOSTNAME, VUE_APP_LANDING_HOSTNAME,
//   VUE_APP_CRISP_WEBSITE_ID, VUE_APP_ROLLBAR_ACCESS_TOKEN
```
`dist-contract.cjs` asserts, against `dist/`: (1) `thx-mode:prod` present and `thx-mode:dev` absent; (2) no `/\bprocess\.env\b/` in any `.js`; (3) no surviving `import.meta.env`; (4) for each of `VUE_APP_BUILD_HASH|YEAR|ENVIRONMENT`, `hasLiteral(all, deriveBuildEnv(process.env)[k])` where `hasLiteral = (t, v) => ['"', "'", '`'].some(q => t.includes(q + v + q))`; (5) hash is 7 hex unless `dev`; (6) `index.html` has exactly one `<script>`, `type="module"`, external `src`, empty body, no `nomodule`.
**Measured:** build with `NODE_ENV=development` → exit 1 (two PROD failures); `NODE_ENV=production` → `dist-contract OK: 1 js files, hash=0123456 env=production year=2026`, exit 0; wrong expected `CIRCLE_SHA1` → exit 1 `[VERIFIED]`. Run it **in the same RUN/environment as the build** so `deriveBuildEnv(process.env)` sees the same inputs.

### 5. `tests/contract/check-source-contract.cjs` (TOOL-04 + TOOL-06 gate) `[VERIFIED: 11-case self-test passes; clean tree exits 0]`
Rules over `src/**/*.{vue,js,mjs,scss,css}` after stripping comments (the `webpack-global` rule scans the raw line because magic comments live inside comments): `import-meta-env-outside-env-js`, `process-env`, `require-call` (`/\brequire\s*\(/`), `require-context`, `module-exports`, `webpack-global` (`__webpack_`, `webpackChunkName`, `webpackInclude`), `sass-tilde-import`, and `extensionless-vue-import` (for each static/dynamic specifier starting `./`, `../` or `@/`: if no file exists at the path but `<path>.vue` does, it is a violation — Vite's `resolve.extensions` does not include `.vue`). Modes: default scans `../../src`; `--root <dir>`; `--selftest` (seeded violations must go red, then green); exit 0 clean / 1 violations / 2 usage. Output is `<rule> <file>:<line>` only, never source text (same convention as `check-vue2-constructs.cjs`). Also wire `node scripts/check-vue2-constructs.cjs` from `vue/` (its default root is `next/src` and it is **enforcing** by default: `const DEFAULT_ROOT = 'next/src';`; it uses only Node built-ins so it runs without `vue/node_modules`).

### 6. `tests/unit/vite-config.mjs` — assert the resolved config `[VERIFIED: output `vite-config OK: envPrefix=["VUE_APP_"] proxy=/api,/device`]`
```js
import { resolveConfig } from 'vite';
const cfg = await resolveConfig({ root, configFile: path.join(root, 'vite.config.js') }, 'build', 'production');
assert.ok([].concat(cfg.envPrefix).includes('VUE_APP_'));
assert.ok(![].concat(cfg.envPrefix).includes(''));
assert.strictEqual(cfg.build.assetsInlineLimit, 0);
assert.strictEqual(cfg.base, '/');
assert.ok(cfg.server.proxy['/api'] && cfg.server.proxy['/device']);
assert.ok(!cfg.plugins.some((p) => /legacy/i.test(p.name)));
assert.ok(cfg.plugins.some((p) => p.name === 'vite:vue'));
```

### 7. Dockerfile skeleton `[VERIFIED: the Vue 3 + runtime half was built into an image; Vue 2 stage not rebuilt (see A9)]`
```dockerfile
# docker build -t thinx/console .

# ---- shared contract: ARG/ENV names stay byte-identical to today ----
FROM thinxcloud/console-build-env:vue AS env
ARG COMPOSE_PROJECT_NAME
# ... every existing ARG, then every existing ENV, in the existing order ...
ENV NGINX_PORT=80
ENV CACHEBUST=1
ENV NODE_ENV=development
# NODE_ENV stays development on purpose: the dist contract proves the Vue 3 build overrides it.

# ---- Vue 2 (frozen): everything below is today's stage, unchanged except FROM and the NODE_OPTIONS line ----
FROM env AS build-vue2
ENV NODE_OPTIONS=--openssl-legacy-provider
USER root
WORKDIR /home/node/build
COPY package.json ./
COPY . .
ENV NVM_DIR=/root/.nvm
ENV NODE_VERSION="22.15"
RUN bash -c '... nvm ... npm install -g npm yarn eslint node-gyp @vue/cli-service && yarn install --frozen-lockfile && yarn build && yarn test:csp:dist'

# ---- Vue 3: base-image Node (24.22.3), no nvm, no legacy provider ----
FROM env AS build-vue3
USER root
WORKDIR /home/node/build-next/next
COPY next/package.json next/yarn.lock ./
RUN yarn install --frozen-lockfile --ignore-scripts
COPY default.conf /home/node/build-next/default.conf
COPY next/ ./
RUN NODE_ENV=production yarn build && yarn test:contract

# ---- runtime ----
FROM nginx:1.31.10-alpine
ARG WEB_HOSTNAME
ENV NGINX_HOST=${WEB_HOSTNAME}
RUN apk add procps
WORKDIR /usr/share/nginx/html
COPY --from=build-vue2 /home/node/build/dist .
COPY --from=build-vue3 /home/node/build-next/next/dist /usr/share/nginx/html-next
COPY default.conf /etc/nginx/conf.d/default.conf
RUN nginx_host="${NGINX_HOST:-localhost}" \
    && sed -i "s|__NGINX_HOST__|${nginx_host}|g" /etc/nginx/conf.d/default.conf
RUN apk del curl
RUN apk add --no-cache --virtual .setcap libcap-setcap \
    && setcap cap_net_bind_service=+ep /usr/sbin/nginx \
    && apk del .setcap \
    && sed -i -e '/^user /d' -e 's|^pid .*|pid        /tmp/nginx.pid;|' /etc/nginx/nginx.conf \
    && chown -R nginx:nginx /var/cache/nginx
RUN nginx -t && test -f /usr/share/nginx/html/index.html && test -f /usr/share/nginx/html-next/index.html
USER nginx
EXPOSE 7440:80
```
In-repo facts this is derived from (opened this session): `vue/Dockerfile:46` `ENV NODE_OPTIONS=--openssl-legacy-provider`, `:47` `ENV NODE_ENV=development`, `:60` `ENV NODE_VERSION="22.15"`, `:80` `FROM nginx:1.31.10-alpine`, `:87` `COPY --from=0 /home/node/build/dist .` (must become `--from=build-vue2`; an unnamed stage index is the only reference today). `vue/.dockerignore` is two lines: `.DS_Store` and `node_modules/`. Notes: the ENV block in the `env` stage includes the Vue 2-specific `NVM_DIR`/`NODE_VERSION` lines **only in `build-vue2`**; keep `COPY default.conf` in the Vue 3 stage **after** the install layer so a conf edit does not bust the dependency cache; `test:contract` (`test:src && test:dist && test:csp:dist`) reads `../default.conf`, which is why the stage keeps the `build-next/{default.conf,next/}` layout that mirrors `vue/{default.conf,next/}` in the repo.

### 8. nginx map `[VERIFIED: nginx -t on nginx:stable-alpine for both confs, with and without html-next; curl matrix below; parity checker]`
Prepend to both `vue/default.conf` and `src/default.conf` (and to the gluster/snapshot copies when those are edited), above `server {`:
```nginx
# Dark-delivery seam (v2.0 TOOL-07). Cookie thx_console=next serves the Vue 3 dist; every other
# request (default) serves Vue 2. conf.d is included inside http{}, so map is legal at top level.
# nginx -t does not check that either root exists, so this is safe on an image without html-next.
map $cookie_thx_console $console_root {
    default  /usr/share/nginx/html;
    "next"   /usr/share/nginx/html-next;
}
```
and change only the root line in `location /` (the `50x.html` location keeps its fixed root):
```nginx
    location / {
        root   $console_root;
        index  index.html index.htm;
    }
```
Measured matrix (vue conf, both roots mounted): no cookie → Vue 2 + HSTS + CSP; `thx_console=next` → Vue 3 + HSTS + CSP; `thx_console=foo` → Vue 2; `a=b; thx_console=next; c=d` → Vue 3. Legacy-like container (no `html-next`): no cookie 200, `thx_console=next` **404** (harmless: host-only cookie, and only a user who set it). `nginx -t` exit 0 for `vue/default.conf` and `src/default.conf` on a bare nginx image. Header parity: with the map prepended to the vue conf, the src conf **and** a copy of `console-default.conf.prod`, `checkFiles(...)` returned `{ ok: true, problems: [], warnings: [] }`. Why: `parse()` begins at `source.search(/^[ \t]*server[ \t]*\{/m)` (`check-console-headers.js`, parse()), so text above the first `server {` is skipped; the canonical file also starts with `server {` today, so the map goes on the line before it.
The map target value is an allow-list of two literals, so a hostile cookie value cannot influence the filesystem path.

### 9. `tests/unit/pins.cjs` and `tests/unit/dockerfile.cjs` (static gates, run in `test_vue_next`)
`pins.cjs`: every `dependencies`/`devDependencies` spec matches `/^\d+\.\d+\.\d+$/`; the ten D-01 names equal the D-01 versions; no `@vitejs/plugin-legacy`; `"type":"module"`; `engines.node` is `>=22.13`; no `prepare`/`postinstall` script (the Vue 2 `prepare` runs `husky install`); `yarn.lock` has a `version "<pin>"` entry for each of the ten.
`dockerfile.cjs` (reads `../Dockerfile`): `NODE_ENV=production` occurs exactly once and on the same line as `yarn build` inside the `build-vue3` stage; `NODE_ENV=development` occurs once, in the `env` stage; `--openssl-legacy-provider` occurs only inside `build-vue2`; stage names `env`, `build-vue2`, `build-vue3` exist; `COPY --from=build-vue3 … /usr/share/nginx/html-next` and `COPY --from=build-vue2` exist; `.dockerignore` contains `**/node_modules`.

### 10. CircleCI `test_vue_next` (console config; add the same job to the parent config as `test-vue-next`)
```yaml
  test_vue_next:
    working_directory: /root/project/src
    docker:
      - image: thinxcloud/console-build-env:vue
    steps:
      - checkout
      - run:
          name: Vue 3 toolchain, build and contracts
          command: |
            cd vue/next
            yarn install --frozen-lockfile --ignore-scripts
            yarn test:unit
            NODE_ENV=production yarn build
            yarn test:contract
            cd .. && node scripts/check-vue2-constructs.cjs
# workflows.main.jobs:  - test_vue_next:  name: Test Vue 3 console   (no filters: runs on every branch)
# parent: same steps after the submodule fetch, `cd services/console/vue/next`; filters thinx-console, thinx-staging, main;
#         add `- test-vue-next` to requires of vue-console-registry and vue-console-hub
```
Install time in the CI image ≈ 40-90 s (frozen install measured 12-90 s depending on cache); build ≈ 1-5 s. Both are acceptable for the "fast job" intent. `--ignore-scripts` skips cypress's binary download (no `CYPRESS_INSTALL_BINARY` needed) `[VERIFIED: install + build + tests with --ignore-scripts]`.

### 11. Dark-delivery proof for D-06 (`vue/next/scripts/verify-dark-delivery.sh`, new, outside the freeze)
```bash
docker build -f vue/Dockerfile --build-arg VUE_APP_BUILD_HASH=abcdef0 -t thx-dual vue   # NO token build args: the image is public
cid=$(docker run -d --rm thx-dual)
w() { docker exec "$cid" wget -qO- "$@" http://127.0.0.1/; }
w                                      | grep -q '/js/'     # no cookie: Vue 2 layout (js/ css/ img/)
w --header 'Cookie: thx_console=next'  | grep -q '/assets/' # cookie: Vue 3 layout
# for each dist: fetch the entry script named in index.html and assert it contains abcdef0
# headers: docker exec "$cid" wget -S -qO /dev/null [--header …] http://127.0.0.1/ 2>&1 | grep -i content-security-policy  (both responses)
docker run --rm -v "$PWD/vue/default.conf:/etc/nginx/conf.d/default.conf:ro" nginx:1.31.10-alpine nginx -t   # legacy-like: no html-next
docker run --rm -v "$PWD/src/default.conf:/etc/nginx/conf.d/default.conf:ro" nginx:1.31.10-alpine nginx -t
docker rm -f "$cid"
```
(The `__NGINX_HOST__` / `__WEB_HOSTNAME__` placeholders are harmless to `nginx -t`, they are just tokens inside strings.) For the **legacy thinx_console image proper** (`registry.thinx.cloud:5000/thinx/console:swarm`, needs registry login) run the same `nginx -t` with the staged gluster conf mounted; the bare-nginx variant is equivalent for `-t` purposes because `-t` never stats the roots `[VERIFIED: passes with no html-next]`.

## State of the Art

| Old (Vue 2 build) | New (this phase) | Impact |
|-------------------|------------------|--------|
| `vue.config.js` mutates `process.env`, vue-cli inlines `VUE_APP_*` | `build-env.cjs` pure fn + `envPrefix: ['VUE_APP_']` | unit-testable; same variable names |
| `devServer.proxy: 'https://console.thinx.cloud'` | `server.proxy` for `/api`, `/device` | explicit |
| webpack `IgnorePlugin` for amCharts export deps | importer-scoped `resolveId` plugin | same predicate, one-to-one |
| `process.env.NODE_ENV` branches | `import.meta.env.PROD` via `src/env.js` | PROD only true when the build command says so |
| webpack chunk `device-map` | chunks `core`/`maps`/`worldLow`/`ColorSet` | anything keyed on `device-map` (nothing in `check-bundle-symbols.cjs` today) needs rewriting later |
| Vite 8 uses Rolldown/Oxc | oxc minifier emits backtick literals | grep helpers must accept all quote styles |

**Deprecated/outdated:** `@vitejs/plugin-legacy` (rejected, SPIKE-04); `NODE_OPTIONS=--openssl-legacy-provider` for the Vue 3 stage (not needed); `vue-cli-service` anything.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | CircleCI `setup_remote_docker` published ports are not reachable from the job container, so use `docker exec wget` | Pattern 4, Code Example 11 | Low: `docker exec` works either way |
| A2 | Adding `test-vue-next` to the parent config and to the `requires` of both build jobs keeps `spec/node/CiPipelineGates.test.js` green | Pitfall 3 | Medium: the spec may enumerate expected `requires`; the executor must run it |
| A3 | CircleCI `checkout` fetches the `vue2-frozen` tag so the freeze guard really runs in CI | Pitfall 2 | Low-Medium: affects whether the guard is red in CI today |
| A4 | The Vue 2 stage output is unchanged by `FROM env AS build-vue2` and the moved `NODE_OPTIONS` line | Code Example 7 | Medium: prove with the post-deploy symbol proof (`--present amcharts,worldLow,device-map,confirm-ok`) and a footer-hash check |
| A5 | `server.proxy` `/api` + `/device` equals the vue-cli shorthand for dev needs | Code Example 1 | Low: dev only |
| A6 | The operator accepts a `Vue2-Freeze: parity-fix` trailer (or a guard exemption) for the three delivery-skeleton files | Pitfall 2 | Medium: otherwise the first push is blocked by the strict pre-push hook |
| A7 | Docker `docker_layer_caching` + BuildKit builds the two build stages in parallel | Dockerfile | Low: only affects build time |
| A8 | The swarm `thinx_vue` service has no probe tied to the old single-root layout | Dockerfile | Low |
| A9 | The Vue 2 half of the new Dockerfile (nvm + webpack, minutes) was not rebuilt here; only the shared `env` + Vue 3 + runtime halves were | Dockerfile | Medium: the executor's full `docker build` is the proof |

## Open Questions

1. **Where does the Vue 3 root live: `/html-next` or `/usr/share/nginx/html-next`?**
   - Known: CONTEXT/REQUIREMENTS say "Vue 3 at `/html-next`"; ROADMAP criterion 4 says "the `html-next` sibling root"; research ARCHITECTURE and SUMMARY say `/usr/share/nginx/html-next`.
   - Unclear: nobody means a literal filesystem-root `/html-next` (the runtime stage serves from `/usr/share/nginx/`).
   - Recommendation: use **`/usr/share/nginx/html-next`** (sibling of `/usr/share/nginx/html`); everything above was verified with that path. Note the shorthand in the plan so the verifier does not search for `/html-next`.

2. **Do we edit `console-default.conf.prod` in Phase 2?**
   - Known: D-05 lists it in the 4-file lockstep; D-07 defers the live gluster write. The runbook defines the snapshot as a "verbatim snapshot of the production file" and `swarm-configs/README.md` says snapshots are "bit-exact restore source"; it lives in the **parent** repo. The header-parity gate passes either way (the map is invisible to it).
   - Unclear: whether D-05 intends the snapshot to be edited ahead of the live file (then it no longer equals live until Phase 8).
   - Recommendation: ask the operator once. If "yes": edit it exactly like the other three and add a one-line comment above the map "not live until Phase 8", accepting that `--live` comparisons will show the map delta. If "no": leave snapshot and gluster for Phase 8 and instead commit the exact patch (unified diff against the current snapshot) in the Phase 2 phase directory so Phase 8 applies it mechanically. Either way the live file is untouched (D-07).

3. **How is the red freeze guard resolved?** (Pitfall 2.) Needs an operator decision on rewording unpushed `0c3d405` and on the trailer type/guard exemption for `vue/Dockerfile`, `vue/default.conf`, `vue/.dockerignore`.

4. **D-03 wording vs reality.** Confirm the planner may treat "the existing `vue` job" as "the existing Dockerfile, built by both the console `vue` job and the parent `build-vue-console`", with `test_vue_next` added to both configs (Pitfall 3). No branch-filter change is needed for the image.

5. **Install `cypress`, `bootstrap-vue-next`, `bootstrap`, `rollbar` now (unused until Phase 3)?** D-01 lists them as confirmed pins and TOOL-01 says "pinning the researched stack", so the recommendation is yes (the lock is the pin; `--ignore-scripts` removes the cypress binary download; tree-shaking keeps them out of the dist, measured). The alternative (add in Phase 3 with identical pins) is also safe.

6. **ROADMAP vs D-08 wording mismatch** (criterion 5 and the Phase 2 note say the gluster edit and the real-URL proof happen in Phase 2). Treat D-08 as authoritative, restate criterion 5 in the plan as "proven on the built image, standalone (no gluster mount)", and surface the mismatch to the operator; amending ROADMAP is not a planner action.

7. **Placeholder environment label.** Vue 2's footer shows only year + 7-hex hash and hides `dev`; the Vue 3 placeholder must show hash, environment label and year (criterion 2). Show the raw `dev` value in Phase 2 (so it is observably equal to the derived value); the footer's hide-`dev` logic ports with AppFooter in Phase 3.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Docker daemon | image build/verify | ✓ | Docker 29.9.3, buildx running | — |
| `thinxcloud/console-build-env:vue` image | Vue 3 stage, scratch runs | ✓ (local) | Node 24.22.3, yarn 1.22.22 | `docker pull` |
| `nginx:stable-alpine` | `nginx -t`, curl matrix | ✓ (local) | stable | `nginx:1.31.10-alpine` is the pinned runtime and must be pulled for the final proof |
| Node (host) | gates outside Docker | ✓ | v25.1.0 (CI image 24.22.3) | CI image |
| yarn | installs | ✓ | 1.22.22 | — |
| host nginx | optional | ✓ | 1.27.4 | Docker |
| Network (npm registry) | installs | ✓ | — | — |
| `registry.thinx.cloud:5000` login | pulling the legacy `thinx_console` image | not checked | — | bare `nginx:*-alpine` is equivalent for `nginx -t` |
| gsd `package-legitimacy` seam | audit | ✓ | — | — |

**Missing dependencies with no fallback:** none.

## Validation Architecture

> `workflow.nyquist_validation` is absent from `.planning/config.json` (only `yolo`, `granularity`, `git`, `agents`, `workflow._auto_chain_active` exist), so this section is included.

### Test Framework
| Property | Value |
|----------|-------|
| Framework | plain Node `assert` scripts (`.cjs`/`.mjs`), the same harness style as `vue/tests/unit/*.cjs`; no Vitest until Phase 4 |
| Config file | none; scripts wired through `vue/next/package.json` |
| Quick run command | `cd vue/next && yarn test:unit` (build-env + parity oracle, pins, vite-config, plugin predicate, Dockerfile static, source-contract self-test; seconds) |
| Full suite command | `cd vue/next && yarn test:unit && NODE_ENV=production yarn build && yarn test:contract && cd .. && node scripts/check-vue2-constructs.cjs` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| TOOL-01 | exact pins, lock tracked, frozen install works, Node floor | unit/static | `node tests/unit/pins.cjs` + `git ls-files --error-unmatch vue/next/yarn.lock` + `yarn install --frozen-lockfile --ignore-scripts` | ❌ Wave 0 |
| TOOL-02 | resolved vite config knobs | unit | `node tests/unit/vite-config.mjs` | ❌ Wave 0 |
| TOOL-03 | hash precedence, env mapping, UTC year, parity with `vue.config.js` | unit | `node tests/unit/build-env.cjs` | ❌ Wave 0 (draft passes, 15/15) |
| TOOL-03 | placeholder shows the derived values | dist contract | `node tests/contract/dist-contract.cjs` | ❌ Wave 0 |
| TOOL-04 | PROD true, no `process.env`, no `import.meta.env` left, sole reader | dist + source contract | `yarn test:dist` and `node tests/contract/check-source-contract.cjs` | ❌ Wave 0 |
| TOOL-04 | the gate can go red | self-test | `node tests/contract/check-source-contract.cjs --selftest`; build with `NODE_ENV=development` then `test:dist` must exit 1 | ❌ Wave 0 |
| TOOL-05 | stage names, `NODE_ENV=production` only on the Vue 3 build line, legacy-provider only in Vue 2 stage, `**/node_modules` | static | `node tests/unit/dockerfile.cjs` | ❌ Wave 0 |
| TOOL-05 | image carries both dists, `nginx -t` inside image | integration (minutes) | `docker build … && docker run … test -f` (Code Example 11) | ❌ Wave 0 |
| TOOL-06 | no `require`, `require.context`, extensionless `.vue`, `~` Sass, webpack globals in `next/src` | source contract | `node tests/contract/check-source-contract.cjs` | ❌ Wave 0 |
| TOOL-06 | Vue 2 constructs absent | existing gate | `cd vue && node scripts/check-vue2-constructs.cjs` | ✅ exists (enforcing on `next/src` by default) |
| TOOL-07 | no cookie → Vue 2, cookie → Vue 3, same hash, CSP/HSTS on both | integration | `verify-dark-delivery.sh` (Code Example 11) | ❌ Wave 0 |
| TOOL-07 | `nginx -t` on vue conf, src conf, staged gluster conf without `html-next` | integration | `docker run --rm -v … nginx:1.31.10-alpine nginx -t` ×3 | ❌ Wave 0 |
| TOOL-07 / SEC-02 | header parity stays green | existing gate | parent: `node scripts/check-console-headers.js && node --test spec/node/ConsoleHeaderParity.test.js` | ✅ exists (verified `HEADER-PARITY OK files=4` before edits) |
| CSP groundwork | static CSP check on both dists | security | Vue 2: `yarn test:csp:dist` (existing, runs in Docker); Vue 3: `yarn test:csp:dist` in `next` | Vue 3 ❌ Wave 0 |
| Freeze compliance | trailers present | existing gate | `node vue/scripts/check-vue2-freeze.cjs --strict` | ✅ exists (**red today**, Pitfall 2) |
| Prod unchanged | Vue 2 still served after the staging push | post-deploy | `node vue/scripts/check-bundle-symbols.cjs --url https://console.thinx.cloud --present amcharts,worldLow,device-map,confirm-ok --absent apexcharts,ApexCharts,vc-container,v-calendar` (the 01-12 proof) | ✅ exists |

### Sampling Rate
- **Per task commit:** `cd vue/next && yarn test:unit` (and `node ../../scripts/check-console-headers.js` from the parent root for any task touching a `default.conf`)
- **Per wave merge:** full suite above + `node vue/scripts/check-vue2-freeze.cjs --strict`
- **Phase gate:** full image build in CI, `verify-dark-delivery.sh` green, three `nginx -t` runs, parity gate, CiPipelineGates spec, then after the staging push the post-deploy symbol proof; all before `/gsd-verify-work`

### Wave 0 Gaps
- [ ] `vue/next/tests/unit/{build-env.cjs,pins.cjs,ignore-amcharts.cjs,vite-config.mjs,dockerfile.cjs}`
- [ ] `vue/next/tests/contract/{check-source-contract.cjs,dist-contract.cjs}`
- [ ] `vue/next/tests/security/csp.cjs` (adapted copy: reads `../default.conf` (override with `CSP_CONF`), scans `index.html`, `public/`, and `dist/` when `--dist`; additionally fails on `nomodule`)
- [ ] `vue/next/scripts/verify-dark-delivery.sh`
- [ ] `vue/next/package.json` scripts: `build`, `dev`, `preview`, `test:unit`, `test:src`, `test:dist`, `test:csp`, `test:csp:dist`, `test:contract`
- [ ] Framework install: none (no new test dependency)

## Security Domain

`security_enforcement` is not set in config (absent = enabled).

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication / V3 Session | no (no auth code this phase; Phase 3) | — |
| V4 Access Control | no | the cookie selects an app bundle, not a privilege; both apps talk to the same API with the same auth |
| V5 Input Validation | yes | `$cookie_thx_console` is matched against a two-literal allow-list in `map`; never used to build a path |
| V6 Cryptography | no | — |
| V10 Malicious Code / V14.2 Dependencies | yes | exact pins, tracked lock, `--ignore-scripts`, `yarn audit` (0 findings), no deprecated packages |
| V14.4 HTTP Security Headers / V14.5 | yes | one `default.conf`, header parity gate, no per-location `add_header`, CSP unchanged, no `unsafe-eval`, no inline script |
| V14.3 Unintended disclosure | yes | `envPrefix` stays `['VUE_APP_']`; property-only `import.meta.env` reads; public image built with no token args |

### Known Threat Patterns
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Secrets inlined into the public bundle (`envPrefix: ''`, bare `import.meta.env`) | Information disclosure | `envPrefix: ['VUE_APP_']` (unit-asserted), property reads in `env.js` (source gate), dist contract |
| Inline script from `plugin-legacy` or Vite output under a no-`unsafe-inline` CSP | Tampering | ESM-only; contract asserts one external module script and no `nomodule` |
| Header loss via a `location` with `add_header` | Tampering / Information disclosure | parity checker `LOCATION-ADD-HEADER`; no helper location |
| Path traversal via a variable `root` | Tampering | map output is a fixed allow-list; `$cookie_*` never concatenated |
| Supply-chain install-time code (cypress postinstall, transitive scripts) | Tampering / EoP | `--ignore-scripts` in CI and Docker (verified to still build and test) |
| Unauthorized canary access | — | accepted: any visitor may opt into the dark app; it exposes no new API surface (same origin, auth, CSRF) |
| Stale build served in production because `NODE_ENV=development` leaked into the Vue 3 build | Reliability | dist contract fails the Docker build (`thx-mode:dev` detected) |

## Sources

### Primary (HIGH confidence — executed this session)
- Scratch Vite 8.3.7 project built in `thinxcloud/console-build-env:vue` (Node 24.22.3, yarn 1.22.22): install, frozen reinstall, `--ignore-scripts`, `engines` guard, `NODE_ENV` development vs production builds, `process.env` scan with rollbar + bootstrap-vue-next + amCharts 4 lazy imports, `resolveConfig`, dev server start, `yarn audit`.
- Docker experiments: `.dockerignore` pattern semantics; multi-stage image with `ENV NODE_ENV=development` inherited and `NODE_ENV=production` on the build command; `nginx -t` during build; busybox `wget --header`.
- nginx experiments on `nginx:stable-alpine`: cookie matrix, `nginx -t` with and without `html-next`; `scripts/check-console-headers.js` `checkFiles()` with the map prepended.
- npm registry: `npm view` engines/deprecated/time for all pins; gsd `package-legitimacy check`.
- Repo files read in full or in relevant part: `02-CONTEXT.md`, `REQUIREMENTS.md`, `STATE.md`, `ROADMAP.md` (Phase 2), `01-SPIKES.md`, `vue/vue.config.js`, `vue/Dockerfile`, `vue/default.conf`, `src/default.conf`, `vue/.dockerignore`, `vue/package.json`, `vue/scripts/{check-vue2-constructs,check-vue2-freeze,check-bundle-symbols}.cjs`, `vue/scripts/ci-image-run.sh`, `vue/tests/security/csp.cjs`, `vue/tests/unit/footer-hostnames.cjs`, `vue/FREEZE.md`, console `.circleci/config.yml`, parent `.circleci/config.yml`, parent `scripts/check-console-headers.js` and `scripts/check-ci-gates.js`, parent runbook `console-csp-source-of-truth.md`, `swarm-configs/README.md`, parent `AGENTS.md`.

### Secondary (MEDIUM)
- `.planning/research/{SUMMARY,STACK,ARCHITECTURE,PITFALLS}.md` (design rationale for the nested layout, the map snippet, Pitfalls 5/16/17)

### Tertiary (LOW)
- CircleCI remote-docker port reachability and BuildKit stage parallelism (training knowledge, tagged `[ASSUMED]` A1/A7)

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — versions installed and exercised; registry verified; audit clean
- Architecture / delivery: HIGH — Vue 3 + runtime halves built into an image and probed; nginx behavior measured; only the unchanged Vue 2 stage was not rebuilt (A4/A9)
- Pitfalls: HIGH for the measured ones (gitignore, dockerignore, backtick literals, freeze guard, parent-vs-console CI); MEDIUM for CI-behavior items marked `[ASSUMED]`

**Suggested plan decomposition** (for the planner, not binding): Wave 1 (parallel, all inside `vue/next/` plus the root `.gitignore`): scaffold + pins + lock (TOOL-01); config + build-env + env.js + placeholder + unit tests (TOOL-02/03); contract gates + adapted CSP check (TOOL-04/06). Wave 2: pre-flight freeze-guard resolution, then `vue/Dockerfile` + `.dockerignore` + both `default.conf` edits + (per Open Question 2) the snapshot or a staged patch (TOOL-05/07). Wave 3: CI jobs (console + parent), image build + `verify-dark-delivery.sh`, header parity, `CiPipelineGates` spec, then the staging push and the post-deploy Vue-2-unchanged proof. One consolidated `checkpoint:human-verify` on the generated `yarn.lock` (Package Legitimacy Audit).

**Research date:** 2026-12-08
**Valid until:** 2026-12-14 for the pin-freshness statements (the 14-day window moves); the mechanisms are stable for 30 days. D-01 makes the pins immune unless one is withdrawn or gets an advisory.
