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
