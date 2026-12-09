---
phase: 02-toolchain-dark-delivery-skeleton
verified: 2026-12-09T13:00:00Z
status: passed
score: 5/5 must-haves verified
covered_files:
  - .circleci/config.yml
  - .planning/phases/02-toolchain-dark-delivery-skeleton/02-01-PLAN.md
  - .planning/phases/02-toolchain-dark-delivery-skeleton/02-01-SUMMARY.md
  - .planning/phases/02-toolchain-dark-delivery-skeleton/02-02-PLAN.md
  - .planning/phases/02-toolchain-dark-delivery-skeleton/02-02-SUMMARY.md
  - .planning/phases/02-toolchain-dark-delivery-skeleton/02-03-PLAN.md
  - .planning/phases/02-toolchain-dark-delivery-skeleton/02-03-SUMMARY.md
  - .planning/phases/02-toolchain-dark-delivery-skeleton/02-04-PLAN.md
  - .planning/phases/02-toolchain-dark-delivery-skeleton/02-04-SUMMARY.md
  - src/default.conf
  - vue/.dockerignore
  - vue/Dockerfile
  - vue/default.conf
  - vue/next/build-env.cjs
  - vue/next/package.json
  - vue/next/src/env.js
  - vue/next/tests/contract/dist-contract.cjs
  - vue/next/vite.config.js
covered_digest: "v4:sha256:d274be6a64a42c1f4d8e84236a2f3b0200cc026fffd3279a077f91905cd887d5"
behavior_unverified: 0
overrides_applied: 1
overrides:
  - must_have: "On the real URL, a request with no cookie still gets Vue 2 unchanged, and a request carrying the canary cookie gets the Vue 3 dist with the same build hash (ROADMAP criterion 5, literal wording)"
    reason: "Operator decision D-07/D-08 in 02-CONTEXT.md: the live gluster map write and the live-URL canary proof are deferred to Phase 8; criterion 5 is satisfied in Phase 2 on the built image / standalone. ROADMAP wording intentionally left unedited (operator/handler change)."
    accepted_by: "operator (02-CONTEXT D-07/D-08, 2026-12-08)"
    accepted_at: "2026-12-08T00:00:00Z"
---

# Phase 2: Toolchain & Dark Delivery Skeleton Verification Report

**Phase Goal:** A Vue 3 app builds in CI at pinned versions and ships inside the production image **dark** (reachable only via a canary cookie on the real URL), with the build/env contract preserved and production behavior unchanged.
**Verified:** 2026-12-09
**Status:** passed (one accepted override, see Deferred / Override note)
**Re-verification:** No, initial verification
**Phase-goal verdict:** ACHIEVED (with the operator-authorised scope interpretation of criterion 5)

## Goal Achievement

### Observable Truths (ROADMAP success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | `vue/next/` builds in CI from its own `package.json` and tracked `yarn.lock` at exact pins; `vite.config.js` has `envPrefix` incl. `VUE_APP_`, `assetsInlineLimit: 0`, `server.proxy`, no `plugin-legacy`; unit-tested `build-env.cjs` | VERIFIED | `git ls-files` shows `vue/next/{package.json,yarn.lock,vite.config.js,build-env.cjs}` tracked. `vite.config.js`: `envPrefix: ['VUE_APP_']`, `assetsInlineLimit: 0`, `server.proxy` for `/api` and `/device`, plugins `[vue(), ignoreAmchartsExportDeps]` (no legacy). `package.json`: all 10 deps exact (no caret), `type: module`, `engines.node >=22.13`, no install hooks. I ran `node tests/unit/build-env.cjs` -> 18/18 (including parity against the real frozen `vue/vue.config.js`) and the full `test:unit` chain (build-env, source-contract selftest 50/50, pins 7 checks / yarn.lock resolves exactly the 10 pins, vite-config, ignore-amcharts 12, dockerfile, csp selftest 9/9, csp) -> all green. CI: `test_vue_next` (console) and `test-vue-next` (parent) both run `yarn install --frozen-lockfile --ignore-scripts`, `yarn test:unit`, `NODE_ENV=production yarn build`, `yarn test:contract`. |
| 2 | Vue 3 placeholder shows the same 7-hex build hash, environment label and build year as Vue 2 for the same commit (precedence `VUE_APP_BUILD_HASH`, `CIRCLE_SHA1`, git short, `dev`; only exact `production` maps to production) | VERIFIED | `build-env.cjs` implements the precedence; parity oracle runs the real `vue.config.js` and matches in 5 scenarios (hash precedence, CIRCLE_SHA1, preset year/env, empty hash, no-git `dev`, `Production` != production). `App.vue` renders `buildHash`/`environment`/`buildYear` from `src/env.js`. `verify-dark-delivery.sh` (I re-ran it with `SKIP_BUILD=1` against the local `thx-dual-test` image): hash `abcdef0` found in Vue 2 `/js/chunk-vendors.js` and Vue 3 `/assets/index-*.js`. |
| 3 | Dist contract: `import.meta.env.PROD` true despite `ENV NODE_ENV=development`; no `process.env` in dist; `src/env.js` sole `import.meta.env` reader; no webpack-isms in `vue/next/src` with a guard; adapted CSP check passes on both dists | VERIFIED | `grep` of `vue/next/src`, `index.html`, `vite.config.js`: the only `import.meta.env` code reads are in `src/env.js` (the one other hit is a comment in `vite.config.js`). `src/env.js` reads named `VUE_APP_*` properties one at a time and exports a folded `MODE_MARKER`. `check-source-contract.cjs` on `src`: 0 violations (process-env, require, require.context, module.exports, webpack-global, sass-tilde, extensionless-vue-import all 0); its seeded selftest passes 50/50 so the gate demonstrably catches reintroduction. Local `dist/` (1 js file): `thx-mode:prod` x1, no `thx-mode:dev`, `process.env` count 0; `dist-contract.cjs` run with the build's env (`VUE_APP_BUILD_HASH=abcdef0 ENVIRONMENT=production`) -> `dist-contract OK`. `csp.cjs` (src) and `csp.cjs --dist` -> PASS (no inline JS, enforced script policy). Note: the contract derives expected values from `process.env`, so it must run in the build's environment (as documented in its header and as the Dockerfile/CI do); run bare it reports hash/env literals missing, which is expected, not a defect. Both Dockerfile and CI run it in the same RUN as the build. |
| 4 | One image carries both dists from named stages (Vue 2 at `/usr/share/nginx/html`, Vue 3 at `html-next`); `NODE_ENV=production` only on the Vue 3 build command; `.dockerignore` uses `**/node_modules`; flipping needs no image rebuild | VERIFIED | `vue/Dockerfile`: named stages `env`, `build-vue2`, `build-vue3`, runtime; `COPY --from=build-vue2 ... .` to `/usr/share/nginx/html` and `COPY --from=build-vue3 ... /usr/share/nginx/html-next`; `NODE_ENV=production` appears once (`RUN NODE_ENV=production yarn build && yarn test:contract`), `ENV NODE_ENV=development` once in `env`; `--openssl-legacy-provider` only in `build-vue2`; in-image `RUN nginx -t && test -f html/index.html && test -f html-next/index.html`. `vue/.dockerignore` = `.DS_Store`, `**/node_modules`, `**/dist`. `dockerfile.cjs` gate encodes all of this and passes. Flip = edit the conf's `map` default (conf, not image content). CI-built image published (`vue-console-registry` green per SUMMARY). |
| 5 | Dark delivery: no cookie -> Vue 2 unchanged; canary cookie -> Vue 3 with same hash; `nginx -t` passes on legacy image without `html-next`; `check-console-headers.js` green | VERIFIED (PASSED by override for the "real URL" wording) | Map in all 3 lockstep files: `map $cookie_thx_console $console_root { default /usr/share/nginx/html; "next" /usr/share/nginx/html-next; }` above `server {`, `location /` uses `root $console_root`. Diffs of `vue/default.conf` and `src/default.conf` vs the Phase 1 tag add only the map and the root change; `add_header` count unchanged (12 each), no per-location `add_header` added (D-05). Parent snapshot `.planning/runbooks/swarm-configs/console-default.conf.prod` carries the same map (parent commit `795bfbc8`) and is marked "NOT LIVE until Phase 8". `scripts/check-console-headers.js` (parent): `HEADER-PARITY OK files=4` (I ran it). I re-ran `verify-dark-delivery.sh` against the built image: no cookie -> Vue 2 `/js/` layout; `thx_console=next` -> Vue 3 `/assets/` layout; `thx_console=foo` -> Vue 2 fallback (allow-list); CSP and HSTS on both responses; `nginx -t` passes for both in-repo confs on bare `nginx:1.31.10-alpine` (legacy-shaped, no `html-next`); legacy-shaped runtime: default 200, cookie path 404 harmless. Exit 0. |

**Score:** 5/5 truths verified (1 via accepted override for the literal "real URL" wording). 0 behavior-unverified: the only behavior-dependent truth (cookie map routing) has a passing behavioral test that I executed.

### Requirements Coverage

| Requirement | Source Plan | Verdict | Evidence |
|-------------|-------------|---------|----------|
| TOOL-01 (scaffold, own `package.json`, tracked `yarn.lock`, exact pins) | 02-01, 02-04 | SATISFIED | Files tracked (`git ls-files --error-unmatch vue/next/yarn.lock` ok; `!vue/next/yarn.lock` whitelist in `.gitignore`). `pins.cjs` proves 10 exact specs and that `yarn.lock` resolves each to its pin; `@vitejs/plugin-legacy` absent. Lock legitimacy checkpoint operator-signed (02-01 SUMMARY). CI jobs in both repos. |
| TOOL-02 (`vite.config.js` knobs) | 02-01, 02-02 | SATISFIED | `envPrefix: ['VUE_APP_']` (never `''`), `base: '/'` (hash-router compatible), `server.proxy`, `assetsInlineLimit: 0`, no legacy plugin; `vite-config.mjs` gate asserts the resolved config. |
| TOOL-03 (`build-env.cjs` unit-tested, reproduces `vue.config.js`) | 02-01 | SATISFIED | 18/18 including execution of the real frozen `vue.config.js` as oracle; I ran it. |
| TOOL-04 (`src/env.js` sole `import.meta.env` reader; no `process.env` in dist; PROD true) | 02-01, 02-02 | SATISFIED | grep + source-contract gate (0 violations, selftest 50/50) + dist-contract OK on local dist; `thx-mode:prod` x1. `process.env` count 0. |
| TOOL-05 (dual-dist multi-stage Dockerfile; `NODE_ENV=production` on build command only; named stages; `.dockerignore **/node_modules`) | 02-03, 02-04 | SATISFIED | `Dockerfile` read directly; `dockerfile.cjs` gate green; image `thx-dual-test` contains both `index.html` files (re-verified by script). CI image build green per SUMMARY. |
| TOOL-06 (webpack-isms removed + guard; explicit `.vue` ext; root `index.html`; catch-all) | 02-01, 02-02 | SATISFIED for Phase 2 scope | Skeleton `src/` contains no `require`, `require.context`, `process.env`, extensionless `.vue` import (`import App from './App.vue'`); root `index.html` with `<script type="module" src="/src/main.js">`; router has `/:pathMatch(.*)*`. `require.context`->`import.meta.glob` and `require()`->`new URL(...)` conversions are vacuous (the skeleton has no such constructs); the guard (`check-source-contract.cjs`, seeded selftest) is what keeps them out and runs in `test:unit`/`test:contract` and the image build. Catch-all behavior is formally exercised in Phase 3 (AUTH-02) per ROADMAP/REQUIREMENTS notes. |
| TOOL-07 (dark behind nginx cookie `map`; both dists in image; no rebuild to flip) | 02-03, 02-04 | SATISFIED on the built image; live URL deferred by D-07/D-08 | Map present in `vue/default.conf`, `src/default.conf`, parent snapshot; behavioral proof re-executed (see truth 5). Image shipped to `thinx-staging`; production has no cookie map, so Vue 3 is unreachable in production (dark) and Vue 2 is unchanged. Live gluster write + live canary proof belong to Phase 8 by operator decision. |

Orphaned requirements: none. REQUIREMENTS.md maps TOOL-01..07 to Phase 2 and all seven are claimed by the plans. (REQUIREMENTS.md checkboxes and traceability table still read "Pending"; bookkeeping to update at phase close, not a code gap.)

### Required Artifacts

| Artifact | Status | Details |
|----------|--------|---------|
| `vue/next/{package.json,yarn.lock,vite.config.js,build-env.cjs,index.html,src/*}` | VERIFIED (exists, substantive, wired) | Tracked; `main.js` -> `App.vue` + router + pinia; `App.vue` -> `env.js`; `vite.config.js` -> `build-env.cjs` and the amCharts plugin. |
| `vue/next/tests/**` (pins, vite-config, ignore-amcharts, dockerfile, build-env, source-contract, dist-contract, csp) | VERIFIED | All wired into `test:unit` / `test:contract`; executed and green. |
| `vue/next/vite-plugins/ignore-amcharts-export-deps.js` | VERIFIED | Wired in `vite.config.js`; predicate unit-tested (12 checks). Inert until an amCharts dependency lands (documented). |
| `vue/Dockerfile`, `vue/.dockerignore` | VERIFIED | See truth 4. |
| `vue/default.conf`, `src/default.conf`, parent `console-default.conf.prod` | VERIFIED | Map above `server {`, in lockstep; parent header-parity gate green (4 files). |
| `vue/next/scripts/verify-dark-delivery.sh` | VERIFIED | Substantive standalone behavioral proof; executed, exit 0. |
| `.circleci/config.yml` (console) `test_vue_next` + workflow entry without filters | VERIFIED | Read directly; matches D-02/D-04. |
| Parent `.circleci/config.yml` `test-vue-next` gating `vue-console-registry` and `vue-console-hub` | VERIFIED | Diff read (parent commit `94c25b2b`): job added, branch union `thinx-console`/`thinx-staging`/`main`, added to `requires` of both publish jobs. |

### Key Link Verification

| From | To | Status | Details |
|------|----|--------|---------|
| `vite.config.js` | `build-env.cjs` | WIRED | `deriveBuildEnv(process.env)` assigned into `process.env` before `loadEnv`; `envPrefix: ['VUE_APP_']` surfaces it. |
| `App.vue`/`stores/build.js` | `src/env.js` | WIRED | Sole reader; named-property reads. |
| `Dockerfile` build-vue3 | contract gates | WIRED | `NODE_ENV=production yarn build && yarn test:contract` in the same RUN; `default.conf` copied to `/home/node/build-next/default.conf` for the CSP/parity read. |
| nginx `map` | `location /` root | WIRED | `root $console_root;`; behavioral proof on built image. |
| CI `test-vue-next` | image publish | WIRED | `requires` in both `vue-console-*` jobs. |

### Data-Flow Trace (Level 4)

| Artifact | Variable | Source | Real data | Status |
|----------|----------|--------|-----------|--------|
| `App.vue` | `buildHash`, `buildYear`, `environment` | `import.meta.env.VUE_APP_*` injected at build from `deriveBuildEnv` | Yes; literals present in the built dist (`abcdef0`, `2026`, `production`) | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Build-env derivation + parity with frozen `vue.config.js` | `node tests/unit/build-env.cjs` | 18/18 | PASS |
| Whole Phase 2 unit/gate chain | `test:unit` command chain (run via node, no yarn install) | all green | PASS |
| Source contract on `src` | `node tests/contract/check-source-contract.cjs` | 0 violations | PASS |
| Dist contract on local dist, build env | `VUE_APP_BUILD_HASH=abcdef0 ENVIRONMENT=production node tests/contract/dist-contract.cjs` | OK | PASS |
| Dist CSP | `node tests/security/csp.cjs --dist` | PASS | PASS |
| Cookie-gated root selection on built image | `SKIP_BUILD=1 bash vue/next/scripts/verify-dark-delivery.sh` | 12 ok lines, exit 0 | PASS |
| Parent header parity | `node scripts/check-console-headers.js` | `HEADER-PARITY OK files=4` | PASS |
| Vue 2 freeze guard | `node vue/scripts/check-vue2-freeze.cjs --strict` | `OK: 2 in-scope commit(s) since vue2-frozen, all trailered` | PASS |

Not independently done: a fresh `vite build` into a scratch directory (the command was denied by the sandbox), so the dist checks ran on the existing local `vue/next/dist` (hash `abcdef0`, same value the in-image build used). The docker build, CI runs and the live-URL served-bundle check were not re-run (out of scope by instruction); those rest on the SUMMARY claims plus the locally built image.

### Probe Execution

No `scripts/*/tests/probe-*.sh` probes are declared by the Phase 2 plans. `verify-dark-delivery.sh` is the declared standalone proof and was executed (above).

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `.circleci/config.yml` | 231 | `# TODO` about thinx-docker-repo/sonarcloud | Info | Pre-existing, unrelated to Phase 2 changes; has no bearing on the goal. |

No `TBD`/`FIXME`/`XXX` debt markers in any Phase-2-modified file. No stubs: `router.js` uses placeholder route components deliberately (documented; shell is Phase 3) and renders real build values in `App.vue`.

### Human Verification Required

None. No visual, real-time or external-service behavior is claimed by this phase beyond what was proven mechanically. (Live-URL canary proof is a Phase 8 item by operator decision, not a Phase 2 human check.)

### Deferred Items

| # | Item | Addressed In | Evidence |
|---|------|--------------|----------|
| 1 | Live gluster `map` write and canary-cookie proof on `console.thinx.cloud`; default flip | Phase 8 | CONTEXT D-07/D-08; ROADMAP Phase 2 scope note ("the LIVE gluster `map` write and the live-URL proof move to Phase 8"). |

### Gaps Summary

No blocking gaps. The phase goal is achieved under the authoritative CONTEXT D-07/D-08 interpretation: the Vue 3 app builds at exact pins with a tracked lock, the gate suite is green, the dual-dist image builds and publishes through CI, the cookie `map` selects the Vue 3 root only for `thx_console=next` (proven behaviorally on the built image), and production behavior is unchanged because the live nginx conf has no map (Vue 3 is unreachable there, i.e. dark).

Items for the operator/handler (WARNING-level, not gaps):

1. **ROADMAP wording mismatch (known).** ROADMAP criterion 5 ("on the real URL") and the Notes line "Gluster edit #1 ... happens here, not later" still contradict D-07/D-08. Accepted here as an override. Recommend the operator amend criterion 5 or the Notes so a later audit does not re-flag it. The plan-list scope note in the ROADMAP already documents the deviation.
2. **"Dark" is currently trivially true.** Because the live map is not installed, there is presently no way to reach the Vue 3 dist on `console.thinx.cloud` at all, so the live-URL half of the goal ("reachable only via a canary cookie on the real URL") is untested until Phase 8. The Vue 2 unchanged half is supported by the post-deploy served-bundle proof recorded in 02-04 SUMMARY (amcharts, worldLow, device-map, confirm-ok present; apexcharts, ApexCharts, vc-container, v-calendar absent; exit 0). I did not re-run that check (it touches the live host).
3. **Bookkeeping.** `.planning/REQUIREMENTS.md` still shows TOOL-01..07 as Pending, and `02-VALIDATION.md` is still the unfilled template (`status: draft`, `nyquist_compliant: false`); neither affects goal achievement.
4. **Repo state.** Console `HEAD` (`88833f1`, docs only) is one commit ahead of `origin/thinx-staging` (`b9b6b7f`, the deployed head); the parent pointer references `b9b6b7f`. The ROADMAP.md working-tree modification is the orchestrator's pending update.

---

_Verified: 2026-12-09_
_Verifier: Claude (gsd-verifier)_
