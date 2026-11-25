# Stack Research

**Domain:** Vue 2.6 to Vue 3.5 migration of the THiNX console SPA (`services/console/vue`), Vite toolchain
**Researched:** 2026-11-25
**Confidence:** HIGH for versions, dates, engines and peers (read straight from the npm registry on 2026-11-25). MEDIUM for bootstrap-vue-next behavioural parity (docs read, no spike yet). MEDIUM for the dev-tooling block.

**Pinning rule used:** exact versions published on or before 2026-11-11 (at least 14 days old). Anything newer is called out as "skipped, too new".

## Headline findings (read these first)

1. **Four of the libraries named in the milestone target list are not used by any live route and should not be ported.** `@amcharts/amcharts4` (only `Visits/components/Map/Map.vue`), `v-calendar` (only `Visits/components/Calendar/Calendar.vue`), `apexcharts`/`vue-apexcharts` (only `components/Sparklines/Sparklines.vue`), `animated-number-vue` (only `Map.vue`). I grepped `src/` for imports of `Map/Map`, `Calendar/Calendar`, `Sparklines`, `AreaChart` and found none outside the files themselves. `Visits.vue` imports only `CheckinsTimeline` (chart.js) and `BuildLogDialog`. No dynamic `import()` exists. They are leftover Light Blue template demo code. Deleting them removes three rewrites (amCharts 5, apexcharts, v-calendar) from the plan. Verify once more at phase start with `git grep`, then delete rather than port.
2. **ApexCharts is no longer MIT.** `apexcharts` 5.3.0 and later (current line is 8.x) ship under a dual license: free only under USD 2M revenue/budget, and "embedding in a product or platform used by other people" needs the paid OEM license. `vue3-apexcharts` 1.11.x requires `apexcharts >= 5.10`. The design doc's "apexcharts 4 + vue3-apexcharts" is therefore a trap (4.x is the last MIT line and vue3-apexcharts current needs 5.10+). Another reason to drop it. `@amcharts/amcharts5` is also "SEE LICENSE" (free tier requires the logo attribution), so it is not a casual add either.
3. **`@rollbar/vue` does not exist on npm** (registry returns 404). Rollbar's own Vue 3 docs use the plain `rollbar` package plus a 6-line plugin that sets `app.config.errorHandler`. That is what to build.
4. **`vue-toastification` is not a Vue 3 option.** Its `latest` tag is 1.7.14 (Vue 2, 2021); the Vue 3 line is a stuck `2.0.0-rc.5`. The design doc listed it. Do not use it. `bootstrap-vue-next` ships `useToast()` and there are only about 6 `$toasted.show(...)` call sites (`Apikeys`, `Profile`, `Rsakeys` x2, `Enviros`, `main.js`).
5. **Dockerfile pins `NODE_ENV=development` for the whole build stage.** Vite honours a shell `NODE_ENV=development` (docs: `import.meta.env.PROD` becomes false, `DEV` true), so `vite build` would ship Vue's development build and skip production-only behaviour. The build script must be `NODE_ENV=production vite build` (or the Dockerfile must stop pinning it). This is the same trap that the current `vue.config.js` Rollbar-environment comment describes.
6. **Version majors moved while the design doc was written.** Vite is on 8.x (Rolldown-based, since 2026-03-12), Pinia is on 4.x (ESM-only, new required peer), vue-router has a 5.x line that is a no-breaking-change superset of 4.x, `bootstrap-vue-next` hit 1.0 on 2026-08-18, ApexCharts is on 8.x. Recommendations below use the current majors except where noted.

## Node engine check (prod build pins Node 22.15 via nvm)

| Package (pinned version) | `engines.node` | Node 22.15 | Node 24 |
|---|---|---|---|
| vite 8.3.7 / @vitejs/plugin-vue 6.0.10 | `^20.19.0 \|\| >=22.12.0` | OK | OK |
| sass 1.107.1 | `>=20.19.0` | OK | OK |
| cypress 16.2.1 | `^22.0.0 \|\| ^24.0.0 \|\| >=26.0.0` | OK | OK |
| eslint 10.14.0 | `^20.19.0 \|\| ^22.13.0 \|\| >=24` | OK (22.15 >= 22.13) | OK |
| vitest 5.1.0 (optional) | `^22.12.0 \|\| ^24.0.0 \|\| >=26.0.0` | OK | OK |
| start-server-and-test 3.0.13 | `^22 \|\| >=24` | OK | OK |
| pinia, vue-router, vue, bootstrap, bootstrap-vue-next, chart.js, codemirror, dayjs, rollbar 4.2.0 | none declared / browser libs | OK | OK |

Floor of the whole stack is **Node 22.13** (ESLint 10), so the `NODE_VERSION="22.15"` nvm pin is sufficient. Do **not** go back to Node 20 (ESLint 10 and Cypress 16 reject it) and do **not** drop below 22.12 (Vite 8). The recent move of `console-build-env` to Node 24 LTS is also compatible with every pin. `ENV NODE_OPTIONS=--openssl-legacy-provider` can be deleted (Rolldown is native; nothing needs the legacy OpenSSL provider), as can `npm install -g ... @vue/cli-service`.

## Recommended Stack

### Core Technologies

| Technology | Version (pin) | Published | Replaces | Why Recommended |
|------------|---------------|-----------|----------|-----------------|
| vue | **3.5.45** | 2026-11-05 | vue 2.6.14, vue-template-compiler | Current stable line (`latest` = 3.5.46, 2026-11-20, skipped as too new). 3.6 is still alpha/beta/rc: do not use. Peers of everything else below require `vue ^3.5`. |
| vite | **8.3.7** | 2026-11-09 | @vue/cli-service 5 (webpack 5), babel, sass-loader 7 | 8.3.8 (2026-11-11) is exactly 14 days old, skipped. 8.x is Rolldown/Oxc based, 8 months and 3 minors old. Same Node floor as Vite 7. 7.3.8 is the fallback if a Rolldown regression bites (plugin-vue 6 supports vite 5 to 8). |
| @vitejs/plugin-vue | **6.0.10** | 2026-10-10 | vue-loader | Peer `vue ^3.2.25 \|\| ^3.6.0-rc.10`, `vite ^5 to ^8`. 6.0.11 (2026-11-12) skipped. |
| pinia | **4.1.0** | 2026-10-14 | vuex 3.6.2 | Official state library. Vuex modules to defineStore is mechanical (state/getters/actions map 1:1). Peer `vue ^3.5.11`. See gotchas: ESM-only, and `@vue/devtools-api` is now a hard peer. |
| @vue/devtools-api | **8.2.1** | 2026-07-25 | n/a | Pinia 4 declares it as a non-optional peer. Install it explicitly because the build uses **yarn classic** (`yarn install --frozen-lockfile`), which does not auto-install peers. |
| vue-router | **4.6.4** | 2025-12-11 | vue-router 3.5.1 | Matches the operator decision (router 4). Peer `vue ^3.5.0`. 4.6.5 (2026-11-13) is a path-matcher bugfix and becomes eligible 2026-11-27. vue-router 5.4.0 is a documented no-breaking-change superset (merges unplugin-vue-router, optional peers only) and is a safe later bump; there is no reason to take it now because the console uses one hand-written `Routes.js`. |
| bootstrap-vue-next | **1.2.4** | 2026-11-10 | bootstrap-vue 2.21.2 | Only maintained Bootstrap-5 component library with BootstrapVue-style API (`BButton`, `BModal`, `BFormGroup`, ...). 1.0.0 shipped 2026-08-18, so it is past the 0.x churn. 1.2.5 / 1.3.0 skipped as too new. Peers: `vue ^3.5.13`, `bootstrap ^5.3.0`; everything else (`reka-ui`, `@vueuse/core`, `@floating-ui/vue`, `vue-router`, `focus-trap`) is an optional peer and is bundled as a dependency. |
| bootstrap | **5.3.8** | 2025-08-26 | bootstrap 4.6.x | Peer of bootstrap-vue-next (`^5.3.0`). 5.3.9 was published 2026-11-11 (exactly 14 days), skipped. Used for **CSS/SCSS only**: bootstrap-vue-next replaces Bootstrap's JS (dropdown/modal/tooltip), so `bootstrap/js` and `@popperjs/core` are not imported (Popper is a declared peer of bootstrap; a yarn peer warning is harmless). |
| unplugin-vue-components | **32.1.0** | 2026-05-20 | `Vue.use(BootstrapVue)` global registration | In 1.x `createBootstrap()` does **not** register components or directives globally (it only wires the registry/RTL/orchestrator). With ~400 `b-*` usages, auto-import through `BootstrapVueNextResolver()` is what keeps templates unchanged and the bundle tree-shaken. The resolver handles directives (`v-b-tooltip`, `v-b-modal`) too. |

### Charts, editor, dates, error reporting

| Library | Version (pin) | Published | Replaces | Notes |
|---------|---------------|-----------|----------|-------|
| chart.js | **4.6.1** | 2026-10-22 | chart.js 2.9.4 | 4.6.2 (2026-11-23) skipped. MIT. Only one live consumer: `CheckinsTimeline.vue` (a single Line chart). |
| vue-chartjs | **5.3.4** | 2026-07-07 | vue-chartjs 3.5.1 | Peer `chart.js ^4.1.1`, `vue ^3 or ^2.7`. 5.3.5 to 5.3.7 (2026-11-19/20) skipped. |
| codemirror | **6.0.2** | 2025-06-19 | codemirror 5 | The `codemirror` meta package (exports `basicSetup`, `EditorView`). |
| vue-codemirror | **6.1.1** | 2022-08-27 | vue-codemirror 4 | Stable but unmaintained since 2022: it is a thin wrapper (peers `vue 3.x`, `codemirror 6.x`). Acceptable because the wrapper is about 300 lines; if it ever breaks, mount `EditorView` in a 40-line component. Only consumer: `TransformerEditor.vue`. |
| @codemirror/lang-javascript | **6.2.5** | 2026-03-02 | `codemirror/mode/javascript` | Replaces the `mode: 'text/javascript'` option. |
| @codemirror/theme-one-dark | **6.1.3** | 2025-06-19 | `codemirror/theme/material.css` | CM6 has no built-in "material" theme. One Dark is the closest first-party dark theme; or write a 15-line `EditorView.theme`. Visual parity is not byte-exact. |
| @codemirror/state / @codemirror/view | **6.7.6** / **6.43.15** | 2026-09-22 / 2026-10-19 | n/a | Pin explicitly: `@codemirror/*` must resolve to exactly one copy of `state` and `view` or the editor throws "Unrecognized extension value". Add `resolve.dedupe: ['@codemirror/state', '@codemirror/view']` in the Vite config as a belt. (view 6.44.0 and commands 6.11.2 are dated 2026-11-25, skipped.) |
| dayjs | **1.11.23** | 2026-08-17 | moment 2.31 + vue-moment | Only two real uses (`moment(val).fromNow()` in `Devices.vue` and `DeviceDetail.vue`); no `| moment` template filter is used anywhere. Needs `dayjs/plugin/relativeTime`. Output strings ("a few seconds ago", "2 hours ago") match moment's, which matters for any unit spec asserting text. |
| rollbar | **4.2.0** | 2026-10-27 | vue-rollbar 1.0.0 (wraps rollbar 2.x) | There is **no `@rollbar/vue`**. Official Vue 3 pattern is `rollbar` + `app.config.errorHandler` + `app.provide('rollbar', rollbar)`. 4.2.1 (2026-11-13, 12 days) skipped. MIT. 4.x browser entry is ESM (`src/browser/rollbar.js`). See gotchas for the config carry-over. |
| jwt-decode | **4.0.0** | 2023-10-27 | vue-jwt-decode 0.1.0 | `vue-jwt-decode` depends on `vue ^2.3.3` and is unmaintained since 2022. Used in `store/auth.js` (2 sites) and `ImpersonationBanner.vue` via `VueJwtDecode.decode(token)`. `import { jwtDecode } from 'jwt-decode'` is a drop-in (named export in v4, no default export). |
| crisp-sdk-web | **1.2.1** | 2026-09-11 | @dansmaculotte/vue-crisp-chat 0.1.0 (peer `vue ^2.3`, last touched 2023) | Official Crisp SDK, MIT, framework-agnostic. **Chat is currently `disabled: true` for GDPR, so do not install it in the migration.** Record the choice and defer. If re-enabled: `Crisp.configure(import.meta.env.VUE_APP_CRISP_WEBSITE_ID)` after consent. There is no maintained Vue-3-specific Crisp wrapper worth depending on. |

### Development tools

| Tool | Version (pin) | Published | Replaces | Notes |
|------|---------------|-----------|----------|-------|
| sass | **1.107.1** | 2026-10-30 | sass 1.49 + sass-loader 7 | Vite drives Sass directly; delete `sass-loader`. Bootstrap 5.3 still uses `@import` internally, so Dart Sass 1.8x+ prints deprecation floods; set `css.preprocessorOptions.scss: { quietDeps: true, silenceDeprecations: ['import', 'global-builtin', 'color-functions', 'mixed-decls'] }`. |
| cypress | **16.2.1** | 2026-10-28 | cypress 9.5.4 | 16.3.0 (2026-11-10) is 15 days old and acceptable if wanted. Jump from 9 to 16 changes config format: `cypress.json` becomes `cypress.config.js` (`e2e.specPattern`, `e2e.supportFile`), support file `cypress/support/e2e.js`, `cy.route` gone (use `cy.intercept`). Existing `cy:test:ci` junit reporter flags carry over. |
| start-server-and-test | **3.0.13** (unchanged) | n/a | n/a | Point it at `vite --port 3000` instead of `vue-cli-service serve`. |
| eslint | **10.14.0** | 2026-10-30 | eslint 8 + `ESLINT_USE_FLAT_CONFIG=false` hack | Flat config only. |
| eslint-plugin-vue | **10.12.0** | 2026-10-26 | eslint-plugin-vue 8 | Use `configs['flat/recommended']`; peer `eslint ^8.57 \|\| ^9 \|\| ^10`, `vue-eslint-parser ^10.3`. |
| vue-eslint-parser | **10.4.1** | 2026-06-02 | n/a | Required by the plugin. |
| prettier | **3.9.10** | 2026-10-10 | prettier 2.5 | Optional; `@vue/eslint-config-prettier` 10.2.0 is the flat-config-compatible release. |
| vitest + @vue/test-utils | **5.1.0** + **2.5.1** | 2026-11-02 / 2026-09-16 | n/a (new) | **Optional.** The 17 `tests/unit/*.cjs` scripts keep working as plain node scripts; add Vitest only if component-level parity specs for modal/validation behaviour (the item the design doc flags as most likely to blow the plan) are wanted. Vitest 5 peer: `vite ^6.4 \|\| ^7 \|\| ^8`. |

Drop entirely (no Vue 3 role): `@vue/cli-plugin-babel`, `@vue/cli-plugin-eslint`, `@vue/cli-service`, `babel.config.js`, `@vue/eslint-config-typescript`, `@vue/tsconfig`, `vue-tsc` 0.31, `typescript` 4.5, `@types/node` 16, `@rushstack/eslint-patch`, `vue-template-compiler`, `webpack-cli` override, `sass-loader`. No TypeScript conversion is in scope, so do not add `vue-tsc` either.

### Carry over unchanged (framework-agnostic CSS, no Vue dependency)

`animate.css`, `font-awesome` 4.7.0, `line-awesome` 1.3.0, `glyphicons-halflings`, `awesome-bootstrap-checkbox` (imported from `src/styles/theme.scss` by relative `node_modules` path, which Vite resolves). **Audit item:** `awesome-bootstrap-checkbox` styles Bootstrap 3/4 `.checkbox` markup and may fight Bootstrap 5 `.form-check`; it is a likely visual-regression source, not a build blocker.

## Installation

```bash
# Core runtime
yarn add vue@3.5.45 vue-router@4.6.4 pinia@4.1.0 @vue/devtools-api@8.2.1 \
  bootstrap@5.3.8 bootstrap-vue-next@1.2.4 \
  chart.js@4.6.1 vue-chartjs@5.3.4 \
  codemirror@6.0.2 vue-codemirror@6.1.1 @codemirror/lang-javascript@6.2.5 \
  @codemirror/theme-one-dark@6.1.3 @codemirror/state@6.7.6 @codemirror/view@6.43.15 \
  dayjs@1.11.23 rollbar@4.2.0 jwt-decode@4.0.0

# Build / dev
yarn add -D vite@8.3.7 @vitejs/plugin-vue@6.0.10 unplugin-vue-components@32.1.0 sass@1.107.1 \
  cypress@16.2.1 eslint@10.14.0 eslint-plugin-vue@10.12.0 vue-eslint-parser@10.4.1 prettier@3.9.10

# Optional component-level parity specs
yarn add -D vitest@5.1.0 @vue/test-utils@2.5.1

# Remove (after cutover; keep until Vue 2 app is retired if both trees coexist)
# vue@2 bootstrap-vue vuex vue-toasted vue-moment moment vue-rollbar v-calendar vue-apexcharts apexcharts
# @amcharts/amcharts4 @amcharts/amcharts4-geodata animated-number-vue vue-jwt-decode
# @dansmaculotte/vue-crisp-chat vue-chartjs@3 chart.js@2 vue-codemirror@4 codemirror@5
```

Because Approach C builds the Vue 3 app beside the Vue 2 app, the two package sets cannot share one `package.json` (`vue` 2 vs 3, `vue-router` 3 vs 4, `vuex`, `bootstrap` 4 vs 5, `chart.js` 2 vs 4 all collide on name). Give the new app its own directory and `package.json`/`yarn.lock` (for example `services/console/vue3/`), and swap it into `vue/` at cutover, or the install will not resolve. The Dockerfile copy/build stage needs a matching change at cutover only.

## Integration notes per package

### Vite 8 + plugin-vue (replaces `vue.config.js`)

- **`index.html` moves to the project root** with `<div id="app"></div><script type="module" src="/src/main.js"></script>`. Vue CLI served `public/index.html`; the current file has no `<%= %>` template variables, so the move is mechanical.
- **Env convention.** Vite exposes only `VITE_*` by default and the code reads `process.env.VUE_APP_*` (about 22 occurrences). To keep the Dockerfile/CircleCI `--build-arg VUE_APP_*` names stable (design decision 6.8), set `envPrefix: ['VITE_', 'VUE_APP_']` in `vite.config.js`. Variables already in `process.env` at build time win and are exposed (documented: env present when Vite runs has highest priority), so `ENV VUE_APP_ROLLBAR_ACCESS_TOKEN=...` from the Dockerfile works with no Dockerfile change. Source must then use **`import.meta.env.VUE_APP_*`**; `process.env.X` is not replaced by Vite. Never set `envPrefix: ''`. Everything with the prefix ends up in the public bundle, which is already true today (the Rollbar token is a `post_client_item` token).
- **`vue.config.js` logic goes into `vite.config.js`**, evaluated before `defineConfig` returns: build-hash precedence `VUE_APP_BUILD_HASH` then `CIRCLE_SHA1` then `git rev-parse --short HEAD`, sliced to 7; `VUE_APP_BUILD_YEAR` default; `VUE_APP_ENVIRONMENT` from `ENVIRONMENT`. Assign to `process.env` at the top of the config file (Vite reads `process.env` after config evaluation for prefixed vars when using `loadEnv`; if in doubt use `define: { 'import.meta.env.VUE_APP_BUILD_HASH': JSON.stringify(hash) }`, which is deterministic). Pin this with a unit spec; a silent miss mislabels every Rollbar item.
- **`NODE_ENV`.** Build script must be `NODE_ENV=production vite build` because the Dockerfile exports `NODE_ENV=development`. Add `import.meta.env.PROD === true` assertion to `test:csp:dist` or a unit spec so a dev build can never ship. `vue.config.js` set `productionSourceMap: false`; Vite default is also no sourcemaps (`build.sourcemap: false`), keep it and keep Rollbar `source_map_enabled: false`.
- **`.vue` extensions are mandatory in imports.** Vite does not resolve `.vue` implicitly. Current code has `import App from './App'`, `import Dashboard from '@/pages/Visits/Visits'`, `import BuildLogDialog from '@/components/BuildLogDialog/BuildLogDialog'`. Add the extension everywhere; do not add `.vue` to `resolve.extensions` (Vite docs advise against it).
- **Alias `@`** : `resolve.alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) }`.
- **`require.context` and `require()`** (Vite has neither): `Devices.vue` and `DeviceDetail.vue` use `require.context('@/assets/thinx/ioticons', false, /^\.\/b_medium_\d\d\.png$/)`; `Header.vue` and `Profile.vue` use `require('@/assets/...')`. Replace with `import.meta.glob('/src/assets/thinx/ioticons/b_medium_??.png', { eager: true, query: '?url', import: 'default' })` and `new URL('../assets/x.png', import.meta.url).href`.
- **Dev proxy.** `vue.config.js` `devServer.proxy: 'https://console.thinx.cloud'` becomes `server.proxy` with a path map and `changeOrigin: true`; the string form does not exist.
- **Router mode.** `Routes.js` uses `mode: 'hash'`, so use `createWebHashHistory()`. Keep hash mode through the migration (nginx has no history-fallback config to change, and the `/app/*` hash redirect logic at `Routes.js` line 144 depends on it). Catch-all `path: '*'` is invalid in router 4: use `path: '/:pathMatch(.*)*'`.
- **No `vue/dist/vue.esm-bundler.js` alias.** Keep the default runtime-only build; CSP `script-src` has no `'unsafe-eval'` and templates are precompiled by plugin-vue. Do not enable `@vue/compat`.
- **CSP surface of the Vite output.** Entry is an external `<script type="module" crossorigin>` plus `modulepreload` links, which `script-src 'self'` allows. Set `build.assetsInlineLimit: 0` so no `data:` URIs appear that the canonical gluster CSP might not whitelist for fonts/images (the in-image CSP does include `data:`, the gluster one is a separate parity item). Both `default.conf` and the gluster CSP already carry `style-src 'unsafe-inline'`, which CodeMirror 6 (injects `<style>` via style-mod) and Floating UI (inline `style` positioning in popovers/tooltips) need. Removing `cdnjs.cloudflare.com`, `d37gvrvc0wt4s1.cloudfront.net` from the CSP is possible only after confirming nothing loads from them; do that in a separate, tested change.
- **Sass.** Replace `~`-prefixed or webpack-style imports with relative or alias paths. `/deep/` and `>>>` become `:deep()`. `theme.scss` already imports by relative `../../node_modules/...` path, which works.
- **No Babel, no legacy plugin.** `browserslist` "> 1%, last 2 versions" is superseded by Vite's default `build.target` (`baseline-widely-available`). `@vitejs/plugin-legacy` 8.2.4 exists if an old browser must be served; do not add it unless asked.
- **Vite 8 specifics:** `build.rollupOptions` is auto-converted to `rolldownOptions` by a compatibility layer, `esbuild` is no longer required, `lightningcss` is a regular dependency. Keep the config minimal so the compat layer is irrelevant.

### Pinia 4 (replaces Vuex 3, about 15 modules)

```js
// main.js
import { createApp } from 'vue'
import { createPinia } from 'pinia'
const app = createApp(App)
app.use(createPinia())   // before app.use(router) if a guard calls a store
app.use(router)
```

- **ESM-only** and **`@vue/devtools-api` ^8.2.1 must be installed alongside** (listed above).
- Port `store.$api = Api` (a property bolted on the Vuex store) to a Pinia plugin or a module singleton: `pinia.use(() => ({ $api: Api }))` or `import { api } from '@/core/api-instance'`. A module singleton is simpler and testable.
- Never call `useXStore()` at module top level before `app.use(pinia)` (router files and `core/api` do this easily). Call inside guards/actions, or pass `pinia` explicitly.
- The project convention "`mapGetters` in `methods:`, not `computed:`" (Phase 6 G1 anti-regression) belongs to Vuex. In Pinia use `storeToRefs()` for state/getters and destructure actions directly; do not carry the old convention across.
- Use the options-style `defineStore('name', { state, getters, actions })` for the mechanical port; it maps 1:1 from Vuex modules. Setup stores are not needed.
- `@pinia/testing` 2.0.2 exists if store specs need `createTestingPinia`; the current `.cjs` specs do not.
- `vue-router` 4's `useRouter()`/`router.currentRoute` must be used instead of `this.$route` inside stores.

### vue-router 4.6.4

- `new VueRouter({ mode:'hash', routes })` becomes `createRouter({ history: createWebHashHistory(), routes })`; install with `app.use(router)`.
- `next()` in guards is still supported but returning a value (`return '/login'`, `return false`) is the preferred form; do not both call `next` and return.
- `router.push()` returns a Promise that rejects on aborted navigation only in some cases; remove `catch(() => {})` shims only after tests pass.
- `<router-view>` + `<keep-alive>` must be written as `<router-view v-slot="{ Component }"><component :is="Component" /></router-view>`.
- `this.$route`/`this.$router` still work in Options API components because the plugin installs them; Pinia stores need `useRouter()`.

### bootstrap-vue-next 1.2.4 + Bootstrap 5.3.8

```js
// main.js
import 'bootstrap/dist/css/bootstrap.css'                 // or the SCSS entry if the theme overrides variables
import 'bootstrap-vue-next/dist/bootstrap-vue-next.css'
```
```vue
<!-- App.vue : one of BApp or createBootstrap() is REQUIRED -->
<BApp><RouterView /></BApp>
```
```js
// vite.config.js
import Components from 'unplugin-vue-components/vite'
import { BootstrapVueNextResolver } from 'bootstrap-vue-next/resolvers'
plugins: [vue(), Components({ resolvers: [BootstrapVueNextResolver()] })]
```

- **Plugin registration (the known trap).** Without `<BApp>` or `app.use(createBootstrap())`, modals/toasts/popovers silently do nothing (no orchestrator). Docs recommend `BApp` for new code; `createBootstrap` is "legacy, still supported" and supports global prop defaults (`createBootstrap({ components: { BButton: { variant: 'primary' } } })`). **Caveat with `BApp`: `useToast()`, `useModal()`, `usePopover()` cannot be called in the same component that renders `<BApp>`; call them from a child.** `App.vue` therefore should render `<BApp><AppShell/></BApp>` and put toast calls in `AppShell`/pages, not in `App.vue`.
- **Components and directives are not global in 1.x.** Use the resolver above (handles `BButton`, `b-button`, and directives like `v-b-tooltip`) or import per file. Because kebab-case `<b-button>` tags exist today, check that the resolver maps `b-*` tags in your templates; if not, run a codemod to PascalCase `<BButton>` as part of the port. Spike this in the first slice.
- **Peers.** Only `vue ^3.5.13` and `bootstrap ^5.3.0` are hard peers. `@vueuse/core` is pinned by the library to `~14.2.1` (it is a dependency, not something to add).
- **`$bvModal` / `$bvToast` / `$root.$emit('bv::show::modal')` are gone, and `$bvModal` is the biggest single API dependency in this app.** Measured in `vue/src`: **41 `$bvModal` call sites = 14 `.show(id)`, 17 `.hide(id)`, 10 `.msgBoxConfirm(...)`**, across Transformers, Channels, AdminUsers, Profile, DeviceDetail, Devices, Repositories, Enviros, Rsakeys, Apikeys and `utils/confirmLeave.js`; plus 15 `<b-modal>` and 7 `v-b-tooltip` usages. `$bvToast` and `bv::` events: 0 hits. Replacements: id-based show/hide become `useToggle(id)` or `useModal()` global hide (docs: "hide modals from anywhere in the app", no orchestrator needed), or `v-model` on `BModal`; `msgBoxConfirm(text, opts)` becomes `await useModal().create({ title, body, okTitle, cancelTitle }).show()` whose resolved value carries `ok: true|false|null` (null = backdrop/other close), and created modals persist until `destroy()` (dispose in a `finally`). **Do not port the 41 sites one by one.** Write one project composable, e.g. `useDialogs()` exposing `show(id)`, `hide(id)` and `confirm(text, opts) -> Promise<boolean>` with the old call shapes, then do a mechanical rewrite. **Spike item for slice 1:** `utils/confirmLeave.js` is a plain module that calls `vm.$bvModal.msgBoxConfirm` from a navigation guard, outside `setup()`; confirm that `useModal()` works there (the orchestrator needs app context; if not, call it from the route-leave component or wrap in `app.runWithContext`). Treat `ok === null` (backdrop click / Esc) as **cancel** for every destructive confirm (revoke device, delete key, delete account), so "not confirmed" never triggers the action. The id-based `show`/`hide` signatures are from docs read, not exercised: verify in the spike (MEDIUM).
- **Toasts replace vue-toasted:** `this.$toasted.show('Copied to clipboard', { type:'success', duration:2000 })` becomes `const { create } = useToast(); create({ body:'Copied to clipboard', variant:'success', modelValue: 2000 })`. `modelValue` as a number is the auto-hide delay in ms. Toast instances persist in the orchestrator store until disposed (docs "Lifecycle and disposal"): for fire-and-forget copy-to-clipboard toasts this is fine, but note it for long sessions. Keep the 10 s default via `createBootstrap` defaults for `BToast` or pass explicitly.
- **Form API differences (BS4 BootstrapVue to Next).** `v-model` is `model-value`/`update:model-value` everywhere. `trim`/`lazy`/`number` props are deprecated: use `v-model.trim`. `label-sr-only` becomes `label-visually-hidden`. `hide-header-close`, `hide-footer`, `hide-header`, `hide-backdrop`, `no-enforce-focus` on `BModal` become `no-header-close`, `no-footer`, `no-header`, `no-backdrop`, `no-trap`. Visibility props follow `v-model` (`visible` and `show` still set the initial state). `html` props are replaced by slots (BBreadcrumb too). `BTabs` `v-model` is now the selected tab **id**; use `v-model:index` for the numeric index; `activate-tab` emits one payload object. `left`/`right` props are `start`/`end`.
- **Tables.** The console uses plain `<table>` plus custom pagination by decision (Phase 10), so `BTable` completeness, the main historical risk named in the design doc, does not apply.
- **Bootstrap 4 to 5 class pass (not covered by the library):** `.ml-*`/`.mr-*` to `.ms-*`/`.me-*`, `.pl-/.pr-` to `.ps-/.pe-`, `.text-left/right` to `.text-start/end`, `.float-left/right` to `.float-start/end`, `.form-group` and `.form-row` removed (use `.mb-3` / `.row g-*`), `.sr-only` to `.visually-hidden`, `data-toggle` to `data-bs-toggle`, `.custom-control*` and `.custom-select` replaced by `.form-check*` and `.form-select`, `.badge-*` to `.text-bg-*`, `.input-group-append/prepend` removed, `.btn-default` removed (the current `TransformerEditor.vue` uses `variant="default"`; map to `secondary`), `.close` to `.btn-close`. Do this as a deliberate sweep with a grep list, not find-and-replace (design doc states the same).
- Bootstrap theme SCSS: the Light Blue theme overrides Bootstrap 4 variables; with 5.3 prefer `@use`/`@import` of `bootstrap/scss/functions`, then your variable overrides, then `bootstrap/scss/bootstrap`, and keep the `silenceDeprecations` list from the Sass row.

### chart.js 4.6.1 + vue-chartjs 5.3.4

- Chart.js 4 is tree-shaken: register what you use or nothing renders and the console says `"line" is not a registered controller`.
  ```js
  import { Chart as ChartJS, LineController, LineElement, PointElement, CategoryScale, LinearScale, Filler, Tooltip, Legend } from 'chart.js'
  ChartJS.register(LineController, LineElement, PointElement, CategoryScale, LinearScale, Filler, Tooltip, Legend)
  ```
- `CheckinsTimeline.vue` uses `extends: Line` + `mixins.reactiveProp` + `this.renderChart(...)`. All of that is removed in vue-chartjs 5: use `<Line :data="chartData" :options="chartOptions" />` (reactive by props), prop name `data` not `chart-data`.
- Options renames from Chart.js 2: `scales.xAxes[]/yAxes[]` to `scales.x/y`, `legend` to `plugins.legend`, `tooltips` to `plugins.tooltip`, `fill` datasets need the `Filler` plugin registered, `ticks.beginAtZero` to `beginAtZero` on the scale. No date adapter needed (category labels from `dateAxis`).
- Set `maintainAspectRatio: false` with the 280 px fixed-height wrapper already present.

### CodeMirror 6 + vue-codemirror 6.1.1

```vue
<Codemirror v-model="form.body" :extensions="[basicSetup, javascript(), oneDark, EditorState.tabSize.of(2)]" :style="{ height: '400px' }" />
```
- `import { Codemirror } from 'vue-codemirror'` (named, capital C; Vue 2 used lowercase `codemirror`). `basicSetup` from `codemirror`, `javascript` from `@codemirror/lang-javascript`, `oneDark` from `@codemirror/theme-one-dark`, `EditorState` from `@codemirror/state`.
- No `.CodeMirror` CSS class exists any more (the scoped `.CodeMirror { ... }` block in `TransformerEditor.vue` is dead); style with `.cm-editor`/`.cm-scroller` or `EditorView.theme`. No `codemirror/lib/codemirror.css` import.
- `@input="hasChanges = true"` becomes `@update:model-value` or `@change`/`@update` (`update` carries `ViewUpdate`; filter on `docChanged` to avoid marking dirty on cursor moves). This matters because `hasChanges` drives the `confirmLeave` navigation prompt (Phase 3 behaviour).
- Line wrapping off is the default; `lineNumbers` is inside `basicSetup`.

### dayjs 1.11.23

```js
import dayjs from 'dayjs'; import relativeTime from 'dayjs/plugin/relativeTime'; dayjs.extend(relativeTime)
dayjs(val).fromNow()
```
`moment(val).fromNow()` and `dayjs(val).fromNow()` produce the same strings for the same buckets. Put it in one `utils/time.js` so the two call sites share it. `moment(undefined)` is "now" and `dayjs(undefined)` is also "now", but `moment(null)` is invalid and so is `dayjs(null)`; keep the null guards.

### rollbar 4.2.0 (replaces vue-rollbar)

```js
// plugins/rollbar.js
import Rollbar from 'rollbar'
export default {
  install(app, config) {
    const rollbar = new Rollbar(config)
    app.config.errorHandler = (error, instance, info) => {
      rollbar.error(error, { vueInfo: info, component: instance?.$options?.name })
      if (import.meta.env.DEV) console.error(error)
    }
    app.provide('rollbar', rollbar)
    app.config.globalProperties.$rollbar = rollbar   // keeps reportCsrfRejection(this.$rollbar, ...) call sites working
  },
}
```
- **Carry the config verbatim**: `accessToken`, `captureUncaught`, `captureUnhandledRejections`, the 8-entry `scrubFields`, `scrubTelemetryInputs: true`, `payload.environment`, `payload.client.javascript.code_version` / `source_map_enabled: false`, and the "32+ hex, do not pin length" token regex guard. These are security parity items. Confirm each option is still accepted by 4.x: they are core options, but vue-rollbar 1.0.0 wrapped rollbar 2.x, so the jump is 2.x to 4.x with majors 3.0 (2026-02-27) and 4.0 (2026-10-06). 4.0.0 notes list the dropped Node 18 server support and a server-side ReDoS fix only; I found no browser config breaking change, but treat "scrub a known-secret value end to end" as a required acceptance test, not an assumption.
- `import.meta.env.VUE_APP_ENVIRONMENT || import.meta.env.MODE` replaces the `VUE_APP_ENVIRONMENT || NODE_ENV` expression. Note `MODE` is `production` for a normal `vite build`, which is why the explicit `ENVIRONMENT` re-export must stay.
- Vue 3 passes `(err, instance, info)`; `instance` is a component proxy, not a `vm` with `$options` in script-setup components: guard with optional chaining.
- Rollbar's docs example calls `createApp(App).mount()` a second time by mistake; mount the same `app` instance.
- Rollbar CDN/API origins in the CSP (`api.rollbar.com`, `cdn.rollbar.com`) stay unchanged. Session Replay (`rollbar/replay`) is off by default; do not enable it (records DOM).

### Crisp (deferred)

Keep chat disabled. Do not port `Vue.use(CrispChat, { disabled: true })`; delete it and the dependency, keep `*.crisp.chat` in the CSP until the product decision on GDPR consent is made. When re-enabled, load `crisp-sdk-web` lazily after consent.

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| Vite 8.3.7 | Vite 7.3.8 | If a Rolldown-specific build bug appears. Same Node floor, same plugin-vue. Zero config differences for this app. |
| vue-router 4.6.4 | vue-router 5.4.0 | If file-based routing or data loaders are wanted later. Drop-in, no breaking changes. Not needed now. |
| Pinia 4.1.0 | Pinia 3.0.4 | If a CommonJS consumer (e.g. a `.cjs` unit spec importing a store) must `require()` it: Pinia 4 is ESM-only. The `tests/unit/*.cjs` harness mostly reads files, so this is unlikely, but test early. |
| `useToast()` from bootstrap-vue-next | vue-toastification | Do not: no stable Vue 3 release. |
| bootstrap-vue-next | PrimeVue / Vuetify / Element Plus | Only if a redesign becomes in scope; each is a full re-skin of about 400 usages. |
| chart.js 4 + vue-chartjs 5 | Drop charts, use CSS/SVG sparkline | If the check-ins timeline is no longer valued. It is one chart; keep it. |
| vue-codemirror 6.1.1 | Hand-rolled `EditorView` mount | If vue-codemirror breaks on a future Vue release (unmaintained since 2022). |
| dayjs | `Intl.RelativeTimeFormat` (zero dependency) | Reasonable given only two `fromNow()` calls. dayjs was the operator decision and its strings match moment, so unit specs stay green. |
| rollbar + 6-line plugin | Sentry/other | Out of scope; Rollbar projects and tokens exist. |
| jwt-decode 4 | hand-written `atob` base64url decode | Fine for three call sites; jwt-decode handles base64url padding and UTF-8 correctly, so prefer the library. |

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| `@vue/compat` (3.5.46) | Cannot run BootstrapVue 2 or any Vue-2-only plugin; design doc already rejected Approach A. | Clean Vue 3 app, Approach C. |
| `@rollbar/vue` | Does not exist on npm. | `rollbar` 4.2.0 + `app.config.errorHandler` plugin. |
| `vue-toastification` | Latest stable (1.7.14) is Vue 2; Vue 3 line is stuck at `2.0.0-rc.5`. | `useToast()` from bootstrap-vue-next. |
| `apexcharts` >= 5.3 / `vue3-apexcharts` 1.11.x | Non-MIT license; embedding in a product used by others needs the paid OEM license; vue3-apexcharts current requires apexcharts >= 5.10. And it is dead code here. | Delete `Sparklines`; use chart.js if a sparkline is ever needed. |
| `@amcharts/amcharts5` + geodata | License requires attribution/commercial license; its only consumer (`Map.vue`, USA demo map with mock cities) is unreferenced. A real device map is a separate planned feature (needs real client IPs first per AGENTS.md ingress NAT note) and should pick its library then (MapLibre/Leaflet are MIT; evaluate amCharts 5 5.21.5 only if its license suits). | Delete `Map.vue`; no map library in this milestone. |
| `v-calendar` 3.1.2 (`next` tag, last release 2023-10-13; `latest` tag is still 2.4.2) | Dead code (`Calendar.vue` unreferenced), and stale. | Delete; if a date picker is ever needed, `BFormDatepicker`/`BCalendar` already ship in bootstrap-vue-next. |
| `animated-number-vue` | Vue 2 only, only used by dead `Map.vue`. | Delete. |
| Vuex 4 | Lower effort, but maintenance-mode; the operator chose Pinia. | Pinia 4. |
| `vue-moment`, `moment` | Vue 2 plugin, moment is in maintenance mode, 2 call sites. | dayjs. |
| `vue-jwt-decode` | Depends on vue 2, unmaintained. | `jwt-decode` 4.0.0. |
| `@dansmaculotte/vue-crisp-chat` | Peer `vue ^2.3`, unmaintained since 2023. | `crisp-sdk-web` 1.2.1 when re-enabled. |
| `vue-codemirror` 4/5, `codemirror` 5 | Vue 2 / legacy editor. | CM6 stack above. |
| `@vitejs/plugin-legacy` | Not needed; target is modern browsers. | Default `build.target`. |
| `vue-tsc`, TypeScript | No TS conversion in scope. | n/a |
| `--api.insecure`-style shortcuts, `process.env.*` in source | Vite does not inline `process.env.X`. | `import.meta.env.X`. |
| Vue-CLI-era webpack features in source (`require.context`, `require()` of assets, `~` Sass imports, extensionless `.vue` imports) | No Vite equivalent. | `import.meta.glob`, `new URL(..., import.meta.url)`, relative/alias imports, explicit `.vue`. |

## Stack Patterns by Variant

**If the Vue 2 app must keep building from `vue/` during Approach C:**
- Put Vue 3 in a sibling directory with its own `package.json` and lockfile (see Installation note).
- Because Vue 2 is frozen to security-only, nothing else in this stack needs to coexist with it.

**If a Vue 3-specific CSP or nginx change is needed at cutover:**
- Hash routing means no `try_files` change; the only nginx delta is the new `dist/` content and asset names (Vite emits `assets/*-[hash].js`).
- Update `default.conf` and the gluster canonical CSP together; `tests/security/csp.cjs --dist` must run against the Vite `dist/`.

## Version Compatibility

| Package A | Compatible With | Notes |
|-----------|-----------------|-------|
| vue 3.5.45 | pinia 4.1.0 (`vue ^3.5.11`), vue-router 4.6.4 (`^3.5.0`), bootstrap-vue-next 1.2.4 (`^3.5.13`), vue-chartjs 5.3.4, vue-codemirror 6.1.1 | All satisfied. |
| vite 8.3.7 | @vitejs/plugin-vue 6.0.10 (`vite ^5 to ^8`), vitest 5.1.0 (`^6.4 \|\| ^7 \|\| ^8`), sass 1.107.1 (peer `^1.70`) | Satisfied. |
| bootstrap-vue-next 1.2.4 | bootstrap `^5.3.0` | 5.3.8 pinned. |
| pinia 4.1.0 | @vue/devtools-api `^8.2.1` (hard peer), typescript optional | Install devtools-api explicitly under yarn 1. |
| vue-router 5.x | pinia `^3.0.4 \|\| ^4.0.2`, vite `^7.3 \|\| ^8` (all optional peers) | Only relevant if you choose 5.x later. |
| vue3-apexcharts 1.11.3 | apexcharts `>= 5.10` | Reason not to add it. |
| @codemirror/* | single `state` and `view` instance | Pin and `resolve.dedupe`. |
| Node 22.15 | every pin above | Floor is 22.13 (ESLint 10). |

## Confidence per area

| Area | Confidence | Basis |
|------|------------|-------|
| Versions, dates, engines, peers | HIGH | `npm view` against the registry on 2026-11-25. |
| Dead-code finding (amCharts/apex/v-calendar/animated-number) | HIGH | Repository grep of `src/`; re-verify at phase start. |
| ApexCharts/amCharts licensing | MEDIUM-HIGH | npm `license` field plus `LICENSE.md` on the apexcharts repo; amCharts license not read in full. Legal read is the operator's. |
| bootstrap-vue-next integration (BApp/createBootstrap, resolver, toasts, modals, renames) | MEDIUM | Official docs and migration-data in the repo read; `createBootstrap` source read; no spike run. Kebab-case `<b-*>` resolution by the resolver is unverified. |
| Vite env/NODE_ENV behaviour | HIGH | Vite docs (env-and-mode). Config-file `process.env` assignment ordering is MEDIUM, hence the `define` fallback. |
| Rollbar 4 config parity | MEDIUM | Release notes read; options not exercised. Needs an end-to-end scrubbing test. |
| Dev-tool block (ESLint 10, Cypress 16, flat config) | MEDIUM | Versions and engines verified; migration effort from Cypress 9 and ESLint 8 not measured. `eslint-plugin-cypress` 7.x was published 2026-11-19 to 11-22, all under two weeks: pick the newest release at least 14 days old when installing. |

## Sources

- npm registry (`npm view <pkg> dist-tags / time / engines / peerDependencies / license`), queried 2026-11-25: vue, vite, @vitejs/plugin-vue, pinia, @vue/devtools-api, vue-router, bootstrap, bootstrap-vue-next, unplugin-vue-components, chart.js, vue-chartjs, codemirror, vue-codemirror, @codemirror/*, dayjs, rollbar, jwt-decode, crisp-sdk-web, apexcharts, vue3-apexcharts, @amcharts/amcharts5, v-calendar, vue-toastification, sass, cypress, eslint, eslint-plugin-vue, vitest, @vue/test-utils (HIGH)
- https://github.com/bootstrap-vue-next/bootstrap-vue-next (releases 1.0.0 to 1.3.0; `apps/docs/src/docs/migration-data/**`; `composables/useToast.md`; `plugins/createBootstrap/index.ts`; `resolvers/index.ts`) (HIGH for what it states)
- https://bootstrap-vue-next.github.io/bootstrap-vue-next/docs.html (installation, BApp vs createBootstrap, composable caveat) (HIGH)
- https://vite.dev/guide/env-and-mode (NODE_ENV vs mode, env prefix) and https://vite.dev/blog/announcing-vite8 (Node floor, lightningcss) (HIGH)
- https://github.com/vuejs/pinia releases (v4.0.0 notes: ESM-only, devtools-api peer) and https://github.com/vuejs/router releases (v5.0.0 "no breaking changes"; v4.6.5 fixes) (HIGH)
- https://docs.rollbar.com/docs/vue-js (Vue 3 plugin pattern with `app.config.errorHandler`) and https://github.com/rollbar/rollbar.js releases v3.0.0 to v4.2.1 (HIGH / MEDIUM)
- https://github.com/apexcharts/apexcharts.js `LICENSE.md` (dual license, OEM clause) (HIGH)
- Repository read: `vue/package.json`, `vue/src/main.js`, `vue/src/Routes.js`, `vue/vue.config.js`, `vue/Dockerfile`, `vue/default.conf`, `.circleci/config.yml` build args, plus greps for library usage (HIGH)

---
*Stack research for: Vue 2.6 to Vue 3.5 migration of the THiNX console*
*Researched: 2026-11-25*
