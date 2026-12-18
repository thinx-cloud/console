// Transformers list (XFORM-01, TRANS-04, Phase 6c): the own Vue 3 spec for what the frozen shared
// transformers.spec.js does not pin (it covers the two-row delete and the Keep dismiss only):
//  - the typed-confirm gate: the Delete button stays disabled until the input trims to exactly
//    "confirm" (case-sensitive), one confirmation writes once, and Esc / backdrop / Keep send nothing;
//  - the single-row trash (singular copy, no names list) and the selection pruned after a delete;
//  - the create modal: a blank or a duplicate name is refused inline with no request, a valid name
//    sends exactly one write that keeps the existing transformers and appends the new one;
//  - the load-error branch: a failed profile read shows the non-dismissible alert and NO table;
//  - hostile names (markup, quotes) render as inert text in the row, the names list and the question.
// It uses the frozen support layer only (cy.stubThinxApi, cy.visitAppRoute) and runs through
// vue/next/scripts/run-oracle.sh. Every value is a synthetic fixture. The fail-on-[Vue warn] hook
// runs after each test; a securitypolicyviolation listener and a console.error spy cover the rest.
const API = '/api/v2';
const BODY = 'dmFyIHRyYW5zZm9ybWVyID0gZnVuY3Rpb24oKXt9Ow==';
// Cypress hands over a JSON request body already parsed; accept either form.
const parsed = (body) => (typeof body === 'string' ? JSON.parse(body) : body);
const written = (req) => parsed(req.body).info.transformers;

const profile = (transformers) => ({
  success: true,
  response: {
    owner: 'test-owner-0000',
    username: 'cypress-test',
    admin: false,
    avatar: '',
    info: { first_name: 'Cypress', last_name: 'Tester', email: 'cypress@example.test', transformers },
  },
});

const THREE = [
  { utid: 'utid-1', alias: 'passthrough', body: BODY },
  { utid: 'utid-2', alias: 'battery', body: BODY },
  { utid: 'utid-3', alias: 'sigfox', body: BODY },
];

describe('Transformers list (Vue 3)', function() {

  beforeEach(function() {
    cy.viewport(1536, 754);
    cy.stubThinxApi();
  });

  // A hard load of the Transformers route with a CSP violation recorder and a console.error spy.
  const visit = () => {
    cy.visitAppRoute('/app/transformers', {
      session: true,
      onBeforeLoad(win) {
        cy.spy(win.console, 'error').as('consoleError');
        win.__cspViolations = [];
        win.document.addEventListener('securitypolicyviolation', (e) => win.__cspViolations.push(e.violatedDirective));
      },
    });
  };
  const noViolations = () => {
    cy.get('@consoleError').should('not.have.been.called');
    cy.window().its('__cspViolations').should('have.length', 0);
  };
  const select = (name) => cy.contains('[data-cy=transformer-row]', name).find('input[data-cy=transformer-select]').check({ force: true });

  // A stateful profile: reads serve `current`, a POST /profile replaces it with the written list and
  // is counted. The read before the write still sees the old list (the store reads first).
  const stateful = (initial) => {
    let current = initial;
    cy.intercept({ method: 'POST', pathname: API + '/profile' }, (req) => {
      current = written(req);
      req.reply({ statusCode: 200, body: { success: true, response: 'profile_updated' } });
    }).as('postTransformers');
    cy.intercept({ method: 'GET', pathname: API + '/profile' }, (req) => {
      req.reply({ statusCode: 200, body: profile(current) });
    }).as('getProfile');
  };

  describe('typed-confirm delete (TRANS-04)', function() {

    beforeEach(function() {
      stateful(THREE);
      visit();
      cy.get('[data-cy=transformer-row]').should('have.length', 3);
    });

    it('Should keep Delete disabled until the input trims to exactly "confirm", then write once', function() {
      select('passthrough');
      select('battery');
      cy.get('[data-cy=transformer-bulk-delete]').click();
      cy.get('#transformer-delete-modal').should('be.visible');
      cy.get('[data-cy=transformer-delete-input]').should('be.focused');
      cy.get('[data-cy=transformer-delete-submit]').should('be.disabled');

      // Wrong words, a different case, an embedded space: never enabled.
      ['conf', 'confirmx', 'Confirm', 'CONFIRM', 'con firm', 'delete'].forEach((text) => {
        cy.get('[data-cy=transformer-delete-input]').clear();
        cy.get('[data-cy=transformer-delete-input]').type(text);
        cy.get('[data-cy=transformer-delete-submit]').should('be.disabled');
      });
      // Pressing Enter in the input while it does not match sends nothing.
      cy.get('[data-cy=transformer-delete-input]').type('{enter}');
      cy.get('@postTransformers.all').should('have.length', 0);
      cy.get('#transformer-delete-modal').should('be.visible');

      // Surrounding spaces are ignored: the trimmed word enables it.
      cy.get('[data-cy=transformer-delete-input]').clear();
      cy.get('[data-cy=transformer-delete-input]').type('  confirm  ');
      cy.get('[data-cy=transformer-delete-submit]').should('be.enabled');
      cy.get('[data-cy=transformer-delete-submit]').click();

      cy.wait('@postTransformers').its('request.body').should('deep.equal', {
        info: { transformers: [{ utid: 'utid-3', alias: 'sigfox', body: BODY }] },
      });
      cy.get('#transformer-delete-modal').should('not.exist');
      cy.get('[data-cy=transformer-row]').should('have.length', 1);
      // The selection was pruned with the rows: nothing is selected, the bulk button is disabled.
      cy.get('[data-cy=transformer-bulk-delete]').should('be.disabled').and('contain', 'Delete selected');
      cy.get('@postTransformers.all').should('have.length', 1);
      noViolations();
    });

    it('Should send nothing on Esc, a backdrop click or Keep, and reset the typed word on reopen', function() {
      select('battery');
      cy.get('[data-cy=transformer-bulk-delete]').click();
      cy.get('#transformer-delete-modal').should('be.visible');
      cy.get('[data-cy=transformer-delete-input]').type('confirm');
      cy.get('[data-cy=transformer-delete-submit]').should('be.enabled');

      // Esc.
      cy.get('[data-cy=transformer-delete-input]').type('{esc}');
      cy.get('#transformer-delete-modal').should('not.exist');
      // Reopened: the typed word is gone and Delete is disabled again.
      cy.get('[data-cy=transformer-bulk-delete]').click();
      cy.get('#transformer-delete-modal').should('be.visible');
      cy.get('[data-cy=transformer-delete-input]').should('have.value', '');
      cy.get('[data-cy=transformer-delete-submit]').should('be.disabled');

      // Backdrop (a click on the modal container outside the dialog).
      cy.get('#transformer-delete-modal').click('topLeft');
      cy.get('#transformer-delete-modal').should('not.exist');

      // Keep.
      cy.get('[data-cy=transformer-bulk-delete]').click();
      cy.get('[data-cy=transformer-delete-input]').type('confirm');
      cy.get('[data-cy=transformer-delete-keep]').click();
      cy.get('#transformer-delete-modal').should('not.exist');

      cy.get('@postTransformers.all').should('have.length', 0);
      cy.get('[data-cy=transformer-row]').should('have.length', 3);
      // The selection survives a dismissed delete.
      cy.get('[data-cy=transformer-bulk-delete]').should('contain', 'Delete selected (1)');
      noViolations();
    });

    it('Should delete a single row from its trash with the singular copy and no names list', function() {
      cy.contains('[data-cy=transformer-row]', 'passthrough').find('[data-cy=transformer-delete]').click();
      cy.get('#transformer-delete-modal').should('be.visible');
      cy.get('[data-cy=transformer-delete-question]').should('contain', 'Delete the transformer "passthrough"? This cannot be undone.');
      cy.get('[data-cy=transformer-delete-names]').should('not.exist');
      // The shared devices fixture has one device (udid-z) using utid-1.
      cy.get('[data-cy=transformer-delete-usage]').should('contain', '1 device will stop applying it.');
      cy.get('[data-cy=transformer-delete-keep]').should('contain', 'Keep transformer');
      cy.get('[data-cy=transformer-delete-submit]').should('contain', 'Delete transformer').and('be.disabled');
      cy.get('[data-cy=transformer-delete-input]').type('confirm');
      cy.get('[data-cy=transformer-delete-submit]').click();

      cy.wait('@postTransformers').then(({ request }) => {
        expect(written(request).map((t) => t.utid)).to.deep.equal(['utid-2', 'utid-3']);
      });
      cy.get('[data-cy=transformer-row]').should('have.length', 2);
      cy.get('@postTransformers.all').should('have.length', 1);
      noViolations();
    });

    it('Should keep the dialog open with an error when the write fails, and write nothing else', function() {
      cy.intercept({ method: 'POST', pathname: API + '/profile' }, { statusCode: 500, body: { success: false, response: 'nope' } }).as('failedWrite');
      cy.contains('[data-cy=transformer-row]', 'sigfox').find('[data-cy=transformer-delete]').click();
      cy.get('[data-cy=transformer-delete-input]').type('confirm');
      cy.get('[data-cy=transformer-delete-submit]').click();
      cy.wait('@failedWrite');
      cy.get('[data-cy=transformer-delete-error]').should('contain', 'Could not delete the transformer. Try again.');
      cy.get('#transformer-delete-modal').should('be.visible');
      cy.get('[data-cy=transformer-row]').should('have.length', 3);
      cy.get('@failedWrite.all').should('have.length', 1);
    });

  });

  describe('create modal (XFORM-01)', function() {

    beforeEach(function() {
      stateful(THREE);
      visit();
      cy.get('[data-cy=transformer-row]').should('have.length', 3);
      cy.get('[data-cy=transformer-add]').should('be.enabled').click();
      // Typing is only safe once the open transition is over (.show), not merely visible.
      cy.get('#create-transformer-modal.show').should('be.visible');
      cy.get('[data-cy=transformer-create-input]').should('be.visible');
    });

    it('Should refuse a blank name inline and send no request', function() {
      cy.get('#create-transformer-modal').contains('button', 'Create Transformer').click();
      cy.get('[data-cy=transformer-create-feedback]').should('contain', 'Enter a transformer name.');
      cy.get('[data-cy=transformer-create-input]').type('   ');
      cy.get('#create-transformer-modal').contains('button', 'Create Transformer').click();
      cy.get('[data-cy=transformer-create-feedback]').should('contain', 'Enter a transformer name.');
      cy.get('#create-transformer-modal').should('be.visible');
      cy.get('@postTransformers.all').should('have.length', 0);
      cy.get('[data-cy=transformer-row]').should('have.length', 3);
    });

    it('Should refuse a duplicate name (trimmed) inline and send no request', function() {
      cy.get('[data-cy=transformer-create-input]').type('  battery ');
      cy.get('[data-cy=transformer-create-input]').should('have.value', '  battery ');
      cy.get('#create-transformer-modal').contains('button', 'Create Transformer').click();
      cy.get('[data-cy=transformer-create-feedback]').should('contain', 'A transformer with this name already exists.');
      cy.get('#create-transformer-modal').should('be.visible');
      cy.get('@postTransformers.all').should('have.length', 0);
    });

    it('Should send exactly one write for a valid name, keep the others and close the dialog', function() {
      cy.get('[data-cy=transformer-create-input]').type('Battery Parser');
      cy.get('#create-transformer-modal').contains('button', 'Create Transformer').click();
      cy.wait('@postTransformers').then(({ request }) => {
        const list = written(request);
        expect(list).to.have.length(4);
        expect(list.slice(0, 3)).to.deep.equal(THREE);
        expect(list[3].alias).to.equal('Battery Parser');
        expect(list[3].utid).to.be.a('string').and.not.be.empty;
        expect(list[3].body).to.be.a('string').and.not.be.empty;
      });
      cy.get('#create-transformer-modal').should('not.exist');
      cy.get('[data-cy=transformer-row]').should('have.length', 4);
      cy.get('[data-cy=transformer-row]').should('contain', 'Battery Parser');
      cy.get('@postTransformers.all').should('have.length', 1);
      noViolations();
    });

    it('Should show a failed create in the dialog and keep the typed name', function() {
      cy.intercept({ method: 'POST', pathname: API + '/profile' }, { statusCode: 500, body: { success: false, response: 'nope' } }).as('failedWrite');
      cy.get('[data-cy=transformer-create-input]').type('Fresh one');
      cy.get('#create-transformer-modal').contains('button', 'Create Transformer').click();
      cy.wait('@failedWrite');
      cy.get('[data-cy=transformer-create-feedback]').should('contain', 'Could not create the transformer. Try again.');
      cy.get('[data-cy=transformer-create-input]').should('have.value', 'Fresh one');
      cy.get('[data-cy=transformer-row]').should('have.length', 3);
    });

  });

  describe('load error', function() {

    it('Should show the non-dismissible load error and NO table when the profile read fails', function() {
      cy.intercept({ method: 'GET', pathname: API + '/profile' }, { statusCode: 500, body: { success: false, response: 'down' } }).as('getProfile');
      visit();
      cy.get('[data-cy=transformers-load-error]').should('contain', 'Could not load transformers. Refresh to retry.');
      cy.get('[data-cy=transformers-load-error] button').should('not.exist');
      cy.get('.transformers-table').should('not.exist');
      cy.get('[data-cy=transformer-row]').should('not.exist');
      cy.get('[data-cy=transformer-bulk-delete]').should('not.exist');
      cy.get('@postProfile.all').should('have.length', 0);
    });

    it('Should show the empty hint (no bulk toolbar) for a profile without transformers', function() {
      cy.intercept({ method: 'GET', pathname: API + '/profile' }, profile([])).as('getProfile');
      visit();
      cy.get('.transformers-table').should('contain', 'No transformers yet. Add one with Add Transformer.');
      cy.get('[data-cy=transformer-row]').should('not.exist');
      cy.get('[data-cy=transformer-bulk-delete]').should('not.exist');
      cy.get('[data-cy=transformers-load-error]').should('not.exist');
    });

  });

  describe('hostile names', function() {

    const EVIL = '<img src=x onerror="window.__pwned=1"><b>bold</b> "quoted"';
    const EVIL2 = '</td><script>window.__pwned=1</script>';

    it('Should render markup in a name as inert text in the row, the names list and the question', function() {
      cy.intercept({ method: 'GET', pathname: API + '/profile' }, profile([
        { utid: 'utid-e1', alias: EVIL, body: BODY },
        { utid: 'utid-e2', alias: EVIL2, body: BODY },
      ])).as('getProfile');
      visit();
      cy.get('[data-cy=transformer-row]').should('have.length', 2);
      cy.get('[data-cy=transformer-name]').first().should('have.text', EVIL);
      cy.get('.transformers-table img, .transformers-table b, .transformers-table script').should('not.exist');

      select(EVIL);
      select(EVIL2);
      cy.get('[data-cy=transformer-bulk-delete]').click();
      cy.get('[data-cy=transformer-delete-names] li').should('have.length', 2);
      cy.get('[data-cy=transformer-delete-names] li').first().should('have.text', EVIL);
      cy.get('[data-cy=transformer-delete-names]').find('img, b, script').should('not.exist');
      cy.get('#transformer-delete-modal').find('img, script').should('not.exist');
      cy.get('[data-cy=transformer-delete-keep]').click();
      // Wait for the close transition: a show() while the first dialog is still hiding is lost.
      cy.get('#transformer-delete-modal').should('not.exist');

      // The single question quotes the name as text as well.
      cy.contains('[data-cy=transformer-row]', 'bold').find('[data-cy=transformer-delete]').click();
      cy.get('[data-cy=transformer-delete-question]').should('contain.text', EVIL);
      cy.get('[data-cy=transformer-delete-question]').find('img, b').should('not.exist');
      cy.window().its('__pwned').should('be.undefined');
      noViolations();
    });

  });

});
