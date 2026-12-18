// Cypress config for the SEC-01 CSP browser smoke (scripts/run-csp-smoke.sh, D-02). It is the Vue 3
// oracle config (cypress.config.js) plus ONE setting.
//
// Cypress strips every Content-Security-Policy response header from the app under test by default,
// which would make the smoke vacuous: the dist would run with no policy at all. experimentalCspAllowList
// names the directives Cypress must leave in place; for those, Cypress adds a nonce to the inline
// scripts it injects itself, so it keeps working. script-src and script-src-elem carry the check that
// matters (no eval, no inline script, no new script origin) and default-src covers every other fetch
// (img/font/worker/frame), so a dependency that needs a new origin or eval fails here.
//
// It is an array and not a --config flag because Cypress splits --config on commas. The base URL is
// passed by the harness (--config baseUrl=...); the default below is only a fallback.
import base from './cypress.config.js';

export default {
  ...base,
  experimentalCspAllowList: ['default-src', 'script-src', 'script-src-elem'],
  e2e: {
    ...base.e2e,
    baseUrl: 'http://127.0.0.1:4173',
  },
};
