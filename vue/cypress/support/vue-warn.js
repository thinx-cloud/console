// Fail-on-[Vue warn] gate (TEST-03 groundwork), imported from e2e.js.
//
// Vue 2's dev build reports through console.error('[Vue warn]: ...'), Vue 3's through
// console.warn, so both levels are wrapped. Cypress runs against `yarn serve` (dev mode), where the
// warnings exist; a production build strips them. Warnings are collected in a module-level array,
// not on `win`, because testIsolation and reloads recreate the window.
//
// The wrapper calls through to the original console method, and the seven specs that used to
// replace console.error with cy.stub now use cy.spy (which also calls through), so neither order of
// `onBeforeLoad` and `window:before:load` can blind this hook.
//
// Report-only baseline: set the public `FAIL_ON_VUE_WARN` expose value to false (cypress.config.js)
// to collect without failing. Any other value, including unset, enforces. A failing afterEach makes
// Mocha skip the rest of that suite, so baseline report-only first, then enforce.
//
// The seeded proof is cypress/integration/_gate-selftest.spec.js; the failing path itself is
// cypress/support/vue-warn-assert.js, proven from node by `yarn test:unit`.
const { assertNoVueWarnings } = require('./vue-warn-assert');

const warnings = [];

Cypress.on('window:before:load', (win) => {
  ['error', 'warn'].forEach((level) => {
    const original = win.console[level];
    win.console[level] = function (...args) {
      if (String(args[0]).includes('[Vue warn]')) {
        warnings.push(args.map(String).join(' ').slice(0, 300));
      }
      return original.apply(this, args);
    };
  });
});

beforeEach(() => {
  warnings.length = 0;
});

afterEach(function () {
  if (Cypress.expose('FAIL_ON_VUE_WARN') === false) return; // report-only baseline mode
  assertNoVueWarnings(warnings.slice(), this.currentTest.title);
});

// A snapshot of the [Vue warn] messages seen since the test began.
Cypress.Commands.add('vueWarnings', () => cy.wrap(warnings.slice(), { log: false }));

// Used only by the gate self-test, to consume a deliberately seeded warning.
Cypress.Commands.add('clearVueWarnings', () => {
  warnings.length = 0;
});
