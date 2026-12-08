import { fileURLToPath, URL } from 'node:url';
import { createRequire } from 'node:module';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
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
  plugins: [vue(), ignoreAmchartsExportDeps],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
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
