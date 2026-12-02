// Seeded-violation proof for the fail-on-[Vue warn] gate (cypress/support/vue-warn.js).
// The leading underscore makes this spec sort first. It emits a [Vue warn] on purpose, asserts the
// hook collected exactly that one message through both console levels, then clears it so the
// gate's own afterEach does not fail this spec. The gate's failing path (afterEach throwing on a
// non-empty list) is proven from node by `node cypress/support/vue-warn-assert.js --selftest`.

describe('Gate self-test: fail-on-[Vue warn]', function() {

  beforeEach(function() {
    cy.viewport(1536, 754);
    cy.stubThinxApi();
    cy.visitApp('/#/app/dashboard', { session: true });
    cy.get('.page-title').should('contain', 'Dashboard');
  });

  it('collects a seeded [Vue warn] raised through console.error and clears it', function() {
    cy.vueWarnings().should('deep.equal', []);
    cy.window().then(function(win) {
      win.console.error('[Vue warn]: seeded violation');
    });
    cy.vueWarnings().should('deep.equal', ['[Vue warn]: seeded violation']);
    cy.clearVueWarnings();
    cy.vueWarnings().should('deep.equal', []);
  });

  it('collects a seeded [Vue warn] raised through console.warn (Vue 3 level) and clears it', function() {
    cy.window().then(function(win) {
      win.console.warn('[Vue warn]: seeded violation (warn level)');
    });
    cy.vueWarnings().should('deep.equal', ['[Vue warn]: seeded violation (warn level)']);
    cy.clearVueWarnings();
  });

  it('ignores console output that is not a [Vue warn]', function() {
    cy.window().then(function(win) {
      win.console.error('ordinary error');
      win.console.warn('ordinary warning');
    });
    cy.vueWarnings().should('deep.equal', []);
  });

  it('still collects after the spec spies on console.error (cy.spy calls through)', function() {
    cy.window().then(function(win) {
      cy.spy(win.console, 'error').as('consoleError');
      win.console.error('[Vue warn]: seeded violation behind a spy');
    });
    cy.get('@consoleError').should('have.been.calledOnce');
    cy.vueWarnings().should('deep.equal', ['[Vue warn]: seeded violation behind a spy']);
    cy.clearVueWarnings();
  });

});
