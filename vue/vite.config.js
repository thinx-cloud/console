import { fileURLToPath, URL } from 'node:url';
import { createRequire } from 'node:module';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import Components from 'unplugin-vue-components/vite';
import { BootstrapVueNextResolver } from 'bootstrap-vue-next/resolvers';
import ignoreAmchartsExportDeps from './vite-plugins/ignore-amcharts-export-deps.js';

const require = createRequire(import.meta.url);
const { deriveBuildEnv } = require('./build-env.cjs');

// Vite resolves this file before it calls loadEnv, so these assignments reach
// import.meta.env as VUE_APP_* (the same job vue/vue.config.js does for vue-cli).
Object.assign(process.env, deriveBuildEnv(process.env));

export default defineConfig({
  // Hash router served from the nginx root.
  base: '/',
  // Never '': an empty prefix would inline every build-environment variable
  // (including the Rollbar token) into the public bundle.
  envPrefix: ['VUE_APP_'],
  // ESM only: no @vitejs/plugin-legacy (its inline scripts violate the prod CSP).
  // Components resolves kebab <b-*> tags (and <BApp>) from bootstrap-vue-next app-wide, so
  // templates ported from Vue 2 need no per-file imports (SPIKE-01 GO). dts:false writes no
  // components.d.ts and dirs:[] stops it scanning src/components (local components are imported
  // explicitly in this JS project).
  plugins: [
    vue(),
    Components({ resolvers: [BootstrapVueNextResolver()], dts: false, dirs: [] }),
    ignoreAmchartsExportDeps,
  ],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    // CodeMirror 6 (D-05, T-06-10): every @codemirror/* package depends on @codemirror/state and
    // @codemirror/view by caret range, so a split install gives two physical copies and the editor
    // throws "multiple instances of @codemirror/state" only at runtime. Dedupe collapses both to one.
    dedupe: ['@codemirror/state', '@codemirror/view'],
  },
  // Cold-cache oracle flake (Phase 5->7 carry-in): unplugin-vue-components injects the
  // bootstrap-vue-next component imports at .vue transform time, AFTER Vite's initial esbuild dep
  // scan, so on a cold cache Vite discovers them lazily mid-test and triggers a full page reload
  // ("optimized dependencies changed. reloading"). That reload drops an in-flight Cypress
  // interaction (e.g. the Device Detail breadcrumb click in device-detail-leave.spec.js) and times
  // out the next assertion — green on a warm local cache, red in cold CI. Pre-bundling every
  // on-demand <b-*> component the app can render removes all mid-run reloads. Regenerate the list
  // from a cold oracle run and diff it in:
  //   (clear node_modules/.vite) && ORACLE_VITE_LOG=/tmp/v.log \
  //     bash scripts/run-oracle.sh --spec 'cypress/integration/**/*.spec.js'
  //   grep -oE 'bootstrap-vue-next/components/B[A-Za-z]+' /tmp/v.log | sort -u
  optimizeDeps: {
    include: [
      'bootstrap-vue-next/components/BAlert',
      'bootstrap-vue-next/components/BApp',
      'bootstrap-vue-next/components/BBadge',
      'bootstrap-vue-next/components/BBreadcrumb',
      'bootstrap-vue-next/components/BButton',
      'bootstrap-vue-next/components/BCard',
      'bootstrap-vue-next/components/BCollapse',
      'bootstrap-vue-next/components/BContainer',
      'bootstrap-vue-next/components/BDropdown',
      'bootstrap-vue-next/components/BForm',
      'bootstrap-vue-next/components/BFormCheckbox',
      'bootstrap-vue-next/components/BFormFile',
      'bootstrap-vue-next/components/BFormGroup',
      'bootstrap-vue-next/components/BFormInput',
      'bootstrap-vue-next/components/BFormSelect',
      'bootstrap-vue-next/components/BFormTags',
      'bootstrap-vue-next/components/BFormTextarea',
      'bootstrap-vue-next/components/BInputGroup',
      'bootstrap-vue-next/components/BListGroup',
      'bootstrap-vue-next/components/BModal',
      'bootstrap-vue-next/components/BNav',
      'bootstrap-vue-next/components/BNavbar',
      'bootstrap-vue-next/components/BSpinner',
      'bootstrap-vue-next/components/BTooltip',
      // Directive auto-imports (the resolver pulls v-b-* from directives/, a separate optimizer
      // entry from the components above). Only v-b-tooltip is used app-wide.
      'bootstrap-vue-next/directives/BTooltip',
    ],
  },
  // Bootstrap 5.3.8's own SCSS (and the theme, still on @import / global map-get / lighten() / red() /
  // slash division) triggers exactly these five Sass deprecation categories; Vite would print them on
  // every build. Migrating off them is DEFER-04. Anything OUTSIDE this list stays loud, and
  // tests/unit/theme-compile.mjs asserts the theme compiles with zero other warnings.
  css: {
    preprocessorOptions: {
      scss: {
        silenceDeprecations: ['import', 'global-builtin', 'color-functions', 'if-function', 'slash-div'],
      },
    },
  },
  // Vitest reads this file. Without the include it would sweep cypress/integration/*.spec.js
  // (Cypress specs, not Vitest specs) and fail; only the logic specs run here (04-RESEARCH Pitfall 1).
  test: {
    include: ['tests/logic/**/*.spec.js'],
  },
  build: {
    assetsInlineLimit: 0,
    sourcemap: false,
  },
  server: {
    host: '127.0.0.1',
    port: 3000,
    strictPort: true,
    proxy: {
      '/api': { target: 'https://console.thinx.cloud', changeOrigin: true },
      '/device': { target: 'https://console.thinx.cloud', changeOrigin: true },
    },
  },
});
