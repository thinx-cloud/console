// Deploy Keys (MGMT-03, Phase 5): the own Vue 3 spec for the flows the shared rsakeys.spec.js does
// not cover (D-07): the plain-table list, generate, the one-time public-key dialog, the rename
// dialog's focus/cancel contract and the delete confirms. It uses the frozen support layer only
// (cy.stubThinxApi, cy.visitAppRoute, cy.confirmOk/confirmCancel) and runs through
// vue/next/scripts/run-oracle.sh. Wire shapes (store/rsakeys.js, lib/router.rsakey.js): GET answers
// { success, response: [{ name, fingerprint, date, pubkey, filename }] }; generate is PUT { name }
// and answers { success, response: { pubkey, name, ... } }; rename is PATCH { filename, name};
// delete is DELETE { filenames }. Every key below is a synthetic fixture, never a real credential.
const RSAKEY = '/api/v2/rsakey';
const ok = (response) => ({ statusCode: 200, body: { success: true, response } });

describe('Deploy Keys (Vue 3)', function() {

  beforeEach(function() {
    cy.viewport(1536, 754);
    cy.stubThinxApi();
  });

  describe('the list and the generate form', function() {

    beforeEach(function() {
      // The base stub serves rsakeys.json (two keys, newest first); every write is bespoke.
      cy.intercept({ method: 'PUT', pathname: RSAKEY }, ok({ name: 'unused', filename: 'fixture-key-new' })).as('createKey');
      cy.visitAppRoute('/app/rsakeys', { session: true });
      cy.wait('@getRsakeys');
      cy.get('[data-cy=deploy-key-row]').should('have.length', 2);
    });

    it('Should render the frame and a plain table with one key group per key (MGMT-03)', function() {
      cy.get('.breadcrumb').should('contain', 'Settings');
      cy.get('.page-title').should('contain', 'Settings - Deploy Keys');
      cy.contains('p', 'Deploy keys grant access to private Git repositories').should('exist');
      cy.get('table.deploy-keys-table caption.visually-hidden').should('have.text', 'Deploy keys');
      // A plain table: one tbody per key, no BTable.
      cy.get('table.deploy-keys-table').should('not.have.class', 'b-table');
      cy.get('table.deploy-keys-table tbody.key-group[data-cy=deploy-key-group]').should('have.length', 2);
      cy.get('[data-cy=deploy-key-row]').first().should('contain', 'Firmware repo key');
      cy.get('[data-cy=key-fingerprint]').first().should('have.text', '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef');
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should show and hide the public key inline, never in a dialog (MGMT-03)', function() {
      cy.get('[data-cy=key-show]').first().should('have.attr', 'aria-expanded', 'false').click();
      cy.get('[data-cy=key-show]').first().should('have.attr', 'aria-expanded', 'true');
      cy.get('[data-cy=key-text]').should('have.length', 1).and('contain.text', 'ssh-rsa FIXTURE-PUBKEY-ONE');
      cy.get('#rsakey-result-modal').should('not.exist');
      cy.get('[data-cy=key-show]').first().click();
      cy.get('[data-cy=key-text]').should('not.exist');
    });

    it('Should send exactly one generate request with the trimmed name and reload the list (MGMT-03)', function() {
      cy.get('#deploy-key-name').type('  Build Key  ');
      cy.contains('button', 'Generate Deploy Key').should('be.enabled').click();

      cy.wait('@createKey').its('request.body').should('deep.equal', { name: 'Build Key' });
      cy.wait('@getRsakeys');
      cy.get('#deploy-key-name').should('have.value', '');
      cy.get('@createKey.all').should('have.length', 1);
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should keep Generate disabled for an empty name and name a refused one under the form (MGMT-03)', function() {
      cy.contains('button', 'Generate Deploy Key').should('be.disabled');
      cy.get('#deploy-key-name').type('bad​name');
      cy.get('[data-cy=create-key-feedback]').should('contain', 'invisible character');
      cy.get('#deploy-key-name').should('have.attr', 'aria-invalid', 'true');
      cy.contains('button', 'Generate Deploy Key').should('be.disabled');
      cy.get('@createKey.all').should('have.length', 0);
    });

    it('Should render hostile key names as inert text (T-05-07)', function() {
      const hostile = '<img src=x onerror="window.__pwned=1">';
      cy.intercept({ method: 'GET', pathname: RSAKEY }, ok([{ name: hostile, fingerprint: 'fp', date: '2026-09-18T10:15:00.000Z', pubkey: 'ssh-rsa FIXTURE-HOSTILE', filename: 'fixture-key-hostile' }])).as('getRsakeysHostile');
      cy.reload();
      cy.wait('@getRsakeysHostile');
      cy.get('[data-cy=deploy-key-row]').should('have.length', 1);
      cy.get('[data-cy=key-name]').should('have.text', hostile);
      cy.get('[data-cy=deploy-key-row] img').should('not.exist');
      cy.window().its('__pwned').should('be.undefined');
    });

  });

  // D-04: the public key a generate returns is shown exactly once, in the result dialog, and never
  // survives it. The keys are synthetic fixtures.
  describe('the one-time public-key dialog', function() {

    const PUBKEYS = ['ssh-rsa FIXTURE-GENERATED-0001 cypress@example.test', 'ssh-rsa FIXTURE-GENERATED-0002 cypress@example.test'];
    const modalCount = () => cy.document().then((doc) => doc.querySelectorAll('#rsakey-result-modal').length);

    // The first PUT hands out PUBKEYS[0], the second PUBKEYS[1]; every PUT is recorded for the body check.
    function stubCreates() {
      let created = 0;
      cy.intercept({ method: 'PUT', pathname: RSAKEY }, (req) => {
        const pubkey = PUBKEYS[created++];
        req.reply({ statusCode: 200, body: { success: true, response: { name: (typeof req.body === 'string' ? JSON.parse(req.body) : req.body).name, pubkey, filename: `fixture-key-new-${created}` } } });
      }).as('createKey');
    }

    function generate(name) {
      cy.get('#deploy-key-name').type(name);
      cy.contains('button', 'Generate Deploy Key').click();
    }

    beforeEach(function() {
      stubCreates();
      cy.visitAppRoute('/app/rsakeys', { session: true });
      cy.wait('@getRsakeys');
      cy.get('[data-cy=deploy-key-row]').should('have.length', 2);
    });

    it('Should show the generated public key once in a readonly textarea and reload the list (MGMT-03)', function() {
      generate('Build Key');

      cy.wait('@createKey').its('request.body').should('deep.equal', { name: 'Build Key' });
      cy.wait('@getRsakeys');
      cy.get('#rsakey-result-modal').should('be.visible').and('contain', 'Deploy key — Build Key').and('contain', "Add this public key to your Git repository's deploy keys.");
      // The value is bound with :model-value; a :value binding would leave this blank.
      cy.get('#shown-deploy-key').should('have.value', PUBKEYS[0]).and('have.attr', 'readonly');
      cy.get('#shown-deploy-key').should('have.length', 1);
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should open no dialog when the generate response carries no public key (MGMT-03)', function() {
      cy.intercept({ method: 'PUT', pathname: RSAKEY }, ok({ name: 'No Key', filename: 'fixture-key-nopub' })).as('createKeyNoPub');
      generate('No Key');
      cy.wait('@createKeyNoPub');
      cy.wait('@getRsakeys');
      cy.get('#deploy-key-name').should('have.value', '');
      cy.get('#rsakey-result-modal').should('not.exist');
    });

    it('Should leave exactly one result dialog and one textarea in the DOM after generating twice (MGMT-03)', function() {
      generate('First Key');
      cy.get('#shown-deploy-key').should('have.value', PUBKEYS[0]);
      modalCount().should('equal', 1);
      cy.contains('#rsakey-result-modal button', 'Close').click();
      cy.get('#rsakey-result-modal').should('not.exist');

      cy.get('#deploy-key-name').should('have.value', '');
      generate('Second Key');
      cy.wait('@createKey');
      cy.get('#shown-deploy-key').should('have.value', PUBKEYS[1]);
      cy.get('#shown-deploy-key').should('have.length', 1);
      modalCount().should('equal', 1);
      cy.document().then((doc) => {
        // Only the second key is in the page: the first one did not outlive its dialog.
        expect(doc.body.innerHTML).to.contain('FIXTURE-GENERATED-0002').and.not.contain('FIXTURE-GENERATED-0001');
      });
      cy.get('@createKey.all').should('have.length', 2);
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should copy the key with the 2 second toast and never put it in the toast (MGMT-03)', function() {
      cy.window().then((win) => {
        cy.stub(win.navigator.clipboard, 'writeText').as('writeText').resolves();
      });
      generate('Build Key');
      cy.get('#shown-deploy-key').should('have.value', PUBKEYS[0]);

      cy.get('[data-cy=result-copy]').click();
      cy.get('@writeText').should('have.been.calledOnceWithExactly', PUBKEYS[0]);
      cy.get('.toast.show').should('have.length', 1).and('contain.text', 'Copied to clipboard');
      cy.get('.toast').should('not.contain.text', 'FIXTURE-GENERATED');
      cy.get('.toast', { timeout: 6000 }).should('not.exist');
    });

    it('Should drop the generated key from the DOM and from storage when the dialog closes (T-05-09)', function() {
      generate('Build Key');
      cy.get('#shown-deploy-key').should('have.value', PUBKEYS[0]);
      cy.get('#rsakey-result-modal .btn-close').click();

      cy.get('#rsakey-result-modal').should('not.exist');
      cy.get('#shown-deploy-key').should('not.exist');
      cy.document().then((doc) => {
        expect(doc.body.innerHTML).not.to.contain('FIXTURE-GENERATED');
      });
      cy.window().then((win) => {
        expect(JSON.stringify(win.localStorage)).not.to.contain('FIXTURE-GENERATED');
        expect(JSON.stringify(win.sessionStorage)).not.to.contain('FIXTURE-GENERATED');
      });
    });

    it('Should keep the typed name and name the reason when the server refuses it (MGMT-03)', function() {
      cy.intercept({ method: 'PUT', pathname: RSAKEY }, { statusCode: 400, body: { success: false, response: 'invalid_key_name', reason: 'bidi' } }).as('createKeyRefused');
      generate('Build Key');
      cy.wait('@createKeyRefused');
      cy.get('[data-cy=create-key-feedback]').should('contain', 'hidden direction-override character');
      cy.get('#deploy-key-name').should('have.value', 'Build Key');
      cy.contains('button', 'Generate Deploy Key').should('be.disabled');
      cy.get('#rsakey-result-modal').should('not.exist');
      // Editing the name clears the server reason.
      cy.get('#deploy-key-name').type('2');
      cy.contains('button', 'Generate Deploy Key').should('be.enabled');
    });

    it('Should show the fixed unavailable sentence and no dialog when key generation is off (MGMT-03)', function() {
      cy.intercept({ method: 'PUT', pathname: RSAKEY }, { statusCode: 503, body: { success: false, response: 'key_service_unavailable' } }).as('createKeyOff');
      generate('Build Key');
      cy.wait('@createKeyOff');
      cy.get('[data-cy=keys-error]').should('contain', "Deploy keys can't be created right now, try again later.");
      cy.get('#rsakey-result-modal').should('not.exist');
    });

  });

  describe('the rename dialog', function() {

    const rowRename = (name) => cy.contains('[data-cy=deploy-key-row]', name).find('[data-cy=key-rename]');

    beforeEach(function() {
      cy.visitAppRoute('/app/rsakeys', { session: true });
      cy.wait('@getRsakeys');
      cy.get('[data-cy=deploy-key-row]').should('have.length', 2);
    });

    it('Should focus and select the prefilled name when the dialog is shown (MGMT-03)', function() {
      rowRename('Firmware repo key').click();
      cy.get('#rsakey-rename-modal').should('be.visible');
      cy.get('[data-cy=rename-key-input]').should('have.value', 'Firmware repo key').and('be.focused');
      cy.get('[data-cy=rename-key-input]').then(($input) => {
        expect($input[0].selectionStart).to.equal(0);
        expect($input[0].selectionEnd).to.equal('Firmware repo key'.length);
      });
    });

    it('Should rename, toast, reload and return focus to the row Rename button (MGMT-03)', function() {
      cy.intercept({ method: 'GET', pathname: RSAKEY }, { fixture: 'api/rsakeys-after-rename.json' }).as('getRsakeysAfterRename');
      rowRename('Firmware repo key').click();
      cy.get('[data-cy=rename-key-input]').should('be.focused').clear();
      cy.get('[data-cy=rename-key-input]').type('Renamed key');
      cy.get('[data-cy=rename-key-save]').click();

      cy.wait('@renameRsakey').its('request.body').should('deep.equal', { filename: 'fixture-key-one', name: 'Renamed key' });
      cy.wait('@getRsakeysAfterRename');
      cy.get('#rsakey-rename-modal').should('not.exist');
      cy.get('.toast.show').should('contain.text', 'Deploy key renamed');
      cy.contains('[data-cy=deploy-key-row]', 'Renamed key').find('[data-cy=key-rename] button, button[data-cy=key-rename]').first().should('be.focused');
      cy.get('@renameRsakey.all').should('have.length', 1);
    });

    it('Should close without a request when the name is unchanged (MGMT-03)', function() {
      rowRename('Firmware repo key').click();
      cy.get('[data-cy=rename-key-input]').should('be.focused');
      cy.get('[data-cy=rename-key-save]').click();
      cy.get('#rsakey-rename-modal').should('not.exist');
      cy.get('@renameRsakey.all').should('have.length', 0);
    });

    it('Should keep the dialog open and refocus the input on an invalid_key_name answer (MGMT-03)', function() {
      cy.intercept({ method: 'PATCH', pathname: RSAKEY }, { statusCode: 400, body: { success: false, response: 'invalid_key_name', reason: 'control_chars' } }).as('renameRefused');
      rowRename('Firmware repo key').click();
      cy.get('[data-cy=rename-key-input]').should('be.focused').clear();
      cy.get('[data-cy=rename-key-input]').type('Other name');
      cy.get('[data-cy=rename-key-save]').click();

      cy.wait('@renameRefused');
      cy.get('#rsakey-rename-modal').should('be.visible');
      cy.get('[data-cy=rename-key-feedback]').should('contain', 'control character');
      cy.get('[data-cy=rename-key-input]').should('be.focused').and('have.value', 'Other name');
      cy.get('[data-cy=rename-key-save]').should('be.disabled');
    });

    it('Should close, reload and say the key is gone on key_not_found (MGMT-03)', function() {
      cy.intercept({ method: 'PATCH', pathname: RSAKEY }, { statusCode: 404, body: { success: false, response: 'key_not_found' } }).as('renameGone');
      rowRename('Firmware repo key').click();
      cy.get('[data-cy=rename-key-input]').should('be.focused').clear();
      cy.get('[data-cy=rename-key-input]').type('Other name');
      cy.get('[data-cy=rename-key-save]').click();

      cy.wait('@renameGone');
      cy.get('#rsakey-rename-modal').should('not.exist');
      cy.get('[data-cy=keys-error]').should('contain', 'This deploy key no longer exists. The list has been refreshed.');
    });

    it('Should show the final rename_failed copy and keep the dialog open (MGMT-03)', function() {
      cy.intercept({ method: 'PATCH', pathname: RSAKEY }, { statusCode: 500, body: { success: false, response: 'rename_failed' } }).as('renameBroken');
      rowRename('Firmware repo key').click();
      cy.get('[data-cy=rename-key-input]').should('be.focused').clear();
      cy.get('[data-cy=rename-key-input]').type('Other name');
      cy.get('[data-cy=rename-key-save]').click();

      cy.wait('@renameBroken');
      cy.get('#rsakey-rename-modal').should('be.visible');
      cy.get('[data-cy=rename-key-feedback]').should('contain', 'This deploy key cannot be renamed.');
    });

    it('Should ignore Esc and the header close while the request runs (MGMT-03)', function() {
      cy.intercept({ method: 'PATCH', pathname: RSAKEY }, (req) => {
        req.reply({ delay: 1500, statusCode: 200, body: { success: true, response: 'key_renamed' } });
      }).as('renameSlow');
      rowRename('Firmware repo key').click();
      cy.get('[data-cy=rename-key-input]').should('be.focused').clear();
      cy.get('[data-cy=rename-key-input]').type('Slow name');
      cy.get('[data-cy=rename-key-save]').click();

      cy.get('[data-cy=rename-key-save]').should('contain', 'Saving…');
      cy.get('[data-cy=rename-key-input]').should('be.disabled');
      cy.get('body').type('{esc}', { force: true });
      cy.get('#rsakey-rename-modal .btn-close').click();
      cy.get('#rsakey-rename-modal').should('be.visible');
      cy.wait('@renameSlow');
      cy.get('#rsakey-rename-modal').should('not.exist');
      cy.get('@renameSlow.all').should('have.length', 1);
    });

    it('Should leave the list alone when the rename is cancelled with Keep current name (MGMT-03)', function() {
      rowRename('Firmware repo key').click();
      cy.get('[data-cy=rename-key-input]').should('be.focused').clear();
      cy.get('[data-cy=rename-key-input]').type('Unsaved name');
      cy.get('[data-cy=rename-key-cancel]').click();
      cy.get('#rsakey-rename-modal').should('not.exist');
      cy.get('@renameRsakey.all').should('have.length', 0);
      cy.get('[data-cy=deploy-key-row]').first().should('contain', 'Firmware repo key');
    });

  });

  describe('row and bulk delete', function() {

    const rowDelete = (name) => cy.contains('[data-cy=deploy-key-row]', name).find('[data-cy=key-delete]');
    const select = (name) => cy.contains('[data-cy=deploy-key-row]', name).find('[data-cy=key-select]').check({ force: true });

    beforeEach(function() {
      cy.visitAppRoute('/app/rsakeys', { session: true });
      cy.wait('@getRsakeys');
      cy.get('[data-cy=deploy-key-row]').should('have.length', 2);
    });

    it('Should confirm a row delete with Keep key focused and send the filename once on OK (MGMT-03)', function() {
      cy.intercept({ method: 'GET', pathname: RSAKEY }, { fixture: 'api/rsakeys-after-delete.json' }).as('getRsakeysAfterDelete');
      rowDelete('Firmware repo key').click();

      cy.get('#confirm-dialog').should('be.visible').and('contain', 'Confirm Delete').and('contain', 'Delete the deploy key "Firmware repo key"? This cannot be undone.');
      cy.get('#confirm-dialog [data-cy=confirm-cancel]').should('have.text', 'Keep key');
      cy.get('#confirm-dialog [data-cy=confirm-ok]').should('have.text', 'Delete');
      cy.get('#confirm-dialog .confirm-cancel-btn').should('be.focused');
      cy.get('#confirm-dialog .confirm-ok-btn').should('have.class', 'btn-danger');
      cy.confirmOk();

      cy.wait('@deleteRsakeys').its('request.body').should('deep.equal', { filenames: ['fixture-key-one'] });
      cy.wait('@getRsakeysAfterDelete');
      cy.get('[data-cy=deploy-key-row]').should('have.length', 1);
      cy.get('@deleteRsakeys.all').should('have.length', 1);
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should send nothing when the row delete is cancelled, dismissed with Esc or closed from the header (MGMT-03)', function() {
      rowDelete('Firmware repo key').click();
      cy.confirmCancel();
      cy.get('#confirm-dialog').should('not.exist');

      rowDelete('Firmware repo key').click();
      cy.get('#confirm-dialog').should('be.visible');
      cy.get('#confirm-dialog').type('{esc}');
      cy.get('#confirm-dialog').should('not.exist');

      rowDelete('Firmware repo key').click();
      cy.get('#confirm-dialog .btn-close').click();
      cy.get('#confirm-dialog').should('not.exist');

      cy.get('@deleteRsakeys.all').should('have.length', 0);
      cy.get('[data-cy=deploy-key-row]').should('have.length', 2);
    });

    it('Should open one confirm for a double click and send one delete (MGMT-03)', function() {
      rowDelete('Staging key').dblclick();
      cy.get('#confirm-dialog').should('have.length', 1);
      cy.confirmOk();
      cy.wait('@deleteRsakeys').its('request.body').should('deep.equal', { filenames: ['fixture-key-two'] });
      cy.get('@deleteRsakeys.all').should('have.length', 1);
    });

    it('Should show a hostile key name as inert text in the confirm body (T-05-07)', function() {
      const hostile = '<img src=x onerror="window.__pwned=1">';
      cy.intercept({ method: 'GET', pathname: RSAKEY }, ok([{ name: hostile, fingerprint: 'fp', date: '2026-09-18T10:15:00.000Z', pubkey: 'ssh-rsa FIXTURE-HOSTILE', filename: 'fixture-key-hostile' }])).as('getRsakeysHostile');
      cy.reload();
      cy.wait('@getRsakeysHostile');
      cy.get('[data-cy=key-delete]').click();
      cy.get('#confirm-dialog').should('contain.text', hostile);
      cy.get('#confirm-dialog img').should('not.exist');
      cy.window().its('__pwned').should('be.undefined');
      cy.confirmCancel();
    });

    it('Should show the failure and keep the row when the delete is refused (MGMT-03)', function() {
      cy.intercept({ method: 'DELETE', pathname: RSAKEY }, { statusCode: 500, body: { success: false, response: 'delete_failed' } }).as('deleteRefused');
      rowDelete('Firmware repo key').click();
      cy.confirmOk();
      cy.wait('@deleteRefused');
      cy.get('[data-cy=keys-error]').should('contain', 'Could not delete the deploy key. Try again.');
      cy.get('[data-cy=deploy-key-row]').should('have.length', 2);
      cy.get('[data-cy=key-delete]').first().should('be.enabled');
    });

    it('Should reload and say the key is gone when the server reports it missing (MGMT-03)', function() {
      cy.intercept({ method: 'DELETE', pathname: RSAKEY }, { statusCode: 404, body: { success: false, response: [] } }).as('deleteGone');
      rowDelete('Firmware repo key').click();
      cy.confirmOk();
      cy.wait('@deleteGone');
      cy.get('[data-cy=keys-error]').should('contain', 'This deploy key no longer exists. The list has been refreshed.');
    });

    it('Should enable bulk delete from the selection and confirm once with Keep keys focused (MGMT-03)', function() {
      cy.intercept({ method: 'GET', pathname: RSAKEY }, ok([])).as('getRsakeysEmptied');
      cy.get('[data-cy=key-bulk-delete]').should('be.disabled').and('contain', 'Delete selected');
      cy.get('[data-cy=key-select]').first().should('have.attr', 'aria-label', 'Select Firmware repo key');
      select('Firmware repo key');
      select('Staging key');
      cy.get('[data-cy=key-bulk-delete]').should('be.enabled').and('contain', 'Delete selected (2)');
      cy.get('[data-cy=key-bulk-delete]').dblclick();

      cy.get('#confirm-dialog').should('have.length', 1).and('contain', 'Delete 2 deploy keys? This cannot be undone. Repositories that use them stop building');
      cy.get('#confirm-dialog [data-cy=confirm-cancel]').should('have.text', 'Keep keys');
      cy.get('#confirm-dialog .confirm-cancel-btn').should('be.focused');
      cy.confirmOk();

      cy.wait('@deleteRsakeys').its('request.body').should('deep.equal', { filenames: ['fixture-key-one', 'fixture-key-two'] });
      cy.wait('@getRsakeysEmptied');
      cy.get('@deleteRsakeys.all').should('have.length', 1);
      cy.get('table.deploy-keys-table').should('contain', 'No deploy keys yet.');
      // The toolbar goes with the last row.
      cy.get('[data-cy=key-bulk-delete]').should('not.exist');
    });

    it('Should use the singular Keep key for a one-key bulk delete and send nothing on cancel (MGMT-03)', function() {
      select('Staging key');
      cy.get('[data-cy=key-bulk-delete]').click();
      cy.get('#confirm-dialog').should('contain', 'Delete this deploy key? This cannot be undone.');
      cy.get('#confirm-dialog [data-cy=confirm-cancel]').should('have.text', 'Keep key');
      cy.get('#confirm-dialog').type('{esc}');
      cy.get('#confirm-dialog').should('not.exist');
      cy.get('@deleteRsakeys.all').should('have.length', 0);
      // The selection stays after a cancel.
      cy.get('[data-cy=key-bulk-delete]').should('contain', 'Delete selected (1)');
    });

    it('Should prune the selection to the listed ids after the reload (MGMT-03)', function() {
      cy.intercept({ method: 'GET', pathname: RSAKEY }, { fixture: 'api/rsakeys-after-delete.json' }).as('getRsakeysAfterDelete');
      select('Firmware repo key');
      select('Staging key');
      cy.get('[data-cy=key-bulk-delete]').should('contain', 'Delete selected (2)');
      // Deleting one row reloads the list; the deleted key leaves the selection, the other stays.
      rowDelete('Firmware repo key').click();
      cy.confirmOk();
      cy.wait('@deleteRsakeys');
      cy.wait('@getRsakeysAfterDelete');
      cy.get('[data-cy=deploy-key-row]').should('have.length', 1);
      cy.get('[data-cy=key-bulk-delete]').should('contain', 'Delete selected (1)');
      cy.get('[data-cy=key-select]').should('be.checked');
    });

    it('Should show the bulk failure and keep the selection when the delete is refused (MGMT-03)', function() {
      cy.intercept({ method: 'DELETE', pathname: RSAKEY }, { statusCode: 500, body: { success: false, response: 'delete_failed' } }).as('deleteRefused');
      select('Staging key');
      cy.get('[data-cy=key-bulk-delete]').click();
      cy.confirmOk();
      cy.wait('@deleteRefused');
      cy.get('[data-cy=keys-error]').should('contain', 'Could not delete the deploy keys. Try again.');
      cy.get('[data-cy=key-bulk-delete]').should('contain', 'Delete selected (1)');
    });

  });

  describe('the empty and failed states', function() {

    it('Should show the empty state when no key exists (MGMT-03)', function() {
      cy.intercept({ method: 'GET', pathname: RSAKEY }, ok([])).as('getRsakeysEmpty');
      cy.visitAppRoute('/app/rsakeys', { session: true });
      cy.wait('@getRsakeysEmpty');
      cy.get('table.deploy-keys-table').should('contain', 'No deploy keys yet. Generate one with the form above.');
      cy.get('[data-cy=deploy-key-row]').should('not.exist');
      cy.get('[data-cy=keys-load-error]').should('not.exist');
    });

    it('Should show the load error and hide the table when the list cannot be loaded (MGMT-03)', function() {
      cy.intercept({ method: 'GET', pathname: RSAKEY }, { forceNetworkError: true }).as('getRsakeysDown');
      cy.visitAppRoute('/app/rsakeys', { session: true });
      cy.wait('@getRsakeysDown');

      cy.get('[data-cy=keys-load-error]').should('contain', 'Could not load deploy keys. Refresh to retry.');
      cy.get('table.deploy-keys-table').should('not.exist');
      cy.get('[data-cy=key-bulk-delete]').should('not.exist');
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should show the load error, not the empty state, when the server refuses the read (MGMT-03)', function() {
      cy.intercept({ method: 'GET', pathname: RSAKEY }, { statusCode: 500, body: { success: false, response: 'rsakey_failed' } }).as('getRsakeysRefused');
      cy.visitAppRoute('/app/rsakeys', { session: true });
      cy.wait('@getRsakeysRefused');
      cy.get('[data-cy=keys-load-error]').should('exist');
      cy.get('table.deploy-keys-table').should('not.exist');
    });

  });

});
