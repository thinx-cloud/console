// Vue 3 oracle support file.
//
// Importing the shared support pulls in cy.stubThinxApi, cy.visitApp,
// cy.confirmOk/confirmCancel and the fail-on-[Vue warn] hook (vue-warn.js), so every spec
// run through this wrapper fails on a Vue warning. Relocated into this tree at Vue 2 retirement
// (08-04): the former frozen vue/cypress/support/e2e.js is now the sibling ./frozen-support.js.
import './frozen-support';
import { register as registerCypressGrep } from '@cypress/grep';

registerCypressGrep();

// Fail-on-CSP-violation gate (Phase 5, research A5). The Vue 3 oracle runs against the Vite dev
// server, so the production CSP is not enforced there; a securitypolicyviolation event still fires
// for any <meta> CSP the page or a spec sets, and the dist run enforces the real policy. Violations
// are collected in a module-level array (testIsolation and reloads recreate the window) and only
// the directive and the blocked origin are recorded, never a URL query or a body. A failing
// afterEach makes Mocha skip the rest of that suite, which is the point: a CSP break must be loud.
const cspViolations = [];

Cypress.on('window:before:load', (win) => {
  win.addEventListener('securitypolicyviolation', (event) => {
    cspViolations.push(`${event.effectiveDirective || event.violatedDirective} blocked ${String(event.blockedURI).split('?')[0].slice(0, 120)}`);
  });
});

beforeEach(() => {
  cspViolations.length = 0;
});

// Positive controls (csp-smoke.spec.js) provoke violations ON PURPOSE to prove the policy bites.
// This hands them the violations recorded so far in the current test and clears the list, so the
// afterEach above does not fail the control that asked for them. Nothing else may call it: every
// other spec still fails on any violation.
Cypress.drainCspViolations = () => cspViolations.splice(0, cspViolations.length);

afterEach(function () {
  expect(cspViolations, `securitypolicyviolation events during "${this.currentTest.title}"`).to.deep.equal([]);
});
