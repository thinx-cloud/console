// Cypress 10+ configuration (replaces cypress.json from Cypress 9).
//
// Top-level keys are shared by every testing type; baseUrl, specPattern,
// supportFile and testIsolation belong to the e2e block. execTimeout was removed
// in Cypress 16 (and nothing here calls cy.exec), and the old `component` block
// is gone because no component tests exist.
const { defineConfig } = require('cypress');

module.exports = defineConfig({
  defaultCommandTimeout: 10000,
  taskTimeout: 60000,
  pageLoadTimeout: 60000,
  requestTimeout: 10000,
  responseTimeout: 30000,
  chromeWebSecurity: false,
  // Config only: setting blockHosts at test time throws since Cypress 15.
  blockHosts: ['fonts.googleapis.com', 'fonts.gstatic.com', '*.gvt1.com'],
  e2e: {
    baseUrl: 'http://localhost:3000',
    // slowTestThreshold is only valid inside a testing-type block in Cypress 10+.
    slowTestThreshold: 10000,
    specPattern: 'cypress/integration/**/*.spec.js',
    supportFile: 'cypress/support/e2e.js',
    testIsolation: true,
    setupNodeEvents(on, config) {
      // CYPRESS_* variables feed `env` only, and Cypress 16 removed the
      // synchronous Cypress.env(). The spec-level skip gates need a synchronous
      // answer, so publish PUBLIC booleans to `expose` here. Secrets (passwords,
      // admin credentials) NEVER go to expose; the login commands read them with
      // cy.env([...]) inside the command chain.
      config.expose = Object.assign({}, config.expose, {
        LIVE_LOGIN: String(config.env.LIVE_LOGIN) === '1',
        // Same rule as cypress/support/credentials.js: a user name from either
        // variable AND a password from either variable (they may be mixed).
        HAS_LOGIN_CREDS: !!(
          (config.env.THINX_TEST_USER || config.env.LOGIN_USERNAME) &&
          (config.env.THINX_TEST_PASSWORD || config.env.LOGIN_PASSWORD)
        ),
        HAS_ADMIN_CREDS: !!(config.env.ADMIN_USER && config.env.ADMIN_PASS),
      });
      return config;
    },
  },
});
