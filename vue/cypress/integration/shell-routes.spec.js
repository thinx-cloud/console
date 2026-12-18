// Catch-all route -> Error page (Vue 3, AUTH-04, SC1; closes TOOL-06's deferred catch-all check).
// Runs only through the Vue 3 oracle (vue/next/scripts/run-oracle.sh); there is no Vue 2
// counterpart. Every request goes to cy.stubThinxApi() or visitApp()'s session-token stub, so
// nothing reaches a real API host. The fail-on-[Vue warn] hook runs after each test, so a route
// that resolves the wrong component or a page that warns fails here.
//
// A session is used so App.vue#created does not bounce an unknown, non-public route to /login:
// the catch-all is reached while authenticated, exactly as Vue 2's `*` rendered ErrorPage for a
// signed-in user.
describe('Catch-all route (Vue 3)', function() {

  beforeEach(function() {
    cy.viewport(1536, 754);
    cy.stubThinxApi();
  });

  it('Should render the 404 Error page for an unknown hash route', function() {
    cy.visitApp('/#/no-such-page', { session: true });
    cy.location('hash').should('eq', '#/no-such-page');
    cy.get('.errorCode').should('contain', '404');
    cy.get('.errorInfo').should('contain', 'Oops, it seems this page does not exist.');
    cy.get('.errorHelp').should('contain', 'If you are sure there must be a page, search for it.');
    // The external footer Console link carries reverse-tabnabbing hygiene (T-03-13).
    cy.get('.pageFooter a[target=_blank]').should('have.attr', 'rel', 'noopener noreferrer');
  });

  it('Should navigate to the dashboard when the Error search button is clicked', function() {
    cy.visitApp('/#/no-such-page', { session: true });
    cy.get('.errorCode').should('contain', '404');
    cy.get('.errorBtn').click();
    cy.location('hash').should('eq', '#/app/dashboard');
    cy.get('.page-title').should('contain', 'Dashboard');
  });

});
