// Single source of truth for THiNX test-account credential resolution.
//
// `cy.login()` and the spec-level skip gates MUST agree on what counts as
// "credentials are available". If they drift apart, specs either skip when they
// could have run, or run and throw from inside a `beforeEach` hook.
//
// Credentials come ONLY from an explicit argument or a Cypress env var, never
// from a fixture. The fixture account in thinx.json leaked, so its keys were
// deleted and nothing here may fall back to it (D-02). Cypress exposes
// CYPRESS_FOO to the support code as the env value FOO.
//
// Cypress 16 removed the synchronous Cypress.env(), so the two halves are split:
//   - the skip gates (hasLoginCredentials, liveLoginEnabled) are synchronous and
//     read PUBLIC booleans that cypress.config.js publishes to Cypress.expose()
//     from setupNodeEvents; they never see a secret;
//   - the secrets themselves are read with cy.env([...]), which is asynchronous,
//     so loginCredentials() returns a Cypress chain, not a plain object. Only
//     the login commands call it, inside their own command chain.
//
// A real-API login is opt-in: login.spec.js runs it only when
// liveLoginEnabled() (CYPRESS_LIVE_LOGIN=1) AND hasLoginCredentials() hold. CI
// logs in through the stubbed POST /api/v2/login instead (cy.stubLogin()).

const USER_ENV_NAMES = ['THINX_TEST_USER', 'LOGIN_USERNAME'];
const PASSWORD_ENV_NAMES = ['THINX_TEST_PASSWORD', 'LOGIN_PASSWORD'];

// Explicit argument first, then the env names in order; '' when none is set.
// `values` is the object cy.env([...]) yielded.
export function resolveCredential(explicit, envNames, values) {
  if (explicit) return explicit;
  for (const envName of envNames) {
    const envValue = values && values[envName];
    if (envValue) return String(envValue);
  }
  return '';
}

// Yields { username, password }; either may be '' when unresolvable. Must be
// called from inside a Cypress command or test (it queues cy.env()).
// Never log the result — it carries the password.
export function loginCredentials(user, password) {
  return cy
    .env([...USER_ENV_NAMES, ...PASSWORD_ENV_NAMES], { log: false })
    .then((values) => ({
      username: resolveCredential(user, USER_ENV_NAMES, values),
      password: resolveCredential(password, PASSWORD_ENV_NAMES, values),
    }));
}

// Gate for login-dependent suites. Call from a `function()` hook — never an
// arrow — because the caller needs `this.skip()`.
// HAS_LOGIN_CREDS is published by cypress.config.js with the same rule
// loginCredentials() applies (a user name AND a password from the env names).
export function hasLoginCredentials() {
  return Cypress.expose('HAS_LOGIN_CREDS') === true;
}

// True only for CYPRESS_LIVE_LOGIN=1 (the config compares the string form, so any
// other value — unset, 0, true, yes — keeps it off).
export function liveLoginEnabled() {
  return Cypress.expose('LIVE_LOGIN') === true;
}

// Messages for the cy.log() that accompanies a skip. They name the env vars to
// set, never their values.
export const MISSING_LOGIN_CREDENTIALS =
  'skipping — set CYPRESS_THINX_TEST_USER and CYPRESS_THINX_TEST_PASSWORD to run this suite';

export const LIVE_LOGIN_DISABLED =
  'skipping — set CYPRESS_LIVE_LOGIN=1 with CYPRESS_THINX_TEST_USER and CYPRESS_THINX_TEST_PASSWORD to run the real-API login';
