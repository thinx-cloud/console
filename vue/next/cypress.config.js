// Vue 3 Cypress oracle wrapper (D3-09, D3-14).
//
// ESM because vue/next/package.json is "type": "module". It reuses the frozen shared specs
// (../cypress/integration) and the frozen support commands and fail-on-[Vue warn] hook
// (via cypress/support/e2e.js), and runs them against the Vite dev server on 127.0.0.1:3000.
// The frozen vue/cypress.config.js says `localhost`; this wrapper pins the IPv4 loopback the
// dev server actually binds. @cypress/grep lets CYPRESS_grep select tests by title without
// editing the frozen specs. This runs in a dedicated CI stage, not test_vue_next (D3-14).
import { defineConfig } from 'cypress';
import { plugin as cypressGrepPlugin } from '@cypress/grep/plugin';

export default defineConfig({
  defaultCommandTimeout: 10000,
  taskTimeout: 60000,
  pageLoadTimeout: 60000,
  requestTimeout: 10000,
  responseTimeout: 30000,
  chromeWebSecurity: false,
  // Config only: setting blockHosts at test time throws since Cypress 15.
  blockHosts: ['fonts.googleapis.com', 'fonts.gstatic.com', '*.gvt1.com'],
  // The shared support (cy.stubThinxApi) and the shared specs name fixtures as 'api/profile.json'
  // and import '../fixtures/thinx.json'; they live next to the frozen specs, not under vue/next.
  fixturesFolder: '../cypress/fixtures',
  e2e: {
    baseUrl: 'http://127.0.0.1:3000',
    slowTestThreshold: 10000,
    specPattern: [
      'cypress/integration/**/*.spec.js',
      '../cypress/integration/**/*.spec.js',
    ],
    supportFile: 'cypress/support/e2e.js',
    testIsolation: true,
    setupNodeEvents(on, config) {
      // Same public expose booleans as the frozen vue/cypress.config.js: the shared specs
      // read them synchronously (Cypress 16 removed the synchronous Cypress.env()). Secrets
      // never go to expose; the login commands read them with cy.env([...]).
      config.expose = Object.assign({}, config.expose, {
        LIVE_LOGIN: String(config.env.LIVE_LOGIN) === '1',
        HAS_LOGIN_CREDS: !!(
          (config.env.THINX_TEST_USER || config.env.LOGIN_USERNAME) &&
          (config.env.THINX_TEST_PASSWORD || config.env.LOGIN_PASSWORD)
        ),
        HAS_ADMIN_CREDS: !!(config.env.ADMIN_USER && config.env.ADMIN_PASS),
      });
      cypressGrepPlugin(config);
      return config;
    },
  },
});
