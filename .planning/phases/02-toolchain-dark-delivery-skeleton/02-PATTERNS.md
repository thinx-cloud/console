# Phase 2: Toolchain & Dark Delivery Skeleton - Pattern Map

**Mapped:** 2026-12-08
**Files analyzed:** 22 new/modified
**Analogs found:** 17 / 22 (the rest are greenfield Vue 3 files; use RESEARCH.md Code Examples)

All analog paths below are git-tracked (checked `git ls-files` for Dockerfile, both default.conf, .dockerignore, check-bundle-symbols, circleci config). Root dir = `services/console/`.

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match |
|---|---|---|---|---|
| `vue/next/build-env.cjs` | utility | transform | `vue/vue.config.js:6-37` | exact (port) |
| `vue/next/vite.config.js` | config | build | `vue/vue.config.js` | role-match |
| `vue/next/package.json` | config | - | `vue/package.json` | role-match |
| `vue/next/src/env.js` | utility | transform | `vue/src/mixins/hostnames.js` (env reader) | partial |
| `vue/next/src/main.js`, `App.vue`, `router.js`, `stores/build.js` | component/bootstrap | request-response | `vue/src/main.js` | partial (Vue 2 -> 3) |
| `vue/next/tests/unit/build-env.cjs` (+ pins, vite-config, dockerfile, ignore-amcharts) | test | batch | `vue/tests/unit/footer-hostnames.cjs` (esp. the vue.config.js child-process cases, lines ~289-300) | exact (harness) |
| `vue/next/tests/contract/dist-contract.cjs`, `check-source-contract.cjs` | test/gate | file-I/O | `vue/scripts/check-vue2-constructs.cjs`, `vue/scripts/check-bundle-symbols.cjs` | exact |
| `vue/next/tests/security/csp.cjs` | test | file-I/O | `vue/tests/security/csp.cjs` | exact (adapt copy) |
| `vue/Dockerfile` (edit) | config | build | itself | exact |
| `vue/.dockerignore` (edit) | config | - | itself (`node_modules/` -> `**/node_modules`, add `**/dist`) | exact |
| `vue/default.conf`, `src/default.conf` (edit) | config | request-response | themselves | exact |
| `.circleci/config.yml` (edit) | config | CI | job `test_vue` (lines 86-120) | exact |
| parent `.circleci/config.yml`, parent `console-default.conf.prod` | config | CI/edge | `test-vue-console`; the 2 conf files | exact (see RESEARCH OQ2) |
| root `.gitignore` | config | - | existing `!vue/yarn.lock` line | exact |

## Pattern Assignments

### `vue/next/build-env.cjs` (utility, transform)
**Analog:** `vue/vue.config.js` lines 11-37. Port, do not re-derive. Excerpt:
```js
try {
  process.env.VUE_APP_BUILD_HASH = (
    process.env.VUE_APP_BUILD_HASH || process.env.CIRCLE_SHA1
    || execSync('git rev-parse --short HEAD').toString().trim()
  ).slice(0, 7);
} catch { if (!process.env.VUE_APP_BUILD_HASH) process.env.VUE_APP_BUILD_HASH = 'dev'; }
if (!process.env.VUE_APP_BUILD_YEAR) process.env.VUE_APP_BUILD_YEAR = String(new Date().getUTCFullYear());
if (!process.env.VUE_APP_ENVIRONMENT) process.env.VUE_APP_ENVIRONMENT = process.env.ENVIRONMENT === 'production' ? 'production' : 'development';
```
Target shape: pure `deriveBuildEnv(env, {gitShortHash, now})` (RESEARCH Code Example 2). Keep `'use strict'`, CJS (`.cjs`) since package is `"type":"module"`. Test: spawn a clean child that loads the real `vue/vue.config.js` with a stubbed `webpack` (`IgnorePlugin`) as the parity oracle; no-git cases in an `os.tmpdir()` mkdtemp (as `footer-hostnames.cjs:289-300`).

### `vue/next/vite.config.js` (config)
**Analog:** `vue/vue.config.js` lines 39-59.
- `publicPath '/'` -> `base: '/'`.
- `devServer.proxy: 'https://console.thinx.cloud'` -> `server.proxy` `/api` and `/device`.
- amCharts exclusion (lines 48-53), port predicate verbatim into the importer-scoped `resolveId` plugin:
```js
/[\\/]@amcharts[\\/]amcharts4[\\/]/.test(context || '')
  && /(^|[\\/])(pdfmake|xlsx|canvg)([\\/.]|$)/.test(resource)
```
- `productionSourceMap: false` -> `build.sourcemap: false`. Call `Object.assign(process.env, deriveBuildEnv(process.env))` at top (before `defineConfig`), as vue.config.js mutates process.env at module top. Full config: RESEARCH Code Example 1. `envPrefix: ['VUE_APP_']` only.

### `vue/next/package.json`
**Analog:** `vue/package.json` scripts block (lines 5-25): scripts named `test:unit` (chain of `node tests/unit/x.cjs && ...`), `test:csp`, `test:csp:dist`. Copy that `node file && node file` chain style for `test:unit`, `test:src`, `test:dist`, `test:contract`. Do NOT copy `"prepare": "cd .. && npx husky install"`. Exact pins, `"type":"module"`, `engines.node >=22.13`.

### `vue/next/src/env.js` / `main.js` / `App.vue`
**Analog:** `vue/src/main.js` for bootstrap order (read it when writing; Vue 2 `new Vue` -> `createApp`). Env contract from RESEARCH Code Example 4 (property access only, never bare `import.meta.env`; MODE_MARKER). No tracked Vue 3 analog exists.

### `vue/next/tests/contract/*.cjs` and gate scripts
**Analog:** `vue/scripts/check-vue2-constructs.cjs`. Copy conventions:
- header usage block + exit codes (0 clean / 1 violations / 2 usage), `--selftest` mode, `'use strict'`, Node built-ins only (`fs`, `os`, `path`), output `<rule> <file>:<line>` never source text.
```js
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git']);
function stripComments(text) { return text
  .replace(/<!--[\s\S]*?-->/g, blankKeepingNewlines)
  .replace(/\/\*[\s\S]*?\*\//g, blankKeepingNewlines)
  .replace(/(^|\s)\/\/.*$/gm, ...); }
```
- Its `DEFAULT_ROOT = 'next/src'` already points at the Vue 3 tree and is run from `vue/` (`node scripts/check-vue2-constructs.cjs`); it is enforcing by default. Wire it in `test_vue_next` by cwd `vue/` (it has no deps), or copy `walk`/`stripComments` into `check-source-contract.cjs`.
- `vue/scripts/check-bundle-symbols.cjs`: reuse `--dir ... --absent process.env`; `--url` sends no cookie (do not use for cookie proof).

### `vue/next/tests/security/csp.cjs`
**Analog:** `vue/tests/security/csp.cjs` (reads `../../default.conf`, asserts script-src has no unsafe-inline/eval, `checkHtml` requires external `src` and empty body for every `<script>`). Copy; adjust the `default.conf` path to `../../../default.conf` and `--dist` html path to `next/dist/index.html`. Add `type="module"` check.

### `vue/Dockerfile` (modify)
**Analog:** itself. Edit points:
- line 3 `FROM thinxcloud/console-build-env:vue` -> `... AS env`; lines 5-44 (ARG/ENV block) stay byte-identical in `env` stage; line 47 `ENV NODE_ENV=development` stays in `env`.
- line 46 `ENV NODE_OPTIONS=--openssl-legacy-provider` and lines 49-73 (`USER root`..nvm `RUN`) move under `FROM env AS build-vue2`, unchanged.
- new `FROM env AS build-vue3` (no nvm, no legacy provider): `COPY next/package.json next/yarn.lock ./` -> `yarn install --frozen-lockfile --ignore-scripts` -> `COPY default.conf` -> `COPY next/ ./` -> `NODE_ENV=production yarn build && yarn test:contract`.
- line 80 `FROM nginx:1.31.10-alpine` unchanged; line 87 `COPY --from=0` -> `COPY --from=build-vue2 /home/node/build/dist .`; add `COPY --from=build-vue3 ... /usr/share/nginx/html-next`.
- lines 89-91 (default.conf copy + `__NGINX_HOST__` sed), 99 (`apk del curl`), 106-110 (`setcap`, `sed user/pid`, `chown`) unchanged; add `RUN nginx -t && test -f ...` as root before `USER nginx`.
Needs `Vue2-Freeze:` trailer (see Shared Patterns).

### `vue/default.conf` and `src/default.conf` (modify, 4-file lockstep)
**Analog:** themselves. Insert above line 1 `server {` (`vue/default.conf`; `src/default.conf` also starts with `server {`):
```nginx
map $cookie_thx_console $console_root {
    default  /usr/share/nginx/html;
    "next"   /usr/share/nginx/html-next;
}
```
Change only `location /` root: `vue/default.conf:49`, `src/default.conf:48` -> `root   $console_root;`. Leave `location = /50x.html` (`vue/default.conf:98`, `src/default.conf:111`) on the fixed root. No `add_header` inside any location (server-level headers lines 12-28 must keep applying). Map above the first `server {` is invisible to `check-console-headers.js` (parser starts at first `server {`).

### `.circleci/config.yml` (console, modify)
**Analog:** `test_vue` job (lines 86-120). Copy structure:
```yaml
  test_vue_next:
    working_directory: /root/project/src
    docker:
      - image: thinxcloud/console-build-env:vue
    steps:
      - checkout
      - run:
          name: Install dependencies, build and gate
          command: |
            cd vue/next
            yarn install --frozen-lockfile --ignore-scripts
            NODE_ENV=production yarn build
            yarn test:unit && yarn test:contract
```
Workflow entry copy the `test_vue` form (line ~186): `- test_vue_next: name: Test Vue 3 console`, with **no `filters`** (runs on all branches incl. `thinx-staging`, D-04). Same "no context" comment rationale as `test_vue`. Optionally `store_test_results` is not needed. The `vue` image job (lines ~122-155) stays as is; its `--build-arg` list must not change. Parent repo config: mirror `test-vue-console` with the same branch union and add to `requires` of the two `build-vue-console` jobs (RESEARCH Pitfall 3).

### `.gitignore` (root)
Add `!vue/next/yarn.lock` next to existing `!vue/yarn.lock` (line 12 ignores `yarn.lock`). Assert `git ls-files vue/next/yarn.lock` non-empty.

## Shared Patterns

### Vue 2 freeze trailer
**Source:** `vue/scripts/check-vue2-freeze.cjs` (in `test:unit` chain; pre-push runs `--strict`). Apply to the single commit touching `vue/Dockerfile`, `vue/default.conf`, `vue/.dockerignore`: trailer `Vue2-Freeze: parity-fix <reason>` (RESEARCH Pitfall 2). Everything under `vue/next/` is out of scope. Do not edit `vue/package.json`, `vue/scripts/*`, `vue/tests/*`. Pre-existing red: commit `0c3d405` lacks the trailer (operator decision).

### Plain-Node test harness
**Source:** `vue/tests/unit/*.cjs` + `package.json` `test:unit` chain. No test framework in Phase 2; `assert`, exit non-zero on failure, self-contained, child processes get a clean `env` (never a copy of `process.env`).

### Env contract
**Source:** `vue/Dockerfile:5-44`. `VUE_APP_` prefix only; no new ARG/ENV names; no secret in image (public Docker Hub image).

### nginx headers
**Source:** `vue/default.conf:12-28`. One conf for both dists; never per-location `add_header`.

## No Analog Found

| File | Role | Data Flow | Reason |
|---|---|---|---|
| `vue/next/src/App.vue`, `router.js`, `stores/build.js` | component/router/store | request-response | No Vue 3 code in repo; use RESEARCH D-09 and Vue 3 / vue-router 4 / pinia 4 docs (`createWebHashHistory`, `/:pathMatch(.*)*`) |
| `vue/next/index.html` | entry | - | Vue 2 uses vue-cli `public/index.html`; write Vite root `index.html` with a single external `<script type="module" src="/src/main.js">`, no inline script |
| `vue/next/tests/unit/vite-config.mjs` | test | build | No ESM tests exist; RESEARCH Code Example 6 |
| `vue/next/tests/contract/dist-contract.cjs` | gate | file-I/O | Closest structure is `check-bundle-symbols.cjs`; logic from RESEARCH Code Example 4 (accept `"`, `'`, `` ` `` quotes) |
| `vue/next/tests/unit/dockerfile.cjs`, `pins.cjs` | test | file-I/O | New; RESEARCH Code Example 9 |

## Metadata

**Analog search scope:** `vue/` (config, Dockerfile, conf, scripts, tests), `src/default.conf`, `.circleci/config.yml`.
**Files scanned:** ~12 read in full or in part; parent-repo files (`.circleci/config.yml`, `console-default.conf.prod`, `check-console-headers.js`) not read here (described in RESEARCH.md).
**Pattern extraction date:** 2026-12-08
