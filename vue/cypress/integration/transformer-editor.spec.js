// Transformer editor (XFORM-01, XFORM-02, Phase 6c, D-05): the own Vue 3 spec for what the frozen
// shared transformers.spec.js does not pin (it only covers the typed-confirm delete). An EditorView
// needs a real DOM, so the CodeMirror 6 invariants are asserted here, not in vitest (the pure
// predicate and the base64 round-trip are in tests/logic/transformers.spec.js):
//  - opening a transformer does NOT mark it dirty (the programmatic load carries no user event);
//  - a real keystroke does, and so does editing the name;
//  - Save round-trips base64 UTF-8 (the POST body decodes to the edited text);
//  - leaving with unsaved changes asks first, "Keep editing" focused, a second leave is refused;
//  - a failed load keeps Save disabled so it cannot blank the record.
// It uses the frozen support layer only (cy.stubThinxApi, cy.visitAppRoute, cy.confirmOk/Cancel) and
// runs through vue/next/scripts/run-oracle.sh. Every value is a synthetic fixture.
const API = '/api/v2';
const UTID = 'utid-x';
const ALIAS = 'unicode-parser';
// Non-ASCII on purpose: a naive btoa() would throw, a naive atob() would show mojibake.
const BODY = '// ünïcode ✓ příliš žluťoučký\nvar transformer = function(status) {\n  return status;\n};';
const encode = (text) => btoa(unescape(encodeURIComponent(text)));
const decode = (stored) => decodeURIComponent(escape(atob(stored)));
// Cypress hands over a JSON request body already parsed; accept either form.
const parsed = (body) => (typeof body === 'string' ? JSON.parse(body) : body);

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

describe('Transformer editor (Vue 3, CodeMirror 6)', function() {

  beforeEach(function() {
    cy.viewport(1536, 754);
    cy.stubThinxApi();
    cy.intercept({ method: 'GET', pathname: API + '/profile' }, profile([
      { utid: UTID, alias: ALIAS, body: encode(BODY) },
      { utid: 'utid-y', alias: 'other', body: encode('// other') },
    ])).as('getProfile');
  });

  // A hard load with a console.error spy and a CSP violation recorder: neither may fire.
  const visit = (utid = UTID) => {
    cy.visitAppRoute('/app/transformer/' + utid, {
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
  const loaded = () => {
    cy.get('[data-cy=transformer-editor-body] .cm-content').should('contain.text', 'ünïcode ✓');
    cy.get('[data-cy=transformer-editor-save]').should('be.enabled');
  };
  const type = (text) => cy.get('[data-cy=transformer-editor-body] .cm-content').type(text);

  describe('open and dirty tracking (D-05)', function() {

    it('Should load the decoded body and name WITHOUT marking the transformer dirty', function() {
      visit();
      loaded();
      cy.get('.page-title').should('contain', ALIAS);
      cy.get('[data-cy=transformer-editor-alias]').should('have.value', ALIAS);
      cy.get('[data-cy=transformer-editor-body] .cm-editor').should('have.length', 1);
      cy.get('[data-cy=transformer-editor-body] .cm-content').should('contain.text', 'var transformer = function(status)');
      cy.get('[data-cy=transformer-editor-unsaved]').should('not.exist');
      noViolations();
    });

    it('Should mark the transformer dirty on a real keystroke in the editor', function() {
      visit();
      loaded();
      cy.get('[data-cy=transformer-editor-unsaved]').should('not.exist');
      type('x');
      cy.get('[data-cy=transformer-editor-unsaved]').should('contain', 'You have unsaved changes.');
      noViolations();
    });

    it('Should mark the transformer dirty when the name is edited', function() {
      visit();
      loaded();
      cy.get('[data-cy=transformer-editor-unsaved]').should('not.exist');
      cy.get('[data-cy=transformer-editor-alias]').type('-v2');
      cy.get('[data-cy=transformer-editor-unsaved]').should('be.visible');
    });

    it('Should indent two spaces on Tab (indentWithTab, indentUnit 2)', function() {
      visit();
      loaded();
      type('{enter}');
      cy.press(Cypress.Keyboard.Keys.TAB);
      cy.get('[data-cy=transformer-editor-save]').click();
      cy.wait('@postProfile').its('request.body').then((raw) => {
        const saved = decode(parsed(raw).info.transformers[0].body);
        expect(saved.endsWith('\n  ')).to.equal(true);
      });
    });

  });

  describe('save round-trips base64 (XFORM-02)', function() {

    it('Should write the edited text base64-encoded (non-ASCII intact), keep the other transformers and leave without a prompt', function() {
      visit();
      loaded();
      type('x');
      cy.get('[data-cy=transformer-editor-unsaved]').should('be.visible');
      cy.get('[data-cy=transformer-editor-save]').click();
      cy.wait('@postProfile').its('request.body').then((raw) => {
        const written = parsed(raw).info.transformers;
        expect(written).to.have.length(2);
        expect(written[0].utid).to.equal(UTID);
        expect(written[0].alias).to.equal(ALIAS);
        expect(written[0].body).to.match(/^[A-Za-z0-9+/]*={0,2}$/);
        const saved = decode(written[0].body);
        expect(saved.startsWith(BODY)).to.equal(true);
        expect(saved.length).to.equal(BODY.length + 1);
        // the untouched transformer is written back exactly as stored
        expect(written[1]).to.deep.equal({ utid: 'utid-y', alias: 'other', body: encode('// other') });
      });
      // The dirty flag was cleared before navigating: no confirm dialog stands in the way.
      cy.hash().should('eq', '#/app/transformers');
      cy.get('#confirm-dialog').should('not.exist');
      cy.get('@postProfile.all').should('have.length', 1);
      noViolations();
    });

    it('Should keep Save disabled and write nothing when the profile cannot be read', function() {
      cy.intercept({ method: 'GET', pathname: API + '/profile' }, { statusCode: 500, body: { success: false } }).as('getProfileFailed');
      visit();
      cy.get('[data-cy=transformer-editor-error]').should('contain', 'Could not load transformers.');
      cy.get('[data-cy=transformer-editor-save]').should('be.disabled');
      cy.get('[data-cy=transformer-editor-unsaved]').should('not.exist');
      cy.get('@postProfile.all').should('have.length', 0);
    });

    it('Should say "Transformer not found." for an unknown utid and keep Save disabled', function() {
      visit('utid-unknown');
      cy.get('[data-cy=transformer-editor-error]').should('contain', 'Transformer not found.');
      cy.get('[data-cy=transformer-editor-save]').should('be.disabled');
      cy.get('@postProfile.all').should('have.length', 0);
    });

  });

  describe('confirm-on-leave (D-05)', function() {

    it('Should ask first, focus Keep editing and stay on Esc and Cancel when the editor is dirty', function() {
      visit();
      loaded();
      type('x');
      cy.get('[data-cy=transformer-editor-unsaved]').should('be.visible');
      cy.get('[data-cy=transformer-editor-back]').click();
      cy.get('#confirm-dialog .modal-title').should('contain.text', 'Unsaved Changes');
      cy.get('#confirm-dialog .modal-body').should('contain.text', 'You have unsaved changes. Leave anyway?');
      cy.get('#confirm-dialog [data-cy=confirm-ok]').should('contain.text', 'Leave without saving');
      cy.get('#confirm-dialog [data-cy=confirm-cancel]').should('contain.text', 'Keep editing');
      // Enter never discards: the focused button is Keep editing, not the destructive OK.
      cy.focused().should('have.class', 'confirm-cancel-btn');
      cy.focused().type('{esc}');
      cy.get('#confirm-dialog').should('not.exist');
      cy.hash().should('eq', '#/app/transformer/' + UTID);

      cy.get('[data-cy=transformer-editor-back]').click();
      cy.get('#confirm-dialog').should('be.visible');
      cy.confirmCancel();
      cy.get('#confirm-dialog').should('not.exist');
      cy.hash().should('eq', '#/app/transformer/' + UTID);
      // The unsaved text is still there.
      cy.get('[data-cy=transformer-editor-unsaved]').should('be.visible');
      cy.get('@postProfile.all').should('have.length', 0);
      noViolations();
    });

    it('Should leave only after Leave without saving, writing nothing', function() {
      visit();
      loaded();
      type('x');
      cy.get('[data-cy=transformer-editor-back]').click();
      cy.confirmOk();
      cy.hash().should('eq', '#/app/transformers');
      cy.get('@postProfile.all').should('have.length', 0);
    });

    it('Should guard the breadcrumb and refuse a second leave while the dialog is open', function() {
      visit();
      loaded();
      type('x');
      cy.get('[data-cy=transformer-editor-unsaved]').should('be.visible');
      // Two native clicks in the same tick: the second leave is refused, not a second dialog.
      cy.get('.breadcrumb a').contains('Transformers').then(($a) => {
        $a[0].click();
        $a[0].click();
      });
      cy.get('#confirm-dialog').should('have.length', 1);
      cy.get('.modal.show').should('have.length', 1);
      cy.confirmCancel();
      cy.get('#confirm-dialog').should('not.exist');
      cy.hash().should('eq', '#/app/transformer/' + UTID);
    });

    it('Should leave freely, without a dialog, when nothing was edited', function() {
      visit();
      loaded();
      cy.get('[data-cy=transformer-editor-back]').click();
      cy.hash().should('eq', '#/app/transformers');
      cy.get('#confirm-dialog').should('not.exist');
      noViolations();
    });

    it('Should open the editor from the Transformers list Edit button', function() {
      cy.visitAppRoute('/app/transformers', { session: true });
      cy.get('[data-cy=transformer-row]').should('have.length', 2);
      cy.get('[data-cy=transformer-row]').first().find('[data-cy=transformer-edit]').click();
      cy.hash().should('eq', '#/app/transformer/' + UTID);
      loaded();
      cy.get('[data-cy=transformer-editor-unsaved]').should('not.exist');
    });

  });

});
