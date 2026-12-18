// The ONLY module allowed to read import.meta.env.
//
// Named properties are read one at a time, never the bare import.meta.env object:
// a bare reference defeats constant folding and inlines every VUE_APP_* value
// (including the Rollbar token) into the public bundle.
//
// Raw values only. Do not export a derived "is development" flag here: Phase 3
// replaces the hostname selection with an explicit variable, not import.meta.env.DEV.

// Folds to a compile-time constant, so exactly one marker string survives in the
// dist and the dist contract can prove the build ran in production mode even
// though the Dockerfile keeps ENV NODE_ENV=development.
export const MODE_MARKER = import.meta.env.PROD ? 'thx-mode:prod' : 'thx-mode:dev';

export const buildHash = String(import.meta.env.VUE_APP_BUILD_HASH || '');
export const buildYear = String(import.meta.env.VUE_APP_BUILD_YEAR || '');
export const environment = String(import.meta.env.VUE_APP_ENVIRONMENT || '');

// Hostname and token reads (Phase 3, AUTH-01/AUTH-03). Named properties only, one per line.
// The Rollbar token is inlined as a literal by design; the dist contract forbids the env
// object surviving in the dist, not literals.
export const apiHostname = String(import.meta.env.VUE_APP_API_HOSTNAME || '');
export const consoleHostname = String(import.meta.env.VUE_APP_CONSOLE_HOSTNAME || '');
export const landingHostname = String(import.meta.env.VUE_APP_LANDING_HOSTNAME || '');
export const rollbarAccessToken = String(import.meta.env.VUE_APP_ROLLBAR_ACCESS_TOKEN || '');
