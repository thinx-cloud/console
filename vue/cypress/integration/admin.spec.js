
describe('Admin Features feature', function() {

  beforeEach(function() {
    // The leaked test/tset fixture must stay non-admin forever. Admin specs
    // require a separate Throw Away admin account, provisioned via
    // CYPRESS_ADMIN_USER / CYPRESS_ADMIN_PASS env vars in the CircleCI
    // `console` context. When those creds aren't set (local dev, forks),
    // skip the whole admin suite gracefully.
    // HAS_ADMIN_CREDS is a public boolean published by cypress.config.js; the
    // credentials themselves are read by cy.loginAsAdmin() via cy.env().
    if (!Cypress.expose('HAS_ADMIN_CREDS')) {
      cy.log('skipping admin suite — CYPRESS_ADMIN_USER / CYPRESS_ADMIN_PASS not set');
      this.skip();
    }
    cy.viewport(1536, 754);
    cy.loginAsAdmin();
    cy.visit('http://localhost:3000/#/app/admin/users');
  });

  it('Should render the admin user-list page with pagination controls (ADMIN-01)', function() {
    cy.get('[data-cy=users-table]').should('be.visible');
    cy.get('[data-cy=users-table] tbody tr').its('length').should('be.greaterThan', 0);
    cy.contains('Page 1 /');
    cy.contains('button', 'Prev');
    cy.contains('button', 'Next');
  });

  it('Should show a confirmation modal then revoke sessions on confirm (ADMIN-02)', function() {
    // it.skip: ADMIN-02 destructively revokes sessions of the test fixture account; safe live-walk done manually per 10-HUMAN-UAT.md
    this.skip();
  });

  it('Should show a confirmation modal then start impersonation on confirm (ADMIN-03)', function() {
    // it.skip: ADMIN-03 needs a non-admin user row plus a clean impersonation lifecycle; live-walk done manually per 10-HUMAN-UAT.md
    this.skip();
  });

  it('Should hide the Impersonate action on admin rows (ADMIN-03 negative)', function() {
    cy.contains('[data-cy=user-row]', 'Yes').within(() => {
      cy.get('[data-cy=session-revoke]').should('exist');
      cy.get('[data-cy=impersonate]').should('not.exist');
    });
  });

});
