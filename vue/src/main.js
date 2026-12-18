import { createApp, markRaw } from 'vue';
import { createBootstrap } from 'bootstrap-vue-next';
import App from './App.vue';
// The single full-CSS entry. Components import the light styles/app.scss partial, never this file.
import './styles/theme.scss';
import router from './router.js';
import { pinia } from './pinia.js';
import rollbarPlugin from './plugins/rollbar.js';
import { installUi } from './ui/install.js';
import Api from './core/api.js';
import {
  apiHostname,
  consoleHostname,
  landingHostname,
  buildHash,
  buildYear,
  environment,
  rollbarAccessToken,
  MODE_MARKER,
} from './env.js';
import { computeHostnames, installHostnames } from './hostnames.js';

// BOOT ORDER: each step depends on the previous one.
//   1  api = new Api(apiHostname)       the frozen core; it appends /api/v2 itself, so it gets
//                                       the RAW hostname (empty falls back to the page origin)
//   2  pinia.use($api plugin)           before the app installs Pinia, so every store has $api
//   3  app.use(pinia)                   stores are creatable; guards call useXStore(pinia)
//   4  app.use(createBootstrap())       the orchestrator registry at app level
//   5  app.use(rollbarPlugin)           errorHandler + $rollbar/provide('rollbar'), or $rollbar = null
//   6  the ui primitives                confirm()/notify()/showModal controllers, cached once
//                                       through app.runWithContext (needs step 4)
//   7  app.use(router)                  LAST: the first navigation (and its async guard, which
//                                       may POST /session/token) starts here
//   8  app.mount('#app')                mount first; App.created awaits router.isReady() itself.
//                                       Do NOT gate the mount on isReady(): that changes the
//                                       request order the deep-link spec counts (two session
//                                       token posts on a logged-out cold load).
const api = new Api(apiHostname);
pinia.use(({ store }) => {
  store.$api = markRaw(api);
});

const app = createApp(App);
installHostnames(
  app,
  computeHostnames(
    { api: apiHostname, console: consoleHostname, landing: landingHostname },
    window.location.origin,
  ),
);

// Build facts as one frozen global. The Phase-2 skeleton page used to print these; the dist
// contract still requires the production-mode marker and the three derived build literals to
// survive in the bundle, and the footer (later plan) reads them through env.js directly.
app.config.globalProperties.$build = Object.freeze({
  hash: buildHash,
  year: buildYear,
  environment,
  mode: MODE_MARKER,
});

app.use(pinia);
app.use(createBootstrap());
app.use(rollbarPlugin, { accessToken: rollbarAccessToken, environment, codeVersion: buildHash });
installUi(app);
app.use(router);
app.mount('#app');
