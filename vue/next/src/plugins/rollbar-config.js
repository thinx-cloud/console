// Rollbar scrub/config contract (OBS-01, D3-07, T-03-07). NO imports, so a plain Node test can
// load it; the real Rollbar constructor is handed in by plugins/rollbar.js.
//
// Every value below is carried over verbatim from vue/src/main.js (Vue 2).

// Do NOT pin the length: post_client_item tokens are not fixed-width, and the two THiNX projects
// are configured with 32 and 96 hex characters. This only has to reject a token that was never
// injected at build time.
export const TOKEN_GUARD = /^[0-9a-f]{32,}$/i;

// Appended to Rollbar's own defaults: the config never sets the overwrite option.
export const SCRUB_FIELDS = [
  'api_key',
  'apikey',
  'authorization',
  'jwt',
  'owner_api_key',
  'refresh_token',
  'session_key',
  'token',
];

export function buildRollbarConfig({ accessToken, environment, codeVersion }) {
  return {
    accessToken,
    captureUncaught: true,
    captureUnhandledRejections: true,
    scrubFields: SCRUB_FIELDS.slice(),
    // rollbar.js records DOM/network telemetry by default; keep typed values out of it.
    scrubTelemetryInputs: true,
    payload: {
      // The deployment name comes from the ENVIRONMENT build arg (build-env.cjs always sets it),
      // so Vue 2's `|| NODE_ENV` fallback is dead code and is dropped.
      environment,
      client: {
        javascript: {
          code_version: codeVersion,
          // Source maps are not published (vite build.sourcemap is false); nothing is uploaded.
          source_map_enabled: false,
        },
      },
    },
  };
}

// The plugin, with the Rollbar constructor injected so tests can run it without the package.
export function createRollbarPlugin(RollbarCtor) {
  return {
    install(app, { accessToken = '', environment, codeVersion } = {}) {
      if (!TOKEN_GUARD.test(accessToken || '')) {
        // Loud on purpose: a silent skip here hides Rollbar being off entirely.
        console.warn('[rollbar] disabled, VUE_APP_ROLLBAR_ACCESS_TOKEN was not injected at build time');
        // Vue 2 left this undefined; a defined null means an options-API read never warns
        // "property not defined" (the fail-on-[Vue warn] gate) and callers null-check it.
        app.config.globalProperties.$rollbar = null;
        // No errorHandler: as in Vue 2, the handler is only installed when Rollbar is enabled.
        return;
      }
      const rollbar = new RollbarCtor(buildRollbarConfig({ accessToken, environment, codeVersion }));
      app.config.globalProperties.$rollbar = rollbar; // this.$rollbar (Login, PasswordReset)
      app.provide('rollbar', rollbar); // inject('rollbar')
      // Vue swallows render/watcher errors before window.onerror, so report them here.
      app.config.errorHandler = (error, vm, info) => {
        rollbar.error(error, { vueInfo: info, component: vm && vm.$options && vm.$options.name });
        console.error(error);
      };
    },
  };
}
