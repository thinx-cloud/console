// Pure port of the Vue 2 hostnames mixin (vue/src/mixins/hostnames.js).
//
// No env import and no env-object access here: the caller passes the three named values from
// src/env.js in, so this stays unit-testable in Node. The Vue 2 mixin skipped the protocol
// fix for API when NODE_ENV was 'development'; the production image keeps that condition true
// (SPIKE-04), so API is never protocol-fixed here. CONSOLE and LANDING always are.

export function fixUrlProtocol(url) {
  return url.indexOf('://') > -1 || url[0] === '/' ? url : 'https://' + url;
}

export function computeHostnames({ api, console: consoleHost, landing }, origin) {
  const apiBase = api || origin;
  return Object.freeze({
    API: (apiBase || '').replace(/\/$/, '') + '/api/v2',
    CONSOLE: fixUrlProtocol(consoleHost || origin),
    LANDING: fixUrlProtocol(landing || origin),
  });
}

// Installs the frozen object as a global property. Vue 3 public instances cannot take a
// per-instance `this.$hostnames = ...` write, so components read it via the global.
export function installHostnames(app, hostnames) {
  app.config.globalProperties.$hostnames = hostnames;
  return hostnames;
}
