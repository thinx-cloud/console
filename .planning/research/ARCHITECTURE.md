# Architecture Research

**Domain:** Vue 2.6 -> Vue 3.5 SPA migration (strangler / parallel rebuild) of the THiNX device-management console
**Researched:** 2026-11-25
**Confidence:** HIGH for everything derived from this repo and the parent CI/swarm files. MEDIUM for Vite plugin behaviour noted inline. One item, the identity of two CSP CDN hosts, is flagged MEDIUM and needs a quick check.

Scope: how the Vue 3 app integrates with the existing build, serve and deploy architecture, and what the roadmap should build in which order. Library choices (bootstrap-vue-next version, chart.js 4, codemirror 6) belong to STACK.md. They appear here only where they change the integration shape.

---

## Headline Findings (things the design doc did not know)

These change the plan. Read them before the rest.

1. **Route-group strangling in nginx `location` blocks is impossible.** The router is `mode: 'hash'`, and the hash is an external contract. The API's OAuth return redirects to `<origin>/#/oauth-return?t=...` (`lib/thinx/oauth_return.js`). The password-reset email links to `/#/password-reset?reset_key=...`. `core/api.js` itself does `window.location.hash = '#/login'`. Every route is the same HTTP request (`GET /`), so nginx never sees which view is wanted. Cutover can only switch the whole app at `/`. Design doc section 6.10's "route-group by route-group behind the `location` blocks" option does not exist. Vue 3 must also use `createWebHashHistory()`, which has a side benefit: no SPA `try_files` fallback is needed in nginx.
2. **The image's `default.conf` is inert in production.** Prod bind-mounts `/mnt/gluster/deployment/swarm/console/default.conf` over it, on `thinx_vue` and `thinx_console`, shared by both consoles (runbook `console-csp-source-of-truth.md`). Any nginx-level cutover mechanism is an operator edit of the gluster file (in-place write, `docker service update --force --no-resolve-image`, rollback by restoring the file). It must also be mirrored into the 4-file parity set (see CSP section).
3. **A large share of the "dependency wall" is dead code.** Verified by grepping imports:
   - `Visits/components/Map` (amCharts 4 + geodata + `animated-number-vue`), `AreaChart`, `Calendar` (v-calendar) and `components/Sparklines` (apexcharts) are **never imported** by anything.
   - The only live chart is `CheckinsTimeline` (vue-chartjs 3 / chart.js 2).
   - The global `layoutMixin` (`appConfig.colors`, `decodeHtml`) has **zero consumers**.
   - `vue-moment` is registered but `$moment` is never used. Two files `import moment` directly (`Devices.vue`, `DeviceDetail.vue`).
   - Crisp is `disabled: true`.

   So amCharts 5, apexcharts 4, v-calendar 3, `useLayout`, vue-moment and the Crisp wrapper should be **deleted, not ported**. The migration shrinks to chart.js 4 + dayjs. The "charts" slice in the design doc's ordering is much smaller than assumed.
4. **The Dockerfile's `NODE_ENV=development` is a real hazard under Vite.** Vite's documentation states that `NODE_ENV=development vite build` keeps NODE_ENV as `development` (mode stays `production`). Vue's esm-bundler build and any `process.env.NODE_ENV` guards would then ship their development branches. The fix cannot be a blanket `ENV NODE_ENV=production`, because `yarn install` would then skip devDependencies (vite, sass). Set it on the build command only: `NODE_ENV=production yarn build`.
5. **`@vitejs/plugin-legacy` is a trap.** The current dist ships `app-legacy.*.js` / `chunk-vendors-legacy.*.js`. The legacy plugin emits inline bootstrap `<script>` tags (MEDIUM confidence; verify in the toolchain phase). `tests/security/csp.cjs` fails any executable inline script in built HTML, and production `script-src` has no `'unsafe-inline'`. Go ESM-only (Vite 5+ default target = Baseline Widely Available). `perf-budget.json` has `(-legacy)?` patterns that must be rewritten.
6. **The 13.3k-line unit suite and the Cypress suite are Vue-2-bound.** The `tests/unit/*.cjs` files compile SFCs with `vue-template-compiler` and render with `vue.runtime.common`. `footer-hostnames.cjs` execs `vue.config.js` in child processes (8 references). They stay valid for the frozen Vue 2 tree and cannot run against Vue 3 sources. The Vue 3 app needs its own runner (Vitest + `@vue/test-utils`). The Cypress specs and `cypress/support/api-stubs.js` match on URL `pathname` and `data-cy` and are the best **parity oracle**: run them against both apps.
7. **The Docker build context is `services/console/vue`** (parent `.circleci/config.yml`: `docker-context: services/console/vue`, `dockerfile: services/console/vue/Dockerfile`). Anything outside that directory cannot be `COPY`'d. This fixes the repo layout (below) and rules out a shared package living beside `vue/`.

---

## Standard Architecture

### System Overview (target during the transition window)

```
 Browser  https://console.thinx.cloud/   (hash routes: /#/login, /#/app/...)
    |
    v
 Traefik (edge, untouched)  ->  thinx_vue service  (image registry.thinx.cloud:5000/thinx/console:vue)
                                  |
 +--------------------------------v----------------------------------------------+
 | nginx (unprivileged), conf = /mnt/gluster/.../console/default.conf  [bind mount]|
 |   map $cookie_thx_console -> $console_root   <-- the ONLY cutover switch        |
 |   location /          root $console_root                                        |
 |   location ~ ^/api/   -> proxy http://api:7442     (unchanged)                  |
 |   location ~ ^/device/-> proxy http://api:7442     (unchanged)                  |
 |   location ~ ^/<64hex>-> proxy http://api:7442     (unchanged)                  |
 |   CSP / HSTS / security headers (server-level add_header, unchanged shape)      |
 |                                                                                 |
 |   /usr/share/nginx/html       <- Vue 2 dist  (vue-cli, existing)                |
 |   /usr/share/nginx/html-next  <- Vue 3 dist  (Vite, new)                        |
 +----------------------------------------------------------------------------------+
                                  |  same-origin fetch, credentials: include
                                  v
                       THiNX API  /api/v2/*   (no backend change; CORS/CSRF/cookies identical
                                               because the origin and URL never change)
```

### Vue 3 application layering (inside `vue/next/`)

```
 +-------------------------------------------------------------------------------+
 |  Views / pages (rewritten, BS5 + bootstrap-vue-next, <script setup>)          |
 +-------------------------------------------------------------------------------+
 |  Shell: App.vue, Layout, Header, Sidebar, AppFooter, ImpersonationBanner      |
 |  Composables: useHostnames, useToast adapter, useConfirmLeave                 |
 +-------------------------------------------------------------------------------+
 |  Pinia stores (options-style, mechanical port of Vuex modules)                |
 |    plugin: store.$api = ThinxApi singleton   (same `this.$api` in actions)    |
 +-------------------------------------------------------------------------------+
 |  FRAMEWORK-AGNOSTIC, copied byte-for-byte:  core/api.js  utils/*  config.js   |
 +-------------------------------------------------------------------------------+
 |  Platform glue: router (hash history), Rollbar plugin, env module             |
 +-------------------------------------------------------------------------------+
```

### Component Responsibilities

| Component | Responsibility | Implementation here |
|-----------|----------------|---------------------|
| `vite.config.js` | Replaces `vue.config.js`: env prefix, derived build env, dev proxy, output layout | `envPrefix: 'VUE_APP_'`, derived values from a shared `build-env.cjs`, `server.proxy` for `/api` and `/device`, `build.sourcemap: false` |
| `build-env.cjs` | The three derived values: build hash, `ENVIRONMENT` -> `VUE_APP_ENVIRONMENT`, build year | Pure function with the exact precedence of `vue.config.js`; unit-tested directly (replaces the child-process test of `vue.config.js`) |
| `src/env.js` | The single reader of `import.meta.env` | Re-exports API hostname, console hostname, landing hostname, build hash, build year, environment, Rollbar token; nothing else touches `import.meta.env` |
| `src/core/api.js`, `src/utils/*`, `src/config.js` | HTTP client, CSRF prime/retry, cookies, platform helpers | Copied unchanged; they have no Vue import (verified: only `store/auth.js` and `store/index.js` import vue-ecosystem packages) |
| Pinia stores (15 + `auth-storage.js`) | State + async actions | Mechanical port; see "Vuex -> Pinia" |
| `src/router.js` | vue-router 4, `createWebHashHistory()`, route table, auth + admin guard | Same paths and names as `Routes.js`; the guard reads stores lazily |
| `src/plugins/rollbar.js` | Rollbar init + Vue error handler | Carries the scrub config verbatim |
| nginx `default.conf` (+ gluster copy) | Serving, proxying, CSP, the cutover `map` | One file for both dists, so the parity gate in the parent CI keeps working |
| Dockerfile | Builds both apps, assembles one runtime image | Multi-stage; named stages; ARG/ENV block unchanged |

---

## Recommended Project Structure

### Repo layout: nested `vue/next/`, not a sibling directory

```
services/console/
  vue/                       <- Vue 2 app: frozen to security fixes only; CI paths unchanged
    Dockerfile               <- gains a build-v3 stage; ARG/ENV block untouched
    default.conf             <- gains the `map` + `root $console_root` (still defaults to Vue 2)
    package.json, yarn.lock, vue.config.js, src/, public/, tests/, cypress/   (untouched)
    .dockerignore            <- change `node_modules/` to `**/node_modules`
    next/                    <- NEW: the Vue 3.5 app, its own package.json + yarn.lock
      package.json
      yarn.lock              <- tracked (memory: untracked lockfiles hide projects from SCA)
      vite.config.js
      build-env.cjs
      index.html             <- Vite entry at project root (no inline script, CSP-clean)
      public/                <- favicon, images, static assets
      src/
        main.js              <- createApp, pinia, router, plugins; no logic
        env.js               <- only reader of import.meta.env
        App.vue
        router.js
        plugins/             <- rollbar.js, bootstrap-vue-next registration, pinia-api.js
        composables/         <- useHostnames.js, useToast.js, useConfirmLeave.js
        core/api.js          <- COPY of ../src/core/api.js (byte-identical)
        utils/               <- COPY of ../src/utils/* (identical, except where env is read)
        config.js            <- COPY
        stores/              <- Pinia stores
        components/          <- Layout, Header, Sidebar, AppFooter, List, Form, ...
        pages/               <- same directory names as Vue 2
        styles/              <- SCSS ported to Bootstrap 5 variables
      tests/
        unit/                <- Vitest
        security/csp.cjs     <- adapted copy, scans next/index.html and next/dist
      cypress/               <- upgraded Cypress; specs copied from ../cypress, same stubs
      perf-budget.json       <- re-baselined (no legacy chunks)
```

### Structure Rationale

- **Nested, not `vue3/` beside `vue/`:** the CI build context is `services/console/vue`. A sibling directory would force a parent-repo CI change (`docker-context`, `dockerfile`) *and* make `.dockerignore`/context larger. Nesting keeps `services/console/vue` as the context, so the existing `build-vue-console` job (and its ARG list) works unchanged and one image can carry both dists.
- **vue-cli ignores `next/`:** it only reads `vue/src` and `vue/public`. ESLint at `vue/` must ignore `next/` (add to ignore patterns, and give `next/` its own config). The root `.dockerignore` currently excludes only `node_modules/` at the root, so change it to `**/node_modules` or the Vue 3 `node_modules` is copied into the Vue 2 build context.
- **Copy, don't share:** shared code would have to live outside the build context. Copying is safe because Vue 2 is frozen (decision D2). Guard the drift anyway (next section).
- **Promotion at the end:** after the rollback window, `git mv vue/next/* vue/` replaces the Vue 2 tree (one mechanical commit). CI paths `services/console/vue` never change, which matters because the CI file lives in the parent repo.
- **Why not a long-lived branch:** violates "production stays shippable". Everything lands on `thinx-staging` incrementally; the Vue 3 app ships **dark** (in the image, unreachable without the opt-in cookie) from the first phase.

---

## Architectural Patterns

### Pattern 1: Dual-dist image with a cookie-gated `map` (the strangler seam)

**What:** One image, one nginx, two static roots. A `map` on a cookie picks the root; the default decides who gets which app.
**When to use:** whole-app swap on a hash-routed SPA that shares origin, cookies, CSRF and OAuth return URLs with its API.
**Trade-offs:**
- Pro: the canary runs on the real URL with real OAuth, reset-link and CORS behaviour, none of which can be exercised from another hostname or path (a new hostname needs `CORS_ALLOWED_ORIGINS`, the OAuth return allowlist and the reset redirect updated).
- Pro: flip and rollback are one-line edits to the gluster file plus `service update --force`. No image pull, no rebuild, seconds. All responses are `no-store`, so clients pick up the change immediately.
- Con: the image carries both dists for the window (a few MB each, trivial), and the gluster edit is an operator action.

```nginx
# top of default.conf, http context (conf.d is included inside http{})
map $cookie_thx_console $console_root {
    default  /usr/share/nginx/html;        # Phase A (dark):  Vue 2 is default
    "next"   /usr/share/nginx/html-next;   # opt-in canary
}
# At flip, swap the two lines and add "legacy" so anyone can force the old app:
#   default  /usr/share/nginx/html-next;
#   "legacy" /usr/share/nginx/html;

location / {
    root   $console_root;
    index  index.html;
}
# error_page 50x location keeps its fixed root (/usr/share/nginx/html), unchanged.
```

Rules for the seam:
- Set the cookie from the browser (`document.cookie = "thx_console=next; Path=/; Secure; SameSite=Lax"`). Do **not** add a helper `location` with its own `add_header`: nginx replaces, not merges, inherited `add_header` directives when a child block declares any, so that response would silently lose HSTS/CSP/etc. The cookie is not sensitive; it also reaches the API through the `/api/` proxy, which is harmless.
- Dist top-level directory names must not collide with the proxy regexes: nothing named `api`, `device`, `login`, `logout`, or a 64-hex name.
- Keep the dist layout close to vue-cli's (`js/`, `css/`, `img/`, `fonts/`) with `entryFileNames`/`chunkFileNames`/`assetFileNames` in Rollup output. That keeps `perf-budget.json` patterns and operators' mental model nearly intact.

**Fallback (Option B, if the operator does not want a second gluster edit):** publish the Vue 3 build as its own image tag (`:vue3`, a second CI job copied from `build-vue-console`) and flip with `docker service update --image ...:vue3 thinx_vue`; rollback is the previous tag. No nginx edit, but no pre-flip prod canary on the real URL, and the rollback needs an image pull. Not recommended as the primary path.

### Pattern 2: Build-time env contract preserved at the boundary, translated inside

**What:** The Dockerfile `ARG`/`ENV` block (and the parent CI `--build-arg` list that feeds it) stays **byte-for-byte**. Vite exposes only `VUE_APP_*` via `envPrefix: 'VUE_APP_'`. Inside the app, `src/env.js` is the single reader.
**When to use:** always. Renaming to `VITE_*` would force a lockstep change in the parent CI file (outside this directory) and gains nothing.
**Trade-offs:** Vite variables that already exist in the process environment take priority over `.env` files (Vite docs). Docker `ENV` values therefore reach the bundle (MEDIUM: confirm once in the toolchain spike that `loadEnv` also picks `process.env` keys with the prefix; the vue-cli behaviour being replaced is the same). **Never** set `envPrefix: ''`, or `ROLLBAR_ACCESS_TOKEN`, `CRISP_WEBSITE_ID` etc. from the same `ENV` block would be inlined.

```js
// vite.config.js (shape)
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { deriveBuildEnv } from './build-env.cjs';

Object.assign(process.env, deriveBuildEnv(process.env, { gitShortHash: () => /* execSync */ }));
//   VUE_APP_BUILD_HASH   : VUE_APP_BUILD_HASH || CIRCLE_SHA1 || git short, sliced to 7, 'dev' on no-git
//   VUE_APP_ENVIRONMENT  : ENVIRONMENT === 'production' ? 'production' : 'development'
//   VUE_APP_BUILD_YEAR   : UTC year unless already set

export default defineConfig({
  envPrefix: 'VUE_APP_',
  plugins: [vue()],          // NOT @vitejs/plugin-legacy (inline scripts, CSP)
  build: { sourcemap: false, /* rollupOptions.output: js/ css/ img/ fonts/ layout */ },
  server: { port: 3000, proxy: { '/api': 'https://console.thinx.cloud', '/device': 'https://console.thinx.cloud' } },
});
```

Mutating `process.env` at the top of the config file works because Vite evaluates the config before it loads env files. `ENVIRONMENT -> VUE_APP_ENVIRONMENT` stays necessary even after NODE_ENV is fixed, because Rollbar's `environment` must name the deployment.

### Pattern 3: Vuex -> Pinia, one pass, options-style stores, `$api` via plugin

**What:** Port every Vuex module to a Pinia **options** store in a single dedicated phase (before the views that consume them), not module-by-module behind an adapter. Provide `ThinxApi` through a Pinia plugin so action bodies keep `this.$api.$get(...)` unchanged.
**Why one pass:** the Vue 3 app is a separate runtime. There is never a moment where Vuex 3 and Pinia share a running app, so an adapter would exist only to be deleted. Total store code is 1,607 lines. An adapter (Vuex 4 inside the new app) buys a half-migrated state that no one ships.
**Trade-offs:** one reviewable store PR series with ported unit tests, rather than interleaving with view rewrites; views then consume a stable, tested layer.

```js
// plugins/pinia-api.js
import ThinxApi from '@/core/api';
import { API_HOSTNAME } from '@/env';
const api = new ThinxApi(API_HOSTNAME);               // same constructor arg as main.js today
export const piniaApi = () => ({ $api: api });        // pinia.use(piniaApi)
```

Mapping rules (apply mechanically, review diffs side by side):

| Vuex 3 | Pinia |
|--------|-------|
| `state: { ... }` | `state: () => ({ ... })` |
| `mutations` | fold into actions (`this.items = ...`); keep a named action only where a side effect rides along (`setAccessToken` also calls `this.$api.setAccessToken`) |
| `actions` with `{ commit, dispatch, state }` | `actions` using `this`; `dispatch('x')` -> `this.x()` |
| cross-module `dispatch('profile/fetchProfile')`, `commit('profile/saveProfile', {}, { root: true })` | `useProfileStore().fetchProfile()` **called inside the action** (lazy, avoids import cycles auth <-> profile) |
| `getters` returning functions + `mapGetters` in `methods:` (Phase 6 G1 convention) | ordinary Pinia getters read via the store or `storeToRefs`; retire the G1 convention and note it in conventions docs |
| module-private variables (`expiryTimerId`, `hydratePromise` in `auth.js`) | keep as module-level `let`, outside state, exactly as today |
| `store.$api` (set in `main.js`) | Pinia plugin above |
| `this.$store.getters["auth/getAccessToken"]` in components | `useAuthStore().accessToken` |

Security invariants carried over unchanged: tokens live in memory only (`clearLegacyAuthStorage()` still scrubs), `logout` resets the profile store (`48.1-REVIEW WR-01`), and `scheduleExpiry` renews silently through `hydrateSession`. Replace `vue-jwt-decode` (a Vue-2-era plugin package) with `jwt-decode` or the `atob` decode `api.js` already has. `isJwtValid` is the only caller.

### Pattern 4: Global mixins become either nothing or a plain composable

- `layoutMixin` (`appConfig`, `decodeHtml`): **delete.** No template or script reads either (grep). If a colour map is needed later, import `config.js` directly.
- `hostnames` mixin (5 consumers: `AppFooter`, `Visits`, `PasswordReset`, `OAuthReturn`, `Login`): become `useHostnames()`. The values depend only on build-time env plus `window.location.origin`, so compute them **once at module load**. The `created()` mutation and the `Vue.prototype.$hostnames = {}` shim disappear. That removes the exact footgun `footer-hostnames.cjs` was written to catch (a component that forgot the mixin silently got an empty `$hostnames`). Keep the `/api/v2` suffix, trailing-slash trim, and the protocol fix-up (`fixUrlProtocol`), and keep the "dev leaves API untouched" branch via `import.meta.env.DEV`.
- Replace Vue 2 idioms in the shell while touching it: `router.onReady` -> `await router.isReady()`; `NavigationDuplicated` try/catch in `App.vue` -> `isNavigationFailure(err, NavigationFailureType.duplicated)` (vue-router 4 returns failures instead of throwing); catch-all `path: '*'` -> `/:pathMatch(.*)*`; guard `next()` calls -> return values; `require('@/assets/...')` (Header, Profile) -> `new URL(..., import.meta.url)` or `import.meta.glob`.

### Pattern 5: Rollbar as a thin plugin carrying the scrub config verbatim

Rollbar's own Vue 3 docs show a plain plugin over the `rollbar` npm package (`app.config.errorHandler` + `provide`). `@rollbar/vue` named in the design doc is optional. Either way, move these verbatim from `main.js`: the token-shape gate (`/^[0-9a-f]{32,}$/i`, never pin the length), the `console.warn` when absent, `scrubFields`, `scrubTelemetryInputs: true`, `captureUncaught`/`captureUnhandledRejections`, `payload.environment = VUE_APP_ENVIRONMENT`, `code_version = VUE_APP_BUILD_HASH`, `source_map_enabled: false`. Because the SDK is now bundled instead of loaded from a CDN, the CDN origins in CSP can eventually shrink (see CSP). Add a unit test that inspects the configured payload, since scrubbing is a stated parity item.

---

## Data Flow

### Request Flow (unchanged contract)

```
 Page (script setup) -> Pinia action -> this.$api.$get/$post (core/api.js, byte-identical)
        ^                                   | fetch(baseApiUrl + '/api/v2' + path, credentials:'include',
        |                                   |       Authorization: Bearer <memory token>, X-XSRF-TOKEN)
   store state  <- parseResult <-  nginx /api/ proxy -> api:7442
```

Nothing about the API contract, CSRF double-submit (`utils/cookies.js` single-flight prime and retry-once), or the in-memory token model changes. That is why `core/api.js` and `utils/cookies.js` must remain byte-identical copies.

### Boot / auth flow (must be reproduced exactly)

```
 cold load of /#/app/devices
   main.js -> createApp(App).use(pinia).use(router)
   router.beforeEach: PUBLIC_PATHS pass; /app/*: in-memory token ? ok : authStore.hydrateSession()
        -> ensureCsrfToken(); POST /session/token (httpOnly cookie -> fresh access token)
        -> not authed -> '/login'; ADMIN_PATHS -> isAdminSession() (loads profile if store is {}; fails closed)
   App.vue created: await router.isReady(); hydrateSession({ forcePrime: path === '/oauth-return' });
        '/' or '/app' -> '/app/dashboard'
```

The `forcePrime` on `/oauth-return` (XSRF cookie bound to the session the GET `/oauth/*` destroyed) and the `PUBLIC_PATHS` list duplicated in `App.vue` and the router (comment says "keep in sync") are load-bearing. Export one `PUBLIC_PATHS` constant from `router.js` and import it in `App.vue` while porting.

### Cutover data flow

```
 Phase A (dark):   all users -> html/ (Vue 2).   thx_console=next -> html-next/ (Vue 3). Same origin, same API.
 Flip:             default -> html-next/.         thx_console=legacy -> html/ (escape hatch).
 Rollback:         swap the two map lines back; service update --force. Seconds.
 Retire:           remove html/, the map, the Vue 2 build stage; promote next/ to vue/.
```

---

## Strangler Cutover in nginx: What Is and Is Not Possible

| Mechanism | Verdict | Reason |
|-----------|---------|--------|
| `location /v3/ { ... }` per route group | **Not possible** | Hash routing: the server only ever sees `/`. The reset email and OAuth return URLs are generated by the API as `/#/...` and land on `/` regardless. |
| Separate hostname (e.g. `next.console...`) | Possible, **expensive** | Needs DNS + Traefik router + the API's `CORS_ALLOWED_ORIGINS` (CORS_ENFORCE is true), OAuth return-origin allowlist, reset redirect, and a CSP origin on both consoles. Not exercising the real origin means real OAuth/reset/CSRF never get verified. |
| Path prefix (`/v3/`) on same origin | Partial | CORS/CSRF/cookies work, but OAuth return and reset links still land on `/` (Vue 2), so two of the riskiest flows cannot be tested. Hash routing under a sub-path also needs `base`. |
| **Cookie `map` on `/`, dual dist (recommended)** | **Use this** | Full fidelity on the real URL; flip is a map default; rollback is the same edit reversed. |
| Image-tag swap (fallback B) | Acceptable | Simplest; no pre-flip prod canary; slower rollback (pull). |

Sequence for the operator, each step in the established D-15 edit procedure (commit live file as rollback point; validate with `docker run --rm --entrypoint nginx -v new:/etc/nginx/conf.d/default.conf:ro <image> -t`; write **in place** with `cat new > file`, never `mv`/`cp`; `docker service update --force --no-resolve-image thinx_vue`, then `thinx_console`; run `scripts/console-live-headers.sh`):

1. **Gluster edit #1:** add the `map` + `root $console_root` with default = Vue 2. Zero behaviour change. The file is shared with `thinx_console` (legacy), whose image has no `/usr/share/nginx/html-next`. A browser carrying `thx_console=next` that visits `rtm.thinx.cloud` could get a 404 from the legacy console. Run `nginx -t` against the legacy image, then send a request with the cookie to a throwaway legacy container and confirm it still serves its index. If it does not, make the `map` legacy-safe (for example also key it on `$host`). **This is the one real risk of the shared file; test it explicitly.**
2. Canary window on the real URL (cookie opt-in).
3. **Gluster edit #2:** flip the default. Define the rollback window up front (suggested: one release, at least 7 days of real use) before step 4.
4. **Retire:** remove v2 dist/stage, the map, tighten CSP (below), promote `next/`.

Verification after each edit: a header diff against `swarm-configs/console-default.conf.prod`, plus a grep for a new symbol in the served bundle (AGENTS.md: verify a deploy by grepping a new symbol, not by trusting a digest).

---

## Env / CSP Contract Preservation

### Env

| Item | Preserved how |
|------|---------------|
| Dockerfile `ARG`/`ENV` names and the parent CI `--build-arg` list | Untouched (the CI file is in the parent repo; early-plan task: confirm no new variable is needed; none should be) |
| `VUE_APP_API_HOSTNAME` empty -> falls back to `window.location.origin` | Same expression in `useHostnames`/`ThinxApi` (Cypress depends on it: `VUE_APP_API_HOSTNAME=` in `test`/`test:ci`) |
| Build hash precedence, 7-char cut, `'dev'` fallback | `build-env.cjs`; Rollbar `code_version`; footer shows only a 7-hex id |
| `ENVIRONMENT -> VUE_APP_ENVIRONMENT` | `build-env.cjs`; fix NODE_ENV only on the build command |
| `VUE_APP_BUILD_YEAR` | `build-env.cjs` |
| `NODE_OPTIONS=--openssl-legacy-provider` | Do not set it in the Vue 3 stage (webpack-4-era crutch). Keep it only in the Vue 2 stage until retirement |
| Node version | The Vue 3 stage should use the build image's own Node (the recent `console-build-env` commit moved it to Node 24 LTS; confirm with `node -v` in the stage) rather than repeating `curl nvm | bash`. Fewer network and supply-chain steps |
| Build-stage assertions | `yarn test:csp:dist` for Vue 2 and its `next/` equivalent both run in the Dockerfile and fail the image build |

### CSP (the dependency-CDN question)

Key facts:
- The Vue 2 dist references exactly one external URL itself: `https://fonts.googleapis.com/css` (the `@import url(...)` at the top of `theme.scss`). Carry it over in the SCSS port and nothing changes for `style-src`/`font-src`.
- Origins like `cdn.rollbar.com`, `d37gvrvc0wt4s1.cloudfront.net` and `cdnjs.cloudflare.com` are pinned in the canonical CSP but are not referenced by the built bundle. The cloudfront host is, to my knowledge, Rollbar's legacy snippet CDN (MEDIUM; confirm). `vue-rollbar` loads the SDK at runtime, which is why `cdn.rollbar.com` had to be added to production `script-src` on 2026-09-24. A bundled `rollbar` (Pattern 5) makes them unnecessary.
- No chart, editor or calendar library in the target stack loads from a CDN (bundled by Vite). amCharts 4's geodata and the Crisp relay (`*.crisp.chat`, `wss://client.relay.crisp.chat`) are not used.
- Vite inlines assets under 4 KB as `data:` URIs; `data:` is already allowed by `default-src`/`style-src`. The runtime-only `vue` build needs no `unsafe-eval`; do **not** alias `vue` to the compiler build.
- `style-src 'unsafe-inline'` must stay (Vue `:style` bindings, bootstrap-vue-next popovers/tooltips).

Rules:
1. **Superset-before-flip, subtract-after-window.** Never remove an origin in the same release as the flip. The Vue 2 app is the rollback target and still needs them.
2. **Four-file lockstep for any CSP change:** the gluster file (the only one production reads), `swarm-configs/console-default.conf.prod` snapshot, `vue/default.conf`, `src/default.conf` (legacy). The parent CI's `scripts/check-console-headers.js` ("Console header parity (SEC-CSP-04)") compares them and will fail on drift. Because the dual-dist image keeps **one** `default.conf`, that gate keeps working without changes. A second conf file would not.
3. **`unsafe-eval` does not go away with this cutover.** The shared gluster file keeps it for the classic console (the Vue image's `default.conf` already omits it, and the `csp.cjs` gate and Docker stage assert it). Dropping it is SEC-CSP-05 and is coupled to retiring the legacy console, not to Vue 3.
4. **Prove it in a browser, not just by grep.** `csp.cjs` only inspects HTML for inline scripts/handlers. Add a smoke pass (Cypress) that loads the **built** Vue 3 dist from nginx using the exact prod CSP (`console-default.conf.prod`) and fails on any `securitypolicyviolation` event across login -> dashboard -> devices -> transformer editor. This is what catches a CDN or worker origin a new library quietly needs. The existing `test:csp:browser` script is the natural base.
5. The test script's HTML scan covers `public/`; Vite's `index.html` is at project root, so the adapted `csp.cjs` must scan `next/index.html` and `next/dist`.

---

## New vs Modified vs Unchanged

### New (all under `vue/next/` unless noted)

| Item | Notes |
|------|-------|
| Vite project: `package.json`, `yarn.lock`, `vite.config.js`, `build-env.cjs`, `index.html` | Own lockfile; tracked |
| `src/env.js`, `router.js`, `plugins/*`, `composables/*`, Pinia stores | Ports of `main.js`, `Routes.js`, `store/*`, mixins |
| Vue 3 pages/components rewritten for bootstrap-vue-next + BS5 | The real cost (about 41 SFCs, ~7.1k SFC lines; ~400 `b-*` usages) |
| Vitest unit harness + ports of the logic-level tests | Template-render tests move to `@vue/test-utils` or are covered by Cypress |
| `tests/security/csp.cjs` (adapted) + browser CSP smoke | Under `next/` |
| Cypress (upgraded) specs and stubs copied from `../cypress` | Parity oracle; selectors relying on BS4 classes need `data-cy` |
| `perf-budget.json` (re-baselined) | No legacy chunk; patterns follow the chosen Rollup file names |
| Dockerfile `build-v3` stage; runtime `COPY --from=build-v3 ... /usr/share/nginx/html-next` | Name all stages; today's `COPY --from=0` is positional |
| `scripts/check-shared-parity` (new, small) | Fails CI if `vue/src/core/api.js` or `vue/src/utils/cookies.js` differ from the `next/` copies, so a Vue 2 security fix cannot be silently dropped |
| Runbook: cutover + rollback (operator steps above) | Goes with the other runbooks in the parent repo |

### Modified (existing files)

| File | Change |
|------|--------|
| `vue/default.conf` | Add the `map` and `root $console_root`; default stays Vue 2 until the flip. Mirror to the gluster file via D-15 and refresh the `console-default.conf.prod` snapshot |
| `vue/Dockerfile` | Name stage 0 (`AS build-v2`), add `build-v3`, add second `COPY --from`. `NODE_ENV=production` only on the Vue 3 build command; ARG/ENV block untouched |
| `vue/.dockerignore` | `**/node_modules` |
| `vue/` ESLint ignore | Ignore `next/` |
| Parent `.circleci/config.yml` `test-vue-console` job (outside this directory) | Add `cd services/console/vue/next`: install, unit, build, CSP, Cypress. Existing `build-vue-console` job should need no change |
| `vue/src/*` (Vue 2 app) | **Nothing**, except security fixes, which are forward-ported to `next/` in the same change |

### Reused as-is (copied)

`core/api.js`, `utils/cookies.js`, `utils/*` (`avatar`, `buildLog`, `confirmLeave`, `deviceSettings`, `envJson`, `keyNames`, `platforms`, `transformerUsage`), `config.js`, non-Bootstrap SCSS partials, `assets/`, `fonts/`, Cypress fixtures and stubs, `store/*` *logic* (action bodies, API paths, error semantics).

### Deleted, not ported

`mixins/layout.js`, `Visits/components/{Map,AreaChart,Calendar}`, `components/Sparklines`, `NotificationsDemo/*`, `@amcharts/*`, `apexcharts`/`vue-apexcharts`, `v-calendar`, `animated-number-vue`, `vue-moment`, `@dansmaculotte/vue-crisp-chat`, `vue-toasted`, `awesome-bootstrap-checkbox`, `vue-jwt-decode`. Verify each deletion with a final grep when the corresponding view group lands. The Crisp decision stays deferred.

---

## Suggested Build Order (dependency-driven)

Each phase leaves `thinx-staging` shippable. From Phase 1 on, the Vue 3 build rides in the image dark.

| # | Phase | Contents | Depends on | Exit gate |
|---|-------|----------|------------|-----------|
| 0 | **Verification spikes** (do first, per design doc) | Pin bootstrap-vue-next; prove modal (incl. programmatic), form validation states, breadcrumb, tabs, tooltip directive, toast, pagination-free plain tables. Prove Vite picks `VUE_APP_*` from Docker `ENV`. Confirm `plugin-legacy` inline script claim. Confirm base image Node version. Confirm the cloudfront/cdnjs hosts' origin | none | Go/no-go on UI library; list of components to hand-build |
| 1 | **Toolchain + delivery skeleton, shipped dark** | `vue/next/` scaffold, `vite.config.js`, `build-env.cjs`, `env.js`, `index.html`, Dockerfile `build-v3` + dual-dist runtime, `default.conf` map (default v2), `.dockerignore`/ESLint ignore, adapted `csp.cjs`, CI steps, one placeholder page showing build hash/year | 0 | Image builds in CircleCI; prod image serves Vue 2 unchanged; canary cookie serves a Vue 3 page; footer shows the same 7-hex id; `test:csp:dist` passes for both dists. **Gluster edit #1 happens here or in Phase 5** |
| 2 | **Shell + auth** | Copy `core/api.js`/`utils`; Pinia + `$api` plugin; `auth`, `profile`, `layout` stores; router (hash) + guard; `App.vue` boot; Rollbar plugin; `useHostnames`; toast adapter; Layout/Header/Sidebar/AppFooter/ImpersonationBanner; SCSS theme on BS5 (re-map `_variables.scss` to BS5 vars); Login, OAuthReturn, PasswordReset, Error; stub Dashboard as the landing target | 1 | Cypress `login`, `oauth-return`, `deep-link`, `auth-extras` pass on Vue 3; session-expiry walk; password + OAuth + reset verified on the real URL via canary |
| 3 | **Remaining stores** | `devices, apikeys, repositories, rsakeys, enviros, channels, transformers, buildlog, auditlog, logPaging, stats, admin` as Pinia stores; ported store tests (`log-paging-store`, `device-settings`, `env-json`, ...) in Vitest | 2 | Store tests green; action semantics (network error throws vs refused-keeps-list) preserved |
| 4a | **Simple CRUD group** | Apikeys, Repositories, Rsakeys, Enviros, Channels + shared `List`/`Form`/`IconButton` components. Establishes the BS5 form/modal/validation patterns reused later | 3, spike 0 | matching Cypress specs green |
| 4b | **Devices** | Devices list, DeviceDetail (937 lines: settings, build, transfer, config push, revoke), `BuildLogDialog`, `PlatformBullet`; `moment` -> `dayjs` | 4a (shared components) | `devices`, `device-detail` specs; `device-list-parity` logic re-asserted |
| 4c | **History + build log** | History (audit/builds, inline expand, search, date range), build-log search | 3 | `history`, `build-log-search` specs |
| 4d | **Profile + Admin** | Profile tabs, AdminUsers, impersonation banner/countdown | 2 | `profile`, `admin` specs; PROF-04 negative case still needs a non-admin account |
| 4e | **Transformers + editor** | codemirror 6 / vue-codemirror 6 editor, `confirmLeave`, transformer usage | 4a | `transformers` spec; save-disabled-until-loaded invariant |
| 4f | **Dashboard** | `Visits` + `CheckinsTimeline` on chart.js 4 / vue-chartjs 5, `Widget`, `/stats` store; build-artifact download (DASH-04 stays blocked on G10) | 3 | `dashboard` spec |
| 5 | **Parity verification + hardening** | Same Cypress specs against both apps; browser CSP smoke under the prod CSP; Rollbar scrub payload test; perf budget; manual walks (OAuth, reset, laptop-sleep expiry, impersonation); dead-dependency grep; support-smoke | 4a-4f | Written parity checklist signed off; canary run on prod |
| 6 | **Cutover + retirement** | Gluster edit(s); flip; rollback window; then remove Vue 2 stage/dist/map/cookie, tighten CSP origins, drop `--openssl-legacy-provider`, promote `next/` to `vue/`, update README/AGENTS/runbooks, retire Vue 2 CI steps | 5 | Window elapsed with no rollback; docs updated |

Ordering rationale: the delivery pipeline is the least reversible, silent-failure-prone part (env contract, dev NODE_ENV, gluster-mounted nginx, CSP), so it ships first and dark. Auth/shell precede everything because every page needs the token, CSRF and router guard. Stores precede views so views consume a tested layer. Shared form/modal components (4a) precede Devices (largest). Editor and chart rewrites are isolated and have no downstream dependents, so they go last. Phase 4's sub-slices 4c-4f are independent of each other and can be reordered or parallelised.

---

## Anti-Patterns

### Anti-Pattern 1: Planning route-group cutover for a hash-routed SPA
**What people do:** design `location /devices` -> new app, `location /keys` -> old app.
**Why it's wrong:** the server never receives the hash; external systems (API redirects, emails) hard-code `/#/...`.
**Do this instead:** whole-app swap with a cookie `map`, hash history kept in Vue 3.

### Anti-Pattern 2: `ENV NODE_ENV=production` for the whole Vue 3 stage, or leaving `development`
**What people do:** copy the Dockerfile `ENV` block, or flip it globally.
**Why it's wrong:** `development` ships Vue's dev paths and mis-tags Rollbar; `production` for `yarn install` drops devDependencies.
**Do this instead:** `NODE_ENV=production yarn build` on the build command only; keep `ENVIRONMENT -> VUE_APP_ENVIRONMENT`.

### Anti-Pattern 3: Editing only the image `default.conf`
**What people do:** change `vue/default.conf` and assume prod follows.
**Why it's wrong:** prod reads the gluster file (documented, with a prior incident of inert edits).
**Do this instead:** every nginx/CSP change is a planned operator step with the D-15 procedure and a four-file mirror.

### Anti-Pattern 4: Adding a Vuex 4 / adapter layer "to migrate gradually"
**Why it's wrong:** there is no shared runtime to be gradual about; it doubles the state layer and delays deleting Vuex.
**Do this instead:** one-pass Pinia port with the `$api` plugin so action bodies diff cleanly.

### Anti-Pattern 5: Porting dead code, or swapping libraries for components nobody renders
**Why it's wrong:** amCharts 5, apexcharts 4, v-calendar 3 would be paid for and shipped for nothing, and each adds a dependency surface for the CVE goal.
**Do this instead:** delete; port only what the router can reach.

### Anti-Pattern 6: `@vitejs/plugin-legacy`, `envPrefix: ''`, or per-location `add_header`
Covered above: inline scripts vs. CSP, leaking every `ENV`, silently dropped security headers.

### Anti-Pattern 7: A shared package outside `services/console/vue`
**Why it's wrong:** the CI Docker context cannot see it, and widening the context is a parent-repo change.
**Do this instead:** copy, plus the parity script.

### Anti-Pattern 8: Reusing `tests/unit/*.cjs` against Vue 3
**Why it's wrong:** they are Vue-2 compiler/runtime-bound and read `vue.config.js`.
**Do this instead:** keep them running on the frozen Vue 2 tree; port logic tests to Vitest; let Cypress carry rendering parity.

---

## Scaling Considerations

This is a static SPA behind nginx with a 32 MB / 0.2 CPU service limit, so user-count scaling is not a concern. The relevant dimensions are operational:

| Concern | Now | After migration |
|---------|-----|-----------------|
| Bundle size | Budget: ~7.95 MB raw JS total, ~2.6 MB largest initial chunk (modern + legacy duplicated, plus dead amCharts) | Expect a large drop (no legacy chunk, dead libs gone). Re-baseline `perf-budget.json`; do not reuse the old numbers or the budget stops guarding anything |
| Build time / image size | One webpack build, nvm download each build | Two builds during the window (BuildKit builds independent stages concurrently); remove the Vue 2 stage at retirement |
| Memory in the nginx task | 32 MB limit | Unchanged; two static roots cost disk, not RAM |
| Maintenance surface | Vue 2 EOL, vue-cli maintenance mode | Maintained toolchain; one dependency set |

First bottleneck: the CI test job (parent repo) runs Vue 2 unit + build + Cypress; adding Vue 3 doubles it. Run the Vue 3 job in parallel as its own CircleCI job rather than appending to the serial step.

---

## Integration Points

### External Services

| Service | Integration Pattern | Notes |
|---------|---------------------|-------|
| THiNX API (`/api/v2`) | `core/api.js`, same-origin, cookies + Bearer + XSRF | Unchanged; any API change is out of scope |
| OAuth (GitHub/Google) | Full-page navigation to `API/oauth/*` + `returnTo` origin cookie; return to `/#/oauth-return?t=...` | Hash history is mandatory; origin must stay the same (the API allowlists return origins) |
| Password reset email | Link to `/#/password-reset?reset_key=...` | Same constraint |
| Rollbar | Bundled `rollbar`, posts to `api.rollbar.com` (`connect-src`) | Scrub fields + token-shape gate preserved |
| Google Fonts | CSS `@import url(...)` | CSP `style-src`/`fonts.gstatic.com` unchanged |
| Crisp / Google Analytics | Disabled / env-only | Defer; their CSP entries are retire-later candidates, not part of this cutover |
| CircleCI (parent repo) | `build-vue-console` builds `services/console/vue/Dockerfile` with the VUE_APP_* ARG list | ARG names frozen; test job needs the Vue 3 additions |
| Swarm / Traefik | `thinx_vue` pulls `registry.thinx.cloud:5000/thinx/console:vue`; edge untouched | Do not touch the edge; flip is nginx-level only |

### Internal Boundaries

| Boundary | Communication | Notes |
|----------|---------------|-------|
| `vue/src` (Vue 2) <-> `vue/next/src` | None at runtime. Code copy only | Drift guard script on `core/api.js` and `utils/cookies.js` |
| Image runtime <-> gluster file | Bind mount over `/etc/nginx/conf.d/default.conf` | Four-file mirror and the `check-console-headers.js` gate |
| Vue 2 console <-> legacy console | Same gluster file, two services | The `map` must be safe on `thinx_console` (no `html-next` there). Test with `nginx -t` and a request carrying the cookie |
| Pages <-> stores | Pinia stores only; `$api` injected by plugin | No page calls `fetch` directly except the existing Login/Visits direct-fetch sites, which already go through `useHostnames().API` |
| Store <-> store | Lazy `useXStore()` inside actions | Avoid top-level cross-imports (auth <-> profile cycle) |

---

## Open Questions for Phase-Level Research

1. **bootstrap-vue-next completeness** (Phase 0): programmatic modals (`$bvModal` equivalents are used in several pages), form validation states, tooltip directive, toast. Top risk to the estimate.
2. **Cypress selector coupling to BS4 classes** (Phase 2/5): how many specs would break from BS5 class changes versus `data-cy`. Decides how much the specs can be reused unchanged.
3. **Shared gluster file safety for `thinx_console`** (Phase 1/6): confirm the `map` is inert on the legacy service.
4. **Exact CSP origin inventory** (Phase 0/5): the cloudfront host's identity, and whether `google-analytics` is actually exercised by any code path (the HTML has only a comment).
5. **Base image Node** (Phase 1): confirm Node 24 in `thinxcloud/console-build-env:vue` and that Vite and `sass` support it.
6. **Rollback window length** and who owns the gluster edit (operator decision, Phase 6).

## Sources

- Repo (HIGH): `vue/Dockerfile`, `vue/default.conf`, `vue/vue.config.js`, `vue/package.json`, `vue/src/{main.js,Routes.js,App.vue,core/api.js,store/*,mixins/*}`, `vue/tests/security/csp.cjs`, `vue/tests/unit/*.cjs`, `vue/cypress/support/api-stubs.js`, `vue/perf-budget.json`, `.planning/PROJECT.md`, `docs/superpowers/specs/2026-11-20-vue3-migration-design.md`.
- Parent repo (HIGH): `.circleci/config.yml` (`build-vue-console`, `test-vue-console`), `docker-swarm.yml` (`vue` service and gluster mount), `.planning/runbooks/console-csp-source-of-truth.md`, `AGENTS.md`, `lib/thinx/oauth_return.js`.
- Vite env and mode (MEDIUM-HIGH): https://vite.dev/guide/env-and-mode (NODE_ENV and mode are independent; shell variables take priority over `.env`)
- Vite build / browser targets (MEDIUM-HIGH): https://vite.dev/guide/build (Baseline Widely Available default target; ESM required)
- Vue Router 4 history modes (HIGH): https://router.vuejs.org/guide/essentials/history-mode.html (`createWebHashHistory`, no server config)
- Rollbar Vue 3 setup (MEDIUM): https://docs.rollbar.com/docs/vue-js (npm `rollbar` plugin with `app.config.errorHandler`)
- Not verified online (flagged inline): `@vitejs/plugin-legacy` inline script behaviour; `loadEnv` merging prefixed `process.env` keys; identity of `d37gvrvc0wt4s1.cloudfront.net`.

---
*Architecture research for: Vue 2 -> Vue 3.5 strangler migration of the THiNX console*
*Researched: 2026-11-25*
