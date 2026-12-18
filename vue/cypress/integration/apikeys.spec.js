// API Keys (MGMT-01, Phase 5). API Keys had no Vue 2 oracle (05-CONTEXT D-07), so this is an own
// Vue 3 spec run through vue/next/scripts/run-oracle.sh. It uses the frozen support layer only
// (cy.stubThinxApi, cy.visitAppRoute); GET/POST/DELETE /api/v2/apikey are bespoke intercepts
// registered after stubThinxApi so they outrank its catch-all.
// Wire shapes (store/apikeys.js, lib/router.apikey.js): GET answers { success, response: [{ name,
// hash, alias }] } (the key itself is never listed); create is POST { alias } and answers
// { success, response: { api_key, hash } }; delete is DELETE { fingerprints }. Every key, hash and
// alias below is a synthetic fixture, never a real credential.
const APIKEY = '/api/v2/apikey';
const ok = (response) => ({ statusCode: 200, body: { success: true, response } });

const TWO = [
  { name: 'fixture-name-aaaaaaaaaa1', hash: 'fixture-hash-1', alias: 'Build Key' },
  { name: 'fixture-name-bbbbbbbbbb2', hash: 'fixture-hash-2', alias: 'Device Key' },
];

describe('API Keys (Vue 3)', function() {

  beforeEach(function() {
    cy.viewport(1536, 754);
    cy.stubThinxApi();
  });

  describe('once loaded', function() {

    beforeEach(function() {
      cy.intercept({ method: 'GET', pathname: APIKEY }, ok(TWO)).as('getKeys');
      cy.intercept({ method: 'POST', pathname: APIKEY }, ok({ api_key: 'unused', hash: 'unused' })).as('createKey');
      cy.intercept({ method: 'DELETE', pathname: APIKEY }, ok('apikey_revoked')).as('deleteKeys');
      cy.visitAppRoute('/app/apikeys', { session: true });
      cy.wait('@getKeys');
    });

    it('Should render the frame and the List table with the masked keys (MGMT-01)', function() {
      cy.get('.breadcrumb').should('contain', 'Management');
      cy.get('.page-title').should('contain', 'Management - API Keys');
      cy.get('table[data-cy=apikeys-table]').should('have.class', 'table-striped');
      cy.get('[data-cy=apikeys-table] thead th').then(($th) => {
        expect($th.map((i, el) => el.textContent.trim()).get()).to.deep.equal(['', 'Alias', 'Key']);
      });
      cy.get('[data-cy=apikeys-table] tbody tr').should('have.length', 2);
      // Alias plus the last 10 characters of the name; the hash is never rendered.
      cy.get('[data-cy=apikeys-table] tbody tr').first().should('contain', 'Build Key').and('contain', '…aaaaaaaaa1');
      cy.get('[data-cy=apikeys-table]').should('not.contain.text', 'fixture-hash-1');
      cy.get('[data-cy=apikey-delete]').should('be.disabled').and('contain', 'Delete (0)');
    });

    it('Should create a key from the trimmed alias and reload the list (MGMT-01)', function() {
      cy.get('[data-cy=apikey-add]').click();
      cy.get('#create-apikey-modal').should('be.visible');
      cy.get('[data-cy=apikey-create-alias]').type('  Build Key  ');
      cy.contains('#create-apikey-modal button', 'Create').click();

      cy.wait('@createKey').its('request.body').should('deep.equal', { alias: 'Build Key' });
      cy.wait('@getKeys');
      cy.get('#create-apikey-modal').should('not.exist');
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should send nothing for a blank or whitespace-only alias and keep the modal open (MGMT-01)', function() {
      cy.get('[data-cy=apikey-add]').click();
      cy.get('#create-apikey-modal').should('be.visible');
      cy.contains('#create-apikey-modal button', 'Create').click();
      cy.get('[data-cy=apikey-create-alias]').type('   ');
      cy.contains('#create-apikey-modal button', 'Create').click();

      cy.get('#create-apikey-modal').should('be.visible');
      cy.get('@createKey.all').should('have.length', 0);
      cy.get('[data-cy=apikeys-error]').should('not.exist');
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should delete the selected key by its hash and show the refreshed list (MGMT-01)', function() {
      // The store re-reads GET /apikey after the delete; serve the shortened list from then on.
      cy.intercept({ method: 'GET', pathname: APIKEY }, ok([TWO[1]])).as('getKeysAfterDelete');

      cy.get('#checkbox0').check({ force: true });
      cy.get('[data-cy=apikey-delete]').should('be.enabled').and('contain', 'Delete (1)');
      cy.get('[data-cy=apikey-delete]').click();

      cy.wait('@deleteKeys').its('request.body').should('deep.equal', { fingerprints: ['fixture-hash-1'] });
      cy.wait('@getKeysAfterDelete');
      cy.get('[data-cy=apikeys-table] tbody tr').should('have.length', 1);
      cy.get('[data-cy=apikeys-table] tbody tr').should('contain', 'Device Key');
      // The selection resets after the delete attempt.
      cy.get('[data-cy=apikey-delete]').should('be.disabled').and('contain', 'Delete (0)');
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should delete two selected keys by their hashes with select-all (MGMT-01)', function() {
      cy.get('#checkboxX').check({ force: true });
      cy.get('[data-cy=apikey-delete]').should('contain', 'Delete (2)');
      cy.get('[data-cy=apikey-delete]').click();

      cy.wait('@deleteKeys').its('request.body').should('deep.equal', { fingerprints: ['fixture-hash-1', 'fixture-hash-2'] });
      cy.get('[data-cy=apikey-delete]').should('be.disabled').and('contain', 'Delete (0)');
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should show the delete failure and reset the selection (MGMT-01)', function() {
      cy.intercept({ method: 'DELETE', pathname: APIKEY }, { statusCode: 500, body: { success: false, response: 'delete_failed' } }).as('deleteKeysRefused');
      cy.get('#checkbox1').check({ force: true });
      cy.get('[data-cy=apikey-delete]').click();

      cy.wait('@deleteKeysRefused').its('request.body').should('deep.equal', { fingerprints: ['fixture-hash-2'] });
      cy.get('[data-cy=apikeys-error]').should('contain', 'Failed to delete API keys.');
      cy.get('[data-cy=apikey-delete]').should('be.disabled').and('contain', 'Delete (0)');
      cy.get('[data-cy=apikeys-table] tbody tr').should('have.length', 2);
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should render hostile alias strings as inert text (T-05-07)', function() {
      const hostile = '<img src=x onerror="window.__pwned=1">';
      cy.intercept({ method: 'GET', pathname: APIKEY }, ok([{ name: 'fixture-name-cccccccccc3', hash: 'fixture-hash-3', alias: hostile }])).as('getKeysHostile');
      cy.reload();
      cy.wait('@getKeysHostile');
      cy.get('[data-cy=apikeys-table] tbody tr').should('have.length', 1);
      cy.get('[data-cy=apikeys-table] tbody tr').should('contain.text', hostile);
      cy.get('[data-cy=apikeys-table] tbody img').should('not.exist');
      cy.window().its('__pwned').should('be.undefined');
    });

  });

  // D-04: the plaintext key a create returns is shown exactly once, in the result dialog, and never
  // survives it. The keys are synthetic fixtures.
  describe('the one-time key dialog', function() {

    const KEYS = ['fixture-one-time-key-0001', 'fixture-one-time-key-0002'];
    const idCount = () => cy.document().then((doc) => doc.querySelectorAll('#apikey-result-modal').length);

    // The first POST hands out KEYS[0], the second KEYS[1]; every POST is recorded for the body check.
    function stubCreates() {
      let created = 0;
      cy.intercept({ method: 'POST', pathname: APIKEY }, (req) => {
        const api_key = KEYS[created++];
        req.reply({ statusCode: 200, body: { success: true, response: { api_key, hash: `fixture-hash-new-${created}` } } });
      }).as('createKey');
    }

    function createKey(alias) {
      cy.get('[data-cy=apikey-add]').click();
      cy.get('#create-apikey-modal').should('be.visible');
      cy.get('[data-cy=apikey-create-alias]').type(alias);
      cy.contains('#create-apikey-modal button', 'Create').click();
    }

    beforeEach(function() {
      cy.intercept({ method: 'GET', pathname: APIKEY }, ok(TWO)).as('getKeys');
      stubCreates();
      cy.visitAppRoute('/app/apikeys', { session: true });
      cy.wait('@getKeys');
    });

    it('Should show the created key once in a readonly field, swap the dialogs and reload the list (MGMT-01)', function() {
      createKey('Build Key');

      cy.wait('@createKey').its('request.body').should('deep.equal', { alias: 'Build Key' });
      cy.wait('@getKeys');
      cy.get('#create-apikey-modal').should('not.exist');
      cy.get('#apikey-result-modal').should('be.visible').and('contain', 'API Key Created').and('contain', 'it will not be shown again');
      // The value is bound with :model-value; a :value binding would leave this blank.
      cy.get('[data-cy=apikey-created-value]').should('have.value', KEYS[0]).and('have.attr', 'readonly');
      cy.get('[data-cy=apikey-created-value]').should('have.length', 1);
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should leave exactly one result dialog and one key field in the DOM after creating twice (MGMT-01)', function() {
      createKey('First Key');
      cy.get('[data-cy=apikey-created-value]').should('have.value', KEYS[0]);
      idCount().should('equal', 1);
      cy.contains('#apikey-result-modal button', 'Close').click();
      cy.get('#apikey-result-modal').should('not.exist');

      // The alias input is reset, not carried into the next dialog.
      cy.get('[data-cy=apikey-add]').click();
      cy.get('[data-cy=apikey-create-alias]').should('have.value', '');
      cy.get('[data-cy=apikey-create-alias]').type('Second Key');
      cy.contains('#create-apikey-modal button', 'Create').click();

      cy.wait('@createKey');
      cy.get('[data-cy=apikey-created-value]').should('have.value', KEYS[1]);
      cy.get('[data-cy=apikey-created-value]').should('have.length', 1);
      idCount().should('equal', 1);
      cy.document().then((doc) => {
        // Only the second key is in the page: the first one did not outlive its dialog.
        expect(doc.body.innerHTML).to.contain(KEYS[1]).and.not.contain(KEYS[0]);
      });
      cy.get('@createKey.all').should('have.length', 2);
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should copy the key with the 2 second toast (MGMT-01)', function() {
      cy.window().then((win) => {
        cy.stub(win.navigator.clipboard, 'writeText').as('writeText').resolves();
      });
      createKey('Build Key');
      cy.get('[data-cy=apikey-created-value]').should('have.value', KEYS[0]);

      cy.get('[data-cy=apikey-copy]').click();
      cy.get('@writeText').should('have.been.calledOnceWithExactly', KEYS[0]);
      cy.get('.toast.show').should('have.length', 1).and('contain.text', 'Copied to clipboard');
      // The key is never put in the toast.
      cy.get('.toast').should('not.contain.text', KEYS[0]);
      // copied() lasts 2000 ms, not the 10 s default.
      cy.get('.toast', { timeout: 6000 }).should('not.exist');
    });

    it('Should drop the key from the DOM and from storage when the dialog closes (T-05-06)', function() {
      createKey('Build Key');
      cy.get('[data-cy=apikey-created-value]').should('have.value', KEYS[0]);
      cy.contains('#apikey-result-modal button', 'Close').click();

      cy.get('#apikey-result-modal').should('not.exist');
      cy.get('[data-cy=apikey-created-value]').should('not.exist');
      cy.document().then((doc) => {
        expect(doc.body.innerHTML).not.to.contain(KEYS[0]);
      });
      cy.window().then((win) => {
        expect(JSON.stringify(win.localStorage)).not.to.contain(KEYS[0]);
        expect(JSON.stringify(win.sessionStorage)).not.to.contain(KEYS[0]);
      });
      // The list shows only the stubbed rows; the new key was never listed.
      cy.get('[data-cy=apikeys-table]').should('not.contain.text', KEYS[0]);
    });

    it('Should drop the key when the dialog is dismissed from its header control (T-05-06)', function() {
      createKey('Build Key');
      cy.get('[data-cy=apikey-created-value]').should('have.value', KEYS[0]);
      cy.get('#apikey-result-modal .btn-close').click();

      cy.get('#apikey-result-modal').should('not.exist');
      cy.document().then((doc) => {
        expect(doc.body.innerHTML).not.to.contain(KEYS[0]);
      });
    });

    it('Should keep the create dialog open and show the failure when the create is refused (MGMT-01)', function() {
      cy.intercept({ method: 'POST', pathname: APIKEY }, { statusCode: 400, body: { success: false, response: 'set_api_key_failed' } }).as('createKeyRefused');
      createKey('Build Key');

      cy.wait('@createKeyRefused').its('request.body').should('deep.equal', { alias: 'Build Key' });
      cy.get('[data-cy=apikeys-error]').should('contain', 'Failed to create API key.');
      cy.get('#create-apikey-modal').should('be.visible');
      cy.get('#apikey-result-modal').should('not.exist');
      cy.get('[data-cy=apikey-created-value]').should('not.exist');
      // The alias stays for a retry.
      cy.get('[data-cy=apikey-create-alias]').should('have.value', 'Build Key');
      // The alert sits behind the open modal's backdrop; dispatch the click straight to the close control.
      cy.get('[data-cy=apikeys-error] .btn-close').click({ force: true });
      cy.get('[data-cy=apikeys-error]').should('not.exist');
      cy.get('@unstubbed.all').should('have.length', 0);
    });

  });

  describe('when the list cannot be loaded', function() {

    it('Should show the load error and render no table (MGMT-01)', function() {
      cy.intercept({ method: 'GET', pathname: APIKEY }, { forceNetworkError: true }).as('getKeysDown');
      cy.visitAppRoute('/app/apikeys', { session: true });
      cy.wait('@getKeysDown');

      cy.get('[data-cy=apikeys-load-error]').should('contain', 'Could not load API keys. Refresh to retry.');
      cy.get('[data-cy=apikeys-table]').should('not.exist');
      cy.get('[data-cy=apikey-delete]').should('be.disabled').and('contain', 'Delete (0)');
      // The header reads the profile once; the failed key read is the only other page request.
      cy.get('@getProfile.all').should('have.length', 1);
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should show an empty table, not the load error, when the server refuses the read (MGMT-01)', function() {
      cy.intercept({ method: 'GET', pathname: APIKEY }, { statusCode: 500, body: { success: false, response: 'apikey_failed' } }).as('getKeysRefused');
      cy.visitAppRoute('/app/apikeys', { session: true });
      cy.wait('@getKeysRefused');

      cy.get('[data-cy=apikeys-table] tbody tr').should('have.length', 0);
      cy.get('[data-cy=apikeys-load-error]').should('not.exist');
    });

  });

});
