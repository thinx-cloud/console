// Devices list (DEV-01, DEV-03, Phase 5): the own Vue 3 spec for what the shared devices.spec.js does
// not pin (D-07): the D-05 action contract (row order Build, Log, View, Revoke; the card has no
// Revoke; bulk Revoke, Transfer and Push Config and no bulk Build; no device-count column), the
// destructive confirms (Esc, the backdrop's X and Cancel send nothing), the selection prune, one
// Build POST for a double click, the failure copy, device-sent strings rendered as inert text and
// the Log action reaching the one shared build-log dialog. It uses the frozen support layer only
// (cy.stubThinxApi, cy.visitApp, cy.confirmOk/confirmCancel) and runs through
// vue/next/scripts/run-oracle.sh. Fixture devices (api/devices.json, newest first): zephyr-01
// (udid-z, esp32, source src-1, last_build_id build-1), alpha-node (udid-a, esp8266, build-2 in the
// build list), beta-node (udid-b, esp32, no build), gamma-probe (udid-g, mongoose, no source,
// build-3 in the build list). Every value is a synthetic fixture.
const API = '/api/v2';
const DEVICE = { method: 'GET', pathname: API + '/device' };

describe('Devices list (Vue 3)', function() {

  beforeEach(function() {
    cy.viewport(1536, 754);
    cy.stubThinxApi();
  });

  const visit = () => {
    cy.visitApp('/#/app/devices', { session: true });
    cy.wait('@getDevices');
    cy.get('[data-cy=device-row]').should('have.length', 4);
  };
  const row = (alias) => cy.contains('[data-cy=device-row]', alias);
  const pick = (alias) => row(alias).find('input[type=checkbox]').check({ force: true });

  describe('the D-05 action contract', function() {

    beforeEach(visit);

    it('Should order the row actions Build, Log, View, Revoke with the oracle glyphs (D-05)', function() {
      row('zephyr-01').find('td.actions-cell [data-cy]').should(($buttons) => {
        expect($buttons.toArray().map((el) => el.getAttribute('data-cy'))).to.deep.equal(['row-build', 'row-log', 'row-detail', 'row-revoke']);
        expect($buttons.toArray().map((el) => el.getAttribute('aria-label'))).to.deep.equal(['Build', 'Log', 'View', 'Revoke']);
      });
      row('zephyr-01').find('[data-cy=row-build] i').should('have.class', 'icomoon-hammer_icon');
      row('zephyr-01').find('[data-cy=row-log] i').should('have.class', 'fa-file-text-o');
      row('zephyr-01').find('[data-cy=row-detail] i').should('have.class', 'fa-eye');
      row('zephyr-01').find('[data-cy=row-revoke] i').should('have.class', 'fa-trash');
      row('zephyr-01').find('[data-cy=row-revoke]').should('have.class', 'btn-danger');
      // The former wording and an Edit pencil are not allowed anywhere on the list.
      cy.get('[data-cy=devices-table]').should('not.contain', 'View log');
      cy.get('[data-cy=devices-table] i.fa-pencil').should('not.exist');
    });

    it('Should give the grid card Build, Log and View and no Revoke (D-05)', function() {
      cy.get('[data-cy=view-grid]').click();
      cy.get('[data-cy=device-card]').should('have.length', 4);
      cy.contains('[data-cy=device-card]', 'zephyr-01').find('[data-cy^=card-]').should(($buttons) => {
        expect($buttons.toArray().map((el) => el.getAttribute('data-cy'))).to.deep.equal(['card-build', 'card-log', 'card-detail']);
        expect($buttons.toArray().map((el) => el.getAttribute('aria-label'))).to.deep.equal(['Build', 'Log', 'View']);
      });
      cy.contains('[data-cy=device-card]', 'zephyr-01').find('[data-cy=card-detail] i').should('have.class', 'fa-eye');
      cy.contains('[data-cy=device-card]', 'zephyr-01').find('[data-cy=card-log] i').should('have.class', 'fa-file-text-o');
      cy.get('[data-cy=device-card] [data-cy*=revoke]').should('not.exist');
      cy.get('[data-cy=device-card]').should('not.contain', 'Revoke');
    });

    it('Should offer bulk Revoke, Transfer and Push Config and no bulk Build (D-05)', function() {
      cy.get('[data-cy^=bulk-]').should(($buttons) => {
        expect($buttons.toArray().map((el) => el.getAttribute('data-cy'))).to.deep.equal(['bulk-revoke', 'bulk-transfer', 'bulk-push']);
      });
      cy.get('[data-cy=bulk-revoke]').should('be.disabled').and('contain', 'Revoke (0)').and('have.class', 'btn-danger');
      cy.get('[data-cy=bulk-transfer]').should('be.disabled').and('contain', 'Transfer (0)').and('have.class', 'btn-warning');
      cy.get('[data-cy=bulk-push]').should('be.disabled').and('contain', 'Push Config (0)').and('have.class', 'btn-info');
      cy.get('[data-cy=bulk-build]').should('not.exist');
      pick('alpha-node');
      cy.get('[data-cy=bulk-revoke]').should('be.enabled').and('contain', 'Revoke (1)');
    });

    it('Should keep the frozen column set with no device-count column (D-05)', function() {
      cy.get('[data-cy=devices-table] thead th').should(($ths) => {
        expect($ths.toArray().map((th) => th.textContent.trim())).to.deep.equal(['', 'Icon', 'Alias', 'Platform', 'Firmware', 'Status', 'Last Seen', 'Actions']);
      });
      cy.get('[data-cy=devices-table]').should('not.contain', 'Devices').and('not.contain', 'Count');
      cy.get('[data-cy=platform-pill-All]').invoke('text').should('equal', 'All');
      cy.get('[data-cy^=platform-pill-]').each(($pill) => {
        expect($pill.text()).to.not.match(/\d/);
      });
      cy.get('.page-title').should('contain', 'Management - Devices');
      cy.get('.breadcrumb').should('contain', 'Management');
    });

    it('Should filter by platform pill, never a category dropdown (D-05)', function() {
      cy.get('[role=group][aria-label="Filter by platform"] [data-cy^=platform-pill-]').should('have.length', 3);
      cy.get('select[data-cy=device-sort] option').should(($options) => {
        expect($options.toArray().map((o) => o.textContent.trim())).to.deep.equal(['Last Update', 'Platform', 'Alias']);
      });
      cy.get('select').should('have.length', 1);
      cy.get('[data-cy=platform-pill-mongoose]').click();
      cy.get('[data-cy=platform-pill-mongoose]').should('have.class', 'btn-light');
      cy.get('[data-cy=platform-pill-All]').should('have.class', 'btn-outline-light').and('have.attr', 'aria-pressed', 'false');
      cy.get('[data-cy=device-row]').should('have.length', 1);
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should show Last Seen as relative text and never 0 (D-04)', function() {
      cy.get('[data-cy=device-row]').each(($row) => {
        const text = $row.find('td').eq(6).text().trim();
        expect(text).to.match(/ago|in |—/);
        expect(text).to.not.equal('0');
      });
    });

    it('Should navigate to Device Detail from View on a row and on a card (D-05)', function() {
      row('alpha-node').find('[data-cy=row-detail]').click();
      cy.location('hash').should('contain', '/app/device/udid-a');
      cy.go('back');
      cy.get('[data-cy=device-row]').should('have.length', 4);
      cy.get('[data-cy=view-grid]').click();
      cy.contains('[data-cy=device-card]', 'zephyr-01').find('[data-cy=card-detail]').click();
      cy.location('hash').should('contain', '/app/device/udid-z');
    });

    it('Should disable Build with a reason when the device has no source or cannot be built (D-05)', function() {
      row('gamma-probe').find('[data-cy=row-build]').should('be.disabled').and('have.attr', 'aria-label', 'No source');
      row('zephyr-01').find('[data-cy=row-build]').should('be.enabled').and('have.attr', 'aria-label', 'Build');
    });
  });

  describe('Build', function() {

    beforeEach(visit);

    it('Should send one POST for a double click on Build (T-05-13)', function() {
      cy.intercept({ method: 'POST', pathname: API + '/build' }, { delay: 400, statusCode: 200, body: { success: true, response: 'build_started' } }).as('slowBuild');
      row('zephyr-01').find('[data-cy=row-build]').dblclick();
      cy.wait('@slowBuild').its('request.body').should('deep.equal', { build: { udid: 'udid-z', source_id: 'src-1', dryrun: false } });
      cy.get('.alert-success').should('contain', 'Build triggered.');
      cy.get('@slowBuild.all').should('have.length', 1);
      cy.get('@buildFirmware.all').should('have.length', 0);
    });

    it('Should show the refusal text of a failed build and a fixed fallback otherwise (D-05)', function() {
      cy.intercept({ method: 'POST', pathname: API + '/build' }, { statusCode: 200, body: { success: false, response: 'No builder available' } }).as('refusedBuild');
      row('zephyr-01').find('[data-cy=row-build]').click();
      cy.wait('@refusedBuild');
      cy.get('.alert-danger').should('contain', 'No builder available');
      cy.get('.alert-success').should('not.exist');
    });

    it('Should fall back to "Build failed." when the refusal carries no text (D-05)', function() {
      cy.intercept({ method: 'POST', pathname: API + '/build' }, { statusCode: 500, body: { success: false } }).as('bareBuild');
      row('zephyr-01').find('[data-cy=row-build]').click();
      cy.wait('@bareBuild');
      cy.get('.alert-danger').should('contain', 'Build failed.');
    });
  });

  describe('destructive Revoke (T-05-13)', function() {

    beforeEach(function() {
      visit();
      cy.intercept(DEVICE, { fixture: 'api/devices-after-revoke.json' }).as('getDevicesAfterRevoke');
    });

    it('Should send nothing when the bulk confirm is cancelled, dismissed with Esc or closed from the header', function() {
      pick('zephyr-01');
      pick('alpha-node');

      cy.get('[data-cy=bulk-revoke]').should('contain', 'Revoke (2)').click();
      cy.get('#confirm-dialog').should('contain', 'Revoke 2 device(s)? This cannot be undone.');
      cy.get('#confirm-dialog .modal-title').should('have.text', 'Confirm Revoke');
      cy.get('#confirm-dialog [data-cy=confirm-ok]').should('have.text', 'Revoke');
      cy.get('#confirm-dialog .confirm-ok-btn').should('have.class', 'btn-danger');
      cy.confirmCancel();
      cy.get('#confirm-dialog').should('not.exist');

      cy.get('[data-cy=bulk-revoke]').click();
      cy.get('#confirm-dialog.show').should('be.visible');
      // The key goes to the focused OK button and bubbles to the dialog, as a user's Esc does.
      cy.get('#confirm-dialog .confirm-ok-btn').should('be.focused').type('{esc}');
      cy.get('#confirm-dialog').should('not.exist');

      cy.get('[data-cy=bulk-revoke]').click();
      cy.get('#confirm-dialog .btn-close').click();
      cy.get('#confirm-dialog').should('not.exist');

      // A click on the backdrop (the dialog's own overlay, outside its content) dismisses too.
      cy.get('[data-cy=bulk-revoke]').click();
      cy.get('#confirm-dialog.show').should('be.visible');
      cy.get('#confirm-dialog .confirm-ok-btn').should('be.focused');
      cy.get('#confirm-dialog.show').click('topLeft');
      cy.get('#confirm-dialog').should('not.exist');

      cy.get('@revokeDevices.all').should('have.length', 0);
      cy.get('[data-cy=device-row]').should('have.length', 4);
      cy.get('[data-cy=bulk-revoke]').should('contain', 'Revoke (2)');
      cy.get('.alert-success').should('not.exist');
    });

    it('Should send nothing when a row Revoke is cancelled and never auto-confirm', function() {
      row('alpha-node').find('[data-cy=row-revoke]').click();
      cy.get('#confirm-dialog').should('contain', 'Revoke this device? This cannot be undone.');
      cy.confirmCancel();
      cy.get('#confirm-dialog').should('not.exist');
      row('alpha-node').find('[data-cy=row-revoke]').click();
      cy.get('#confirm-dialog.show').should('be.visible');
      // The key goes to the focused OK button and bubbles to the dialog, as a user's Esc does.
      cy.get('#confirm-dialog .confirm-ok-btn').should('be.focused').type('{esc}');
      cy.get('#confirm-dialog').should('not.exist');
      cy.get('@revokeDevices.all').should('have.length', 0);
      cy.get('[data-cy=device-row]').should('have.length', 4);
    });

    it('Should clear the whole selection after a confirmed bulk revoke', function() {
      pick('zephyr-01');
      pick('alpha-node');
      cy.get('[data-cy=bulk-revoke]').click();
      cy.confirmOk();
      cy.wait('@revokeDevices').its('request.body.udids').should('have.members', ['udid-z', 'udid-a']);
      cy.wait('@getDevicesAfterRevoke');
      cy.get('.alert-success').should('contain', 'Devices revoked.');
      cy.get('[data-cy=bulk-revoke]').should('be.disabled').and('contain', 'Revoke (0)');
      cy.get('[data-cy=device-row] input[type=checkbox]:checked').should('have.length', 0);
    });

    it('Should drop only the revoked udid from the selection after a row revoke', function() {
      pick('zephyr-01');
      pick('alpha-node');
      cy.get('[data-cy=bulk-revoke]').should('contain', 'Revoke (2)');
      row('alpha-node').find('[data-cy=row-revoke]').click();
      cy.confirmOk();
      cy.wait('@revokeDevices').its('request.body').should('deep.equal', { udids: ['udid-a'] });
      cy.wait('@getDevicesAfterRevoke');
      cy.get('.alert-success').should('contain', 'Device revoked.');
      cy.get('[data-cy=bulk-revoke]').should('contain', 'Revoke (1)');
      row('zephyr-01').find('input[type=checkbox]').should('be.checked');
    });

    it('Should keep the selection and show the failure copy when the revoke is refused', function() {
      cy.intercept({ method: 'DELETE', pathname: API + '/device' }, { statusCode: 500, body: { success: false } }).as('refusedRevoke');
      pick('alpha-node');
      cy.get('[data-cy=bulk-revoke]').click();
      cy.confirmOk();
      cy.wait('@refusedRevoke');
      cy.get('.alert-danger').should('contain', 'Failed to revoke devices.');
      cy.get('.alert-success').should('not.exist');
      cy.get('[data-cy=bulk-revoke]').should('contain', 'Revoke (1)');
      cy.get('[data-cy=device-row]').should('have.length', 4);
    });

    it('Should use the row failure copy for a refused row revoke', function() {
      cy.intercept({ method: 'DELETE', pathname: API + '/device' }, { statusCode: 500, body: { success: false } }).as('refusedRevoke');
      row('alpha-node').find('[data-cy=row-revoke]').click();
      cy.confirmOk();
      cy.wait('@refusedRevoke');
      cy.get('.alert-danger').should('contain', 'Failed to revoke device.');
    });

    it('Should prune the selection when the platform pill, the search or a reload hides a device', function() {
      pick('zephyr-01');
      pick('gamma-probe');
      cy.get('[data-cy=bulk-revoke]').should('contain', 'Revoke (2)');
      // A pill switch starts a fresh selection.
      cy.get('[data-cy=platform-pill-mongoose]').click();
      cy.get('[data-cy=bulk-revoke]').should('contain', 'Revoke (0)');
      cy.get('[data-cy=platform-pill-All]').click();
      pick('zephyr-01');
      pick('alpha-node');
      cy.get('[data-cy=bulk-revoke]').should('contain', 'Revoke (2)');
      // The search hides zephyr-01: only visible devices stay selected.
      cy.get('[data-cy=device-search]').type('alpha');
      cy.get('[data-cy=device-row]').should('have.length', 1);
      cy.get('[data-cy=bulk-revoke]').should('contain', 'Revoke (1)');
      cy.get('[data-cy=device-search]').clear();
      cy.get('[data-cy=device-row]').should('have.length', 4);
      cy.get('[data-cy=bulk-revoke]').should('contain', 'Revoke (1)');
      row('alpha-node').find('input[type=checkbox]').should('be.checked');
      row('zephyr-01').find('input[type=checkbox]').should('not.be.checked');
    });

    it('Should select every visible device with the header checkbox and nothing else', function() {
      cy.get('[data-cy=platform-pill-unknown]').click();
      cy.get('[data-cy=device-row]').should('have.length', 3);
      cy.get('#checkboxAll').check({ force: true });
      cy.get('[data-cy=bulk-revoke]').should('contain', 'Revoke (3)');
      cy.get('#checkboxAll').uncheck({ force: true });
      cy.get('[data-cy=bulk-revoke]').should('contain', 'Revoke (0)');
    });
  });

  describe('Transfer and Push Config', function() {

    beforeEach(visit);

    it('Should treat a blank target email as a no-op and keep the dialog open', function() {
      pick('zephyr-01');
      cy.get('[data-cy=bulk-transfer]').click();
      cy.get('#transfer-modal').should('be.visible').and('contain', 'Transfer 1 selected device(s) to another owner.');
      cy.get('[data-cy=transfer-ok]').click();
      cy.get('#transfer-modal').should('be.visible');
      cy.get('@transferDevices.all').should('have.length', 0);
      cy.get('[data-cy=transfer-cancel]').click();
      cy.get('#transfer-modal').should('not.exist');
      cy.get('@transferDevices.all').should('have.length', 0);
    });

    it('Should send the migration flags it was given and reset the form and the selection', function() {
      pick('zephyr-01');
      cy.get('[data-cy=bulk-transfer]').click();
      cy.get('#transfer-to').type('  new-owner@example.test  ');
      cy.get('#transfer-modal input[type=checkbox]').should('have.length', 2);
      cy.get('#transfer-modal input[type=checkbox]').first().check({ force: true });
      cy.get('#transfer-modal input[type=checkbox]').last().check({ force: true });
      cy.get('[data-cy=transfer-ok]').click();
      cy.wait('@transferDevices').its('request.body').should('deep.equal', {
        udids: ['udid-z'],
        to: 'new-owner@example.test',
        mig_sources: true,
        mig_apikeys: true,
      });
      cy.get('#transfer-modal').should('not.exist');
      cy.get('.alert-success').should('contain', 'Transfer request sent.');
      cy.get('[data-cy=bulk-transfer]').should('be.disabled').and('contain', 'Transfer (0)');
      // The form is reset for the next transfer.
      pick('alpha-node');
      cy.get('[data-cy=bulk-transfer]').click();
      cy.get('#transfer-to').should('have.value', '');
      cy.get('#transfer-modal input[type=checkbox]:checked').should('have.length', 0);
    });

    it('Should show the failure copy and keep the selection when the transfer is refused', function() {
      cy.intercept({ method: 'POST', pathname: API + '/transfer/request' }, { statusCode: 500, body: { success: false } }).as('refusedTransfer');
      pick('zephyr-01');
      cy.get('[data-cy=bulk-transfer]').click();
      cy.get('#transfer-to').type('new-owner@example.test');
      cy.get('[data-cy=transfer-ok]').click();
      cy.wait('@refusedTransfer');
      cy.get('.alert-danger').should('contain', 'Failed to transfer devices.');
      cy.get('[data-cy=bulk-transfer]').should('contain', 'Transfer (1)');
    });

    it('Should push only the ticked variables and the reset flag as given', function() {
      pick('zephyr-01');
      pick('alpha-node');
      cy.get('[data-cy=bulk-push]').click();
      cy.get('#push-config-modal').should('be.visible').and('contain', 'Push configuration to 2 selected device(s).');
      cy.get('#push-config-modal input[type=checkbox]').should('have.length', 3);
      cy.get('[data-cy=push-config-enviros] input[value=mqtt_host]').check({ force: true });
      cy.get('input[data-cy=push-config-reset]').check({ force: true });
      cy.get('[data-cy=push-config-ok]').click();
      cy.wait('@pushConfiguration').its('request.body').should('deep.equal', {
        udids: ['udid-z', 'udid-a'],
        enviros: ['mqtt_host'],
        reset_devices: true,
      });
      cy.get('.alert-success').should('contain', 'Configuration pushed.');
      cy.get('#push-config-modal').should('not.exist');
      // The form is reset; Push Config does not clear the selection (frozen behaviour).
      cy.get('[data-cy=bulk-push]').should('contain', 'Push Config (2)').click();
      cy.get('#push-config-modal input[type=checkbox]:checked').should('have.length', 0);
    });

    it('Should keep the dialog open and show the failure copy when the push is refused', function() {
      cy.intercept({ method: 'POST', pathname: API + '/device/configuration' }, { statusCode: 500, body: { success: false } }).as('refusedPush');
      pick('zephyr-01');
      cy.get('[data-cy=bulk-push]').click();
      cy.get('[data-cy=push-config-ok]').click();
      cy.wait('@refusedPush');
      cy.get('.alert-danger').should('contain', 'Failed to push configuration.');
      cy.get('#push-config-modal').should('be.visible');
    });
  });

  describe('load states', function() {

    it('Should show the load error when the device list cannot be reached', function() {
      cy.intercept(DEVICE, { forceNetworkError: true }).as('deviceDown');
      cy.visitApp('/#/app/devices', { session: true });
      cy.get('.alert-danger').should('contain', 'Could not load devices. Refresh to retry.');
      cy.get('[data-cy=device-row]').should('not.exist');
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should still list the devices when the build list fails (Log falls back to last_build_id)', function() {
      cy.intercept({ method: 'GET', pathname: API + '/logs/build' }, { statusCode: 500, body: { success: false } }).as('buildListDown');
      visit();
      cy.get('.alert-danger').should('not.exist');
      row('zephyr-01').find('[data-cy=row-log]').should('be.enabled').and('have.attr', 'aria-label', 'Log');
      row('alpha-node').find('[data-cy=row-log]').should('be.disabled').and('have.attr', 'aria-label', 'No build yet');
    });

    it('Should show the empty copy for an empty fleet and for a filter with no match', function() {
      cy.intercept(DEVICE, { statusCode: 200, body: { success: true, response: [] } }).as('noDevices');
      cy.visitApp('/#/app/devices', { session: true });
      cy.wait('@noDevices');
      cy.get('[data-cy=devices-table]').should('contain', 'No devices registered yet.');
      cy.get('[data-cy=platform-pill-All]').should('exist');
      cy.get('[data-cy^=platform-pill-]').should('have.length', 1);
    });

    it('Should say no device matches the search when the filter hides everything', function() {
      visit();
      cy.get('[data-cy=device-search]').type('no-such-device');
      cy.get('[data-cy=device-row]').should('not.exist');
      cy.get('[data-cy=devices-table]').should('contain', 'No devices match the current filter.');
    });
  });

  describe('the build-log opener (DEV-03)', function() {

    const DETAIL = { method: 'GET', pathname: API + '/logs/build/build-1' };
    // Build-log dialog titles currently in the document (none is a valid answer, so no cy.get on them).
    const titles = ($body) => $body.find('.modal-title').filter((i, el) => el.textContent.includes('Build Log'));
    const noDialog = () => cy.get('body').should(($body) => { expect(titles($body)).to.have.length(0); });
    const oneDialog = (text) => cy.get('body').should(($body) => {
      expect(titles($body)).to.have.length(1);
      if (text) expect(titles($body).text()).to.contain(text);
    });

    beforeEach(function() {
      cy.intercept(DETAIL, { fixture: 'api/build-log-detail.json' }).as('buildDetail1');
      cy.intercept({ method: 'GET', pathname: API + '/logs/build/build-2' }, { fixture: 'api/build-log-detail.json' }).as('buildDetail2');
      visit();
    });

    it('Should open the one shared dialog on the device\'s build from the row Log action', function() {
      noDialog();
      row('zephyr-01').find('[data-cy=row-log]').click();
      cy.wait('@buildDetail1');
      oneDialog('Build Log — build-1');
      cy.get('[data-cy=full-build-log]').should('contain', '[step 1] compiling module 1 of 120');
      cy.get('.modal.show [data-cy=build-log-close]').click();
      noDialog();
    });

    it('Should open the same dialog from the card Log action on that device\'s build', function() {
      cy.get('[data-cy=view-grid]').click();
      cy.contains('[data-cy=device-card]', 'alpha-node').find('[data-cy=card-log]').click();
      cy.wait('@buildDetail2');
      oneDialog('Build Log — build-2');
    });

    it('Should never mount a second dialog, whichever Log action asks and however often', function() {
      row('zephyr-01').find('[data-cy=row-log]').click();
      cy.wait('@buildDetail1');
      oneDialog();
      cy.get('.modal.show [data-cy=build-log-close]').click();
      noDialog();
      // The same build again opens it again (each request counts), still as one dialog.
      row('zephyr-01').find('[data-cy=row-log]').click();
      cy.wait('@buildDetail1');
      oneDialog();
      cy.get('.modal.show [data-cy=build-log-close]').click();
      cy.get('[data-cy=view-grid]').click();
      cy.contains('[data-cy=device-card]', 'alpha-node').find('[data-cy=card-log]').click();
      cy.wait('@buildDetail2');
      oneDialog('build-2');
      cy.get('.modal-dialog').filter(':has([data-cy=full-build-log])').should('have.length', 1);
      // The page itself holds no dialog markup: the one dialog lives in the header's host.
      cy.get('.page-title').parent().find('.modal').should('not.exist');
    });

    it('Should send nothing and stay disabled for a device with no build', function() {
      row('beta-node').find('[data-cy=row-log]').should('be.disabled').and('have.attr', 'aria-label', 'No build yet').click({ force: true });
      cy.get('[data-cy=view-grid]').click();
      cy.contains('[data-cy=device-card]', 'beta-node').find('[data-cy=card-log]').should('be.disabled').click({ force: true });
      noDialog();
      cy.get('@buildDetail1.all').should('have.length', 0);
      cy.get('@buildDetail2.all').should('have.length', 0);
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should prefer the newest listed build, failed ones included, over last_build_id', function() {
      cy.intercept({ method: 'GET', pathname: API + '/logs/build' }, {
        statusCode: 200,
        body: { success: true, response: [{ _id: 'build-9', build_id: 'build-9', udid: 'udid-z', name: 'zephyr-01', state: 'failed', log: [] }] },
      }).as('newestBuilds');
      cy.intercept({ method: 'GET', pathname: API + '/logs/build/build-9' }, { fixture: 'api/build-log-detail.json' }).as('buildDetail9');
      cy.reload();
      cy.wait('@newestBuilds');
      row('zephyr-01').find('[data-cy=row-log]').click();
      cy.wait('@buildDetail9');
      oneDialog('build-9');
      cy.get('@buildDetail1.all').should('have.length', 0);
    });

    it('Should encode a hostile build id in the request and show it as inert text', function() {
      const hostile = '../x?y=<img src=x onerror="window.__pwned=1">';
      cy.intercept({ method: 'GET', pathname: API + '/logs/build' }, {
        statusCode: 200,
        body: { success: true, response: [{ _id: 'h1', build_id: hostile, udid: 'udid-z', name: 'zephyr-01', state: 'completed', log: [] }] },
      }).as('hostileBuilds');
      cy.intercept({ method: 'GET', url: /\/api\/v2\/logs\/build\/.+/ }, { statusCode: 200, body: { success: true, response: { contents: 'ok' } } }).as('hostileDetail');
      cy.reload();
      cy.wait('@hostileBuilds');
      row('zephyr-01').find('[data-cy=row-log]').click();
      cy.wait('@hostileDetail').its('request.url').should('contain', '..%2Fx%3Fy%3D%3Cimg');
      oneDialog(hostile);
      cy.get('.modal.show img[src=x]').should('not.exist');
      cy.window().its('__pwned').should('be.undefined');
    });

    it('Should show the dialog\'s own error and keep the page alert clear when the log cannot be loaded', function() {
      cy.intercept(DETAIL, { statusCode: 500, body: { success: false } }).as('buildDetailFails');
      row('zephyr-01').find('[data-cy=row-log]').click();
      cy.wait('@buildDetailFails');
      cy.get('[data-cy=build-log-error]').should('contain', 'Could not load this build log.');
      cy.get('.alert-danger').should('have.length', 1);
      cy.get('[data-cy=devices-error]').should('not.exist');
    });
  });

  describe('device-sent strings are inert text (T-05-14)', function() {

    it('Should render a hostile alias, firmware, status and icon as text and never as markup', function() {
      const hostile = '<img src=x onerror="window.__pwned=1">';
      cy.intercept(DEVICE, {
        statusCode: 200,
        body: {
          success: true,
          response: [
            { udid: 'udid-h', alias: hostile, platform: 'arduino:esp8266', firmware: '<b>fw</b>', status: hostile + '\u0007#e', mac: '<i>mac</i>', lastupdate: '2026-09-18T10:00:00.000Z', icon: { toString: 1 }, keyhash: 'k', source: 'src-1' },
            { udid: 'udid-n', alias: { not: 'a string' }, platform: { x: 1 }, firmware: null, status: 42, lastupdate: 'garbage', icon: '9999', keyhash: 'k' },
          ],
        },
      }).as('hostileDevices');
      cy.visitApp('/#/app/devices', {
        session: true,
        onBeforeLoad(win) { cy.spy(win.console, 'error').as('consoleError'); },
      });
      cy.wait('@hostileDevices');
      cy.get('[data-cy=device-row]').should('have.length', 2);
      cy.get('[data-cy=device-row]').first().should('contain.text', hostile).and('contain.text', '<b>fw</b>');
      cy.get('[data-cy=devices-table] img[src=x]').should('not.exist');
      cy.get('[data-cy=devices-table] b').should('not.exist');
      cy.get('[data-cy=devices-table] i').should('not.have.attr', 'onerror');
      cy.window().its('__pwned').should('be.undefined');
      // Every device icon is one of the shipped symbols, whatever the device sent.
      cy.get('[data-cy=devices-table] img.device-icon-symbol').each(($img) => {
        expect($img.attr('src')).to.match(/b_medium_01/);
      });
      // A device that sends junk types still renders: blank alias, unknown platform, no throw.
      cy.get('[data-cy=device-row]').last().should('contain', 'unknown').and('contain', 'Registered');
      cy.get('[data-cy=device-row]').last().find('td').eq(6).should('contain', '—');
      cy.get('@consoleError').should('not.have.been.called');
      cy.get('@unstubbed.all').should('have.length', 0);
    });
  });
});
