// SEC-01 CSP browser smoke (Phase 7, D-02). Runs the BUILT Vue 3 dist under the EXACT production
// Content-Security-Policy and proves the dist is runtime-only: zero securitypolicyviolation events
// across five scenes (login, dashboard, devices, the transformer editor, a modal), with positive
// controls proving the policy is enforced so a clean run is not vacuous. This is the Vue 3
// equivalent of the frozen Vue 2 vue/tests/security/csp-browser.cjs, which is not edited (freeze).
//
// It only makes sense against vue/next/scripts/serve-dist-csp.mjs, which sends vue/default.conf's
// policy (script-src without 'unsafe-eval', script-src-attr 'none') as a real response header, so it
// is skipped unless the harness passes --expose CSP_SMOKE=1:
//   bash vue/next/scripts/run-csp-smoke.sh --spec cypress/integration/csp-smoke.spec.js --config video=false
// Under run-oracle.sh (Vite dev server, no CSP header) the controls could never fire.
//
// Violations are collected by the shared hook in cypress/support/e2e.js, whose afterEach fails any
// test that saw one. There is deliberately NO eval allow-list: the Vite ESM dist contains no eval, so
// a script-src eval violation is an outright failure. The Vue 2 harness's $toasted probe is gone with
// vue-toasted (toasts go through notify() on Vue 3). Every value is a synthetic fixture, the API is
// stubbed (cy.stubThinxApi) and the Rollbar endpoint is intercepted, so nothing leaves the machine.
const CSP_SMOKE = String(Cypress.expose('CSP_SMOKE')) === '1';

const API = '/api/v2';
const DAY = 24 * 60 * 60 * 1000;
const UTID = 'utid-x';
const encode = (text) => btoa(unescape(encodeURIComponent(text)));
const ok = (response) => ({ statusCode: 200, body: { success: true, response } });

// Check-ins relative to now so chart.js 4 has points in every range window.
const stats = () => ({
  success: true,
  response: {
    DEVICE_CHECKIN: [42],
    DEVICE_NEW: [5],
    DEVICE_REVOCATION: [2],
    BUILD_STARTED: [7],
    BUILD_SUCCESS: [6],
    timeline: { CHECKINS: [0, 3, 12, 100, 300].map((ago) => ({ date: new Date(Date.now() - ago * DAY).toISOString() })) },
  },
});

const profileWithTransformers = () => ({
  success: true,
  response: {
    owner: 'test-owner-0000',
    username: 'cypress-test',
    admin: false,
    avatar: '',
    info: {
      first_name: 'Cypress',
      last_name: 'Tester',
      email: 'cypress@example.test',
      transformers: [{ utid: UTID, alias: 'unicode-parser', body: encode('// csp smoke\nvar transformer = function(status) {\n  return status;\n};') }],
    },
  },
});

(CSP_SMOKE ? describe : describe.skip)('CSP smoke: built dist under the production CSP (Vue 3)', function() {

  beforeEach(function() {
    cy.viewport(1536, 754);
    cy.stubThinxApi();
    // Rollbar is configured in this build (the harness injects a dummy token): its endpoint is
    // answered locally so nothing leaves the machine and the telemetry path can be asserted.
    cy.intercept({ method: 'POST', hostname: 'api.rollbar.com' }, { statusCode: 200, body: { err: 0, result: { uuid: 'csp-smoke' } } }).as('rollbar');
  });

  // Every scene must have been served by the stubs, not by the catch-all that answers 500.
  const noUnstubbedCalls = () => cy.get('@unstubbed.all').should('have.length', 0);

  describe('harness', function() {

    it('Should serve the production policy as a response header (no unsafe-eval, script-src-attr none)', function() {
      cy.request('/').then((res) => {
        const csp = res.headers['content-security-policy'];
        expect(csp, 'Content-Security-Policy response header').to.be.a('string');
        expect(csp).to.match(/(^|;\s*)script-src 'self'/);
        expect(csp).to.include("script-src-attr 'none'");
        expect(csp).to.not.include('unsafe-eval');
        // Cypress adds a nonce to the scripts it injects, and a nonce makes the browser ignore
        // 'unsafe-inline', so the inline-script control below cannot notice that keyword: assert it
        // on the served header instead. (style-src legitimately keeps 'unsafe-inline'.)
        csp.split(';').map((d) => d.trim()).filter((d) => /^script-src(-elem|-attr)?\s/.test(d)).forEach((directive) => {
          expect(directive, 'script directive').to.not.include("'unsafe-inline'");
        });
        // Build placeholders must be substituted, never leaked into the served policy.
        expect(csp).to.not.include('__NGINX_HOST__');
      });
    });

  });

  describe('scenes (each must record zero securitypolicyviolation)', function() {

    it('login: renders the login form', function() {
      cy.visitApp('/#/login');
      cy.get('#username').should('exist');
      cy.get('#password').should('exist');
      // Let late-loading chunks and the Rollbar bootstrap settle before the afterEach reads the list.
      cy.wait(500);
    });

    it('dashboard: paints chart.js and draws the amCharts device map', function() {
      cy.stubThinxApi({ devices: 'api/devices-geo.json' });
      cy.intercept({ method: 'GET', pathname: API + '/stats' }, stats()).as('getStats');
      cy.visitApp('/#/app/dashboard', { session: true });
      cy.wait('@getDevices');
      cy.get('[data-cy=checkins-card] canvas').should('exist');
      // Both libraries are code-split dynamic imports: wait for the map to actually draw.
      cy.get('[data-cy=dashboard-device-map] [role=img]').should('have.attr', 'aria-label', 'Map with 2 device locations');
      cy.get('[data-cy=dashboard-device-map] svg').should('exist');
      cy.get('[data-cy=device-map-error]').should('not.exist');
      cy.wait(500);
      noUnstubbedCalls();
    });

    it('devices: lists the devices', function() {
      cy.visitApp('/#/app/devices', { session: true });
      cy.wait('@getDevices');
      cy.get('table tbody tr').should('have.length.greaterThan', 0);
      cy.wait(500);
      noUnstubbedCalls();
    });

    it('transformer editor: mounts CodeMirror 6 and accepts typing', function() {
      cy.intercept({ method: 'GET', pathname: API + '/profile' }, profileWithTransformers()).as('getProfile');
      cy.visitAppRoute('/app/transformer/' + UTID, { session: true });
      cy.get('[data-cy=transformer-editor-body] .cm-content').should('contain.text', 'csp smoke');
      cy.get('[data-cy=transformer-editor-body] .cm-content').type('x');
      cy.get('[data-cy=transformer-editor-unsaved]').should('be.visible');
      noUnstubbedCalls();
    });

    it('modal: opens the create dialog and the one-time API-key result dialog', function() {
      cy.intercept({ method: 'GET', pathname: API + '/apikey' }, ok([{ name: 'fixture-name-aaaaaaaaaa1', hash: 'fixture-hash-1', alias: 'Build Key' }])).as('getKeys');
      cy.intercept({ method: 'POST', pathname: API + '/apikey' }, ok({ api_key: 'fixture-api-key-not-real', hash: 'fixture-hash-new' })).as('createKey');
      cy.visitAppRoute('/app/apikeys', { session: true });
      cy.wait('@getKeys');
      cy.get('[data-cy=apikey-add]').click();
      cy.get('#create-apikey-modal').should('be.visible');
      cy.get('[data-cy=apikey-create-alias]').type('Smoke Key');
      cy.contains('#create-apikey-modal button', 'Create').click();
      cy.wait('@createKey');
      cy.get('#apikey-result-modal').should('be.visible');
      cy.get('[data-cy=apikey-created-value]').should('have.value', 'fixture-api-key-not-real');
      cy.wait(500);
      noUnstubbedCalls();
    });

  });

  describe('Rollbar probe (Vue 3 handle)', function() {

    it('Should reach $rollbar through #app.__vue_app__ and send telemetry without a violation', function() {
      cy.visitApp('/#/login');
      cy.get('#username').should('exist');
      cy.window().then((win) => {
        const app = win.document.querySelector('#app').__vue_app__;
        expect(app, '#app.__vue_app__').to.be.an('object');
        const rollbar = app.config.globalProperties.$rollbar;
        expect(rollbar, 'configured Rollbar (build must carry the dummy token)').to.be.an('object');
        rollbar.info('CSP smoke telemetry');
      });
      // The bundled Rollbar reaches its (intercepted) endpoint: the live telemetry path ran.
      cy.wait('@rollbar');
    });

  });

  describe('positive controls (the policy is enforced, so zero above means something)', function() {

    beforeEach(function() {
      cy.visitApp('/#/login');
      cy.get('#username').should('exist');
    });

    it('Should block an injected inline <script> (script-src-elem violation, code did not run)', function() {
      cy.window().then((win) => {
        expect(Cypress.drainCspViolations(), 'violations before the control').to.deep.equal([]);
        const script = win.document.createElement('script');
        script.textContent = 'window.inlineCspProbeExecuted = true';
        win.document.body.appendChild(script);
      });
      cy.window().its('inlineCspProbeExecuted').should('not.exist');
      // Drain once, after the event has been delivered (never inside a retrying .should()).
      cy.wait(100);
      cy.then(() => {
        const seen = Cypress.drainCspViolations();
        expect(seen.some((v) => v.startsWith('script-src-elem blocked inline')), 'script-src-elem violation: ' + JSON.stringify(seen)).to.equal(true);
      });
    });

    it('Should block an inline on* event-handler attribute (script-src-attr violation, handler did not run)', function() {
      cy.window().then((win) => {
        expect(Cypress.drainCspViolations(), 'violations before the control').to.deep.equal([]);
        const button = win.document.createElement('button');
        button.setAttribute('onclick', 'window.attributeCspProbeExecuted = true');
        win.document.body.appendChild(button);
        button.click();
      });
      cy.window().its('attributeCspProbeExecuted').should('not.exist');
      cy.wait(100);
      cy.then(() => {
        const seen = Cypress.drainCspViolations();
        expect(seen.some((v) => v.startsWith('script-src-attr blocked inline')), 'script-src-attr violation: ' + JSON.stringify(seen)).to.equal(true);
      });
    });

    it('Should block eval (script-src violation) because the policy has no unsafe-eval', function() {
      cy.window().then((win) => {
        expect(Cypress.drainCspViolations(), 'violations before the control').to.deep.equal([]);
        expect(() => win.eval('1 + 1')).to.throw();
      });
      cy.wait(100);
      cy.then(() => {
        const seen = Cypress.drainCspViolations();
        expect(seen.some((v) => v.startsWith('script-src blocked eval')), 'script-src eval violation: ' + JSON.stringify(seen)).to.equal(true);
      });
    });

  });

});
