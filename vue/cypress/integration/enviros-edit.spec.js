// Environment Globals (MGMT-04, Phase 5): the own Vue 3 spec for what the shared enviros.spec.js does
// not cover (D-07): the key-only plain-table list, the strict load path, the add modal's duplicate
// refusal, the value-only edit modal that never shows or keeps a value, and the bulk delete
// confirm. It uses the frozen support layer only (cy.stubThinxApi, cy.visitAppRoute,
// cy.confirmOk/confirmCancel) and runs through vue/next/scripts/run-oracle.sh. Wire shapes
// (store/enviros.js, lib/router.env.js): GET /env answers { success, response: [name, ...] }, never a
// value; add and edit are PUT { key, value } (one write replaces the value); delete is
// DELETE { names }. Every value below is a synthetic fixture, never a real credential.
const ENV = '/api/v2/env';
const ok = (response) => ({ statusCode: 200, body: { success: true, response } });

describe('Environment Globals (Vue 3)', function() {

  beforeEach(function() {
    cy.viewport(1536, 754);
    cy.stubThinxApi();
  });

  describe('the key-only list', function() {

    beforeEach(function() {
      // The base stub serves env.json: ssid and mqtt_host, in that order.
      cy.visitAppRoute('/app/enviros', { session: true });
      cy.wait('@getEnv');
      cy.get('[data-cy=enviro-row]').should('have.length', 2);
    });

    it('Should render the frame and a plain table with no value column (MGMT-04)', function() {
      cy.get('.breadcrumb').should('contain', 'Settings');
      cy.get('.page-title').should('contain', 'Settings - Environment Globals');
      cy.contains('p', 'Global environment variables are available to all your devices during firmware builds.').should('exist');
      cy.get('table.enviros-table caption.visually-hidden').should('have.text', 'Environment variables');
      // A plain table, never List or BTable.
      cy.get('table.enviros-table').should('not.have.class', 'b-table');
      cy.get('table.enviros-table thead th').should(($ths) => {
        expect($ths.toArray().map((th) => th.textContent.trim())).to.deep.equal(['Select', 'Key', 'Actions']);
      });
      cy.get('[data-cy=enviro-row]').each(($row) => {
        expect($row.find('td')).to.have.length(3);
      });
      cy.get('[data-cy=enviro-key]').then(($keys) => {
        expect($keys.toArray().map((key) => key.textContent.trim())).to.deep.equal(['ssid', 'mqtt_host']);
      });
      cy.get('[data-cy=enviro-select]').first().should('have.attr', 'aria-label', 'Select ssid');
      cy.get('[data-cy=enviro-edit]').should('have.length', 2);
      cy.get('[data-cy=enviro-add]').should('contain', 'Add Variable');
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should read the list once and show no value anywhere in the DOM (T-05-11)', function() {
      cy.get('@getEnv.all').should('have.length', 1);
      cy.get('table.enviros-table thead th').should('not.contain', 'Value');
      cy.get('table.enviros-table input[type=text], table.enviros-table input[type=password], table.enviros-table textarea').should('not.exist');
      cy.get('body').should('not.contain', 'fixture-value');
    });

    it('Should render hostile variable names as inert text (T-05-07)', function() {
      const hostile = '<img src=x onerror="window.__pwned=1">';
      cy.intercept({ method: 'GET', pathname: ENV }, ok([hostile])).as('getEnvHostile');
      cy.reload();
      cy.wait('@getEnvHostile');
      cy.get('[data-cy=enviro-row]').should('have.length', 1);
      cy.get('[data-cy=enviro-key]').should('have.text', hostile);
      cy.get('[data-cy=enviro-row] img').should('not.exist');
      cy.window().its('__pwned').should('be.undefined');
    });

  });

  // T-05-11: the stored value is write-only. The edit input always opens empty, the typed value is
  // cleared when the dialog closes, and it never reaches a toast, an error line, storage or a
  // console call. The values are synthetic fixtures.
  describe('the value-only edit dialog', function() {

    const VALUE = 'fixture-value-edit-1';
    const rowEdit = (name) => cy.contains('[data-cy=enviro-row]', name).find('[data-cy=enviro-edit]');
    const consoleCalls = [];

    // Resolves true when any console call recorded since the visit carries the value.
    function expectConsoleFree(value) {
      cy.then(() => {
        const leaked = consoleCalls.filter((args) => args.some((arg) => {
          try { return String(typeof arg === 'string' ? arg : JSON.stringify(arg)).includes(value); } catch (e) { return false; }
        }));
        expect(leaked, 'console calls carrying the value').to.have.length(0);
      });
    }

    beforeEach(function() {
      consoleCalls.length = 0;
      cy.intercept({ method: 'PUT', pathname: ENV }, ok('env_saved')).as('putEnvOk');
      cy.visitAppRoute('/app/enviros', { session: true });
      cy.wait('@getEnv');
      cy.get('[data-cy=enviro-row]').should('have.length', 2);
      cy.window().then((win) => {
        ['log', 'info', 'warn', 'error', 'debug'].forEach((level) => {
          const original = win.console[level].bind(win.console);
          win.console[level] = (...args) => { consoleCalls.push(args); original(...args); };
        });
      });
    });

    it('Should open empty with the key read-only, the field focused and Save disabled (MGMT-04)', function() {
      rowEdit('ssid').click();
      cy.get('#enviro-edit-modal').should('be.visible');
      cy.get('#enviro-edit-modal .modal-title').should('have.text', 'Change value of ssid');
      cy.get('[data-cy=enviro-edit-key]').should('have.text', 'ssid');
      cy.get('[data-cy=enviro-edit-value]').should('have.value', '').and('be.focused').and('have.attr', 'autocomplete', 'off').and('have.attr', 'spellcheck', 'false');
      cy.get('#enviro-edit-help').should('have.text', 'The current value is never shown. The new value replaces it when you save.');
      cy.get('[data-cy=enviro-edit-save]').should('be.disabled');
      cy.get('[data-cy=enviro-edit-value]').type('   ');
      cy.get('[data-cy=enviro-edit-save]').should('be.disabled');
      cy.get('[data-cy=enviro-edit-value]').type('x');
      cy.get('[data-cy=enviro-edit-save]').should('be.enabled');
      cy.get('@putEnvOk.all').should('have.length', 0);
    });

    it('Should send one trimmed PUT, toast a fixed sentence and never show or log the value (T-05-11)', function() {
      rowEdit('ssid').click();
      cy.get('[data-cy=enviro-edit-value]').type('  ' + VALUE + '  ');
      cy.get('[data-cy=enviro-edit-save]').click();

      cy.wait('@putEnvOk').its('request.body').should('deep.equal', { key: 'ssid', value: VALUE });
      cy.wait('@getEnv');
      cy.get('#enviro-edit-modal').should('not.exist');
      cy.contains('.toast', 'Value saved').should('exist');
      cy.get('.toast').should('not.contain', VALUE);
      cy.get('body').should('not.contain', VALUE);
      cy.get('[data-cy=enviro-row]').should('have.length', 2);
      cy.get('@putEnvOk.all').should('have.length', 1);
      cy.window().then((win) => {
        const stored = JSON.stringify([Object.assign({}, win.localStorage), Object.assign({}, win.sessionStorage)]);
        expect(stored).not.to.contain(VALUE);
      });
      expectConsoleFree(VALUE);
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should open empty again after the dialog was closed with a typed value (T-05-11)', function() {
      rowEdit('ssid').click();
      cy.get('[data-cy=enviro-edit-value]').type(VALUE);
      cy.get('[data-cy=enviro-edit-keep]').click();
      cy.get('#enviro-edit-modal').should('not.exist');
      cy.get('body').should('not.contain', VALUE);

      rowEdit('mqtt_host').click();
      cy.get('#enviro-edit-modal .modal-title').should('have.text', 'Change value of mqtt_host');
      cy.get('[data-cy=enviro-edit-value]').should('have.value', '');
      cy.get('[data-cy=enviro-edit-save]').should('be.disabled');
      cy.get('@putEnvOk.all').should('have.length', 0);
    });

    it('Should keep the dialog and the typed value when the write fails, naming the key only (T-05-11)', function() {
      cy.intercept({ method: 'PUT', pathname: ENV }, { statusCode: 500, body: { success: false, response: 'env_write_failed' } }).as('putEnvFails');
      rowEdit('ssid').click();
      cy.get('[data-cy=enviro-edit-value]').type(VALUE);
      cy.get('[data-cy=enviro-edit-save]').click();

      cy.wait('@putEnvFails');
      cy.get('[data-cy=enviro-edit-feedback]').should('have.text', 'Could not save the new value. ssid keeps its current value. Try again.');
      cy.get('[data-cy=enviro-edit-feedback]').should('not.contain', VALUE);
      cy.get('#enviro-edit-modal').should('be.visible');
      cy.get('[data-cy=enviro-edit-value]').should('have.value', VALUE);
      cy.get('.toast').should('not.exist');
      cy.wait('@getEnv');
      cy.get('[data-cy=enviro-row]').should('have.length', 2);
      expectConsoleFree(VALUE);

      // Closing drops the typed value and the error; the next open is clean.
      cy.get('[data-cy=enviro-edit-keep]').click();
      cy.get('#enviro-edit-modal').should('not.exist');
      rowEdit('ssid').click();
      cy.get('[data-cy=enviro-edit-value]').should('have.value', '');
      cy.get('[data-cy=enviro-edit-feedback]').should('have.text', '');
      cy.get('@putEnvOk.all').should('have.length', 0);
    });

    it('Should ignore Esc and the header close and disable the field while the write runs (MGMT-04)', function() {
      cy.intercept({ method: 'PUT', pathname: ENV }, { statusCode: 200, body: { success: true, response: 'env_saved' }, delay: 1500 }).as('putEnvSlow');
      rowEdit('ssid').click();
      cy.get('[data-cy=enviro-edit-value]').type(VALUE);
      cy.get('[data-cy=enviro-edit-save]').click();
      cy.get('[data-cy=enviro-edit-save]').should('contain', 'Saving…').and('be.disabled');
      cy.get('[data-cy=enviro-edit-value]').should('be.disabled');
      cy.get('[data-cy=enviro-edit-keep]').should('be.disabled');

      cy.get('#enviro-edit-modal').type('{esc}', { force: true });
      cy.get('#enviro-edit-modal .btn-close').click({ force: true });
      cy.get('#enviro-edit-modal').should('be.visible');

      cy.wait('@putEnvSlow');
      cy.get('#enviro-edit-modal').should('not.exist');
      cy.get('@putEnvSlow.all').should('have.length', 1);
    });

    it('Should send one request for a double submit (MGMT-04)', function() {
      rowEdit('ssid').click();
      cy.get('[data-cy=enviro-edit-value]').type(VALUE);
      // Two submits in the same tick: the saving guard lets one through.
      cy.get('#enviro-edit-form').then(($form) => {
        $form[0].requestSubmit();
        $form[0].requestSubmit();
      });
      cy.wait('@putEnvOk');
      cy.get('#enviro-edit-modal').should('not.exist');
      cy.get('@putEnvOk.all').should('have.length', 1);
    });

  });

  describe('the add dialog', function() {

    const open = () => {
      cy.get('[data-cy=enviro-add]').click();
      cy.get('#create-enviro-modal').should('be.visible');
    };

    beforeEach(function() {
      cy.intercept({ method: 'PUT', pathname: ENV }, ok('env_saved')).as('putEnvOk');
      cy.visitAppRoute('/app/enviros', { session: true });
      cy.wait('@getEnv');
      cy.get('[data-cy=enviro-row]').should('have.length', 2);
    });

    it('Should open with its title, fields and buttons (MGMT-04)', function() {
      open();
      cy.get('#create-enviro-modal .modal-title').should('have.text', 'Add Environment Variable');
      cy.get('#enviro-key').should('have.attr', 'placeholder', 'e.g. WIFI_SSID');
      cy.get('#enviro-value').should('have.attr', 'placeholder', 'e.g. MyNetwork');
      cy.get('#create-enviro-modal').contains('button', 'Add variable').should('have.class', 'btn-success');
      cy.get('#create-enviro-modal').contains('button', 'Close without adding').click();
      cy.get('#create-enviro-modal').should('not.exist');
      cy.get('@putEnvOk.all').should('have.length', 0);
    });

    it('Should refuse a listed key with the exact copy and send nothing (MGMT-04)', function() {
      open();
      cy.get('#enviro-key').type('  ssid  ');
      cy.get('#enviro-value').type('fixture-value-add-1');
      cy.get('#create-enviro-modal').contains('button', 'Add variable').click();
      cy.get('[data-cy=enviro-add-feedback]').should('have.text', 'A variable with this key already exists. Use Edit value to change it.');
      cy.get('#create-enviro-modal').should('be.visible');
      cy.get('@putEnvOk.all').should('have.length', 0);
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should keep Add a no-op while the key or the value is empty (MGMT-04)', function() {
      open();
      cy.get('#enviro-key').type('NEW_KEY');
      cy.get('#create-enviro-modal').contains('button', 'Add variable').click();
      cy.get('#enviro-key').clear();
      cy.get('#enviro-value').type('fixture-value-add-2');
      cy.get('#create-enviro-modal').contains('button', 'Add variable').click();
      cy.get('#create-enviro-modal').should('be.visible');
      cy.get('[data-cy=enviro-add-feedback]').should('have.text', '');
      cy.get('@putEnvOk.all').should('have.length', 0);
    });

    it('Should send one trimmed PUT, close, clear the form and list the new key (MGMT-04)', function() {
      let reads = 0;
      cy.intercept({ method: 'GET', pathname: ENV }, (req) => {
        reads += 1;
        req.reply(ok(reads > 0 ? ['ssid', 'mqtt_host', 'NEW_KEY'] : []));
      }).as('getEnvAfterAdd');
      open();
      cy.get('#enviro-key').type('  NEW_KEY ');
      cy.get('#enviro-value').type(' fixture-value-add-3 ');
      cy.get('#create-enviro-modal').contains('button', 'Add variable').dblclick();

      cy.wait('@putEnvOk').its('request.body').should('deep.equal', { key: 'NEW_KEY', value: 'fixture-value-add-3' });
      cy.wait('@getEnvAfterAdd');
      cy.get('#create-enviro-modal').should('not.exist');
      cy.get('[data-cy=enviro-row]').should('have.length', 3);
      cy.get('@putEnvOk.all').should('have.length', 1);
      cy.get('body').should('not.contain', 'fixture-value-add-3');

      // The next open is empty: the typed key and value did not survive.
      open();
      cy.get('#enviro-key').should('have.value', '');
      cy.get('#enviro-value').should('have.value', '');
      cy.get('[data-cy=enviro-add-feedback]').should('have.text', '');
    });

    it('Should keep the dialog and say so when the write fails, and clear the stale error on reopen (MGMT-04)', function() {
      cy.intercept({ method: 'PUT', pathname: ENV }, { statusCode: 500, body: { success: false, response: 'env_write_failed' } }).as('putEnvFails');
      open();
      cy.get('#enviro-key').type('NEW_KEY');
      cy.get('#enviro-value').type('fixture-value-add-4');
      cy.get('#create-enviro-modal').contains('button', 'Add variable').click();
      cy.wait('@putEnvFails');
      cy.get('[data-cy=enviro-add-feedback]').should('have.text', 'Could not add the variable. Try again.');
      cy.get('[data-cy=enviro-add-feedback]').should('not.contain', 'fixture-value-add-4');
      cy.get('#create-enviro-modal').should('be.visible');
      cy.get('#enviro-key').should('have.value', 'NEW_KEY');

      cy.get('#create-enviro-modal').contains('button', 'Close without adding').click();
      cy.get('#create-enviro-modal').should('not.exist');
      open();
      cy.get('[data-cy=enviro-add-feedback]').should('have.text', '');
    });

  });

  describe('the bulk delete confirm', function() {

    const rowSelect = (name) => cy.contains('[data-cy=enviro-row]', name).find('input[data-cy=enviro-select]');

    beforeEach(function() {
      cy.intercept({ method: 'DELETE', pathname: ENV }, ok('env_deleted')).as('deleteEnv');
      cy.intercept({ method: 'PUT', pathname: ENV }, ok('env_saved')).as('putEnvOk');
      cy.visitAppRoute('/app/enviros', { session: true });
      cy.wait('@getEnv');
      cy.get('[data-cy=enviro-row]').should('have.length', 2);
    });

    it('Should disable bulk delete without a selection and count the selection in its label (MGMT-04)', function() {
      cy.get('[data-cy=enviro-bulk-delete]').should('be.disabled').and('contain', 'Delete selected');
      cy.get('[role=toolbar]').should('have.attr', 'aria-label', 'Selected environment variables');
      rowSelect('ssid').check({ force: true });
      cy.get('[data-cy=enviro-bulk-delete]').should('be.enabled').and('contain', 'Delete selected (1)');
      rowSelect('mqtt_host').check({ force: true });
      cy.get('[data-cy=enviro-bulk-delete]').should('contain', 'Delete selected (2)');
      rowSelect('ssid').uncheck({ force: true });
      cy.get('[data-cy=enviro-bulk-delete]').should('contain', 'Delete selected (1)');
    });

    it('Should name every selected variable and focus Keep variables, then send one DELETE on OK (MGMT-04)', function() {
      rowSelect('ssid').check({ force: true });
      rowSelect('mqtt_host').check({ force: true });
      cy.get('[data-cy=enviro-bulk-delete]').click();
      cy.get('#confirm-dialog').should('have.length', 1).and('be.visible');
      cy.get('#confirm-dialog .modal-title').should('have.text', 'Confirm Delete');
      cy.get('#confirm-dialog').should('contain', 'Delete 2 variables (ssid, mqtt_host)? This cannot be undone. Firmware builds will no longer receive them.');
      cy.get('#confirm-dialog [data-cy=confirm-cancel]').should('have.text', 'Keep variables');
      cy.get('#confirm-dialog [data-cy=confirm-ok]').should('have.text', 'Delete variables');
      cy.get('#confirm-dialog .confirm-cancel-btn').should('be.focused');
      cy.get('#confirm-dialog .confirm-ok-btn').should('have.class', 'btn-danger');
      cy.get('@deleteEnv.all').should('have.length', 0);

      cy.confirmOk();
      cy.wait('@deleteEnv').its('request.body').should('deep.equal', { names: ['ssid', 'mqtt_host'] });
      cy.wait('@getEnv');
      cy.get('@deleteEnv.all').should('have.length', 1);
      cy.get('[data-cy=enviro-bulk-delete]').should('be.disabled').and('contain', 'Delete selected');
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should use the singular copy for one variable (MGMT-04)', function() {
      rowSelect('mqtt_host').check({ force: true });
      cy.get('[data-cy=enviro-bulk-delete]').click();
      cy.get('#confirm-dialog').should('contain', 'Delete the variable "mqtt_host"? This cannot be undone. Firmware builds will no longer receive it.');
      cy.get('#confirm-dialog [data-cy=confirm-cancel]').should('have.text', 'Keep variable');
      cy.get('#confirm-dialog [data-cy=confirm-ok]').should('have.text', 'Delete variable');
      cy.confirmCancel();
    });

    it('Should send nothing when the confirm is cancelled, dismissed with Esc or closed from the header (MGMT-04)', function() {
      rowSelect('ssid').check({ force: true });

      cy.get('[data-cy=enviro-bulk-delete]').click();
      cy.confirmCancel();
      cy.get('#confirm-dialog').should('not.exist');

      cy.get('[data-cy=enviro-bulk-delete]').click();
      cy.get('#confirm-dialog').should('be.visible');
      cy.get('#confirm-dialog').type('{esc}');
      cy.get('#confirm-dialog').should('not.exist');

      cy.get('[data-cy=enviro-bulk-delete]').click();
      cy.get('#confirm-dialog .btn-close').click();
      cy.get('#confirm-dialog').should('not.exist');

      cy.get('@deleteEnv.all').should('have.length', 0);
      cy.get('[data-cy=enviro-row]').should('have.length', 2);
      cy.get('[data-cy=enviro-bulk-delete]').should('contain', 'Delete selected (1)');
    });

    it('Should open one confirm for a double click and send one DELETE (MGMT-04)', function() {
      rowSelect('ssid').check({ force: true });
      cy.get('[data-cy=enviro-bulk-delete]').dblclick();
      cy.get('#confirm-dialog').should('have.length', 1);
      cy.confirmOk();
      cy.wait('@deleteEnv').its('request.body').should('deep.equal', { names: ['ssid'] });
      cy.get('@deleteEnv.all').should('have.length', 1);
    });

    it('Should show the failure copy and reload the list when the DELETE is refused (MGMT-04)', function() {
      cy.intercept({ method: 'DELETE', pathname: ENV }, { statusCode: 500, body: { success: false, response: 'env_delete_failed' } }).as('deleteEnvFails');
      rowSelect('ssid').check({ force: true });
      cy.get('[data-cy=enviro-bulk-delete]').click();
      cy.confirmOk();
      cy.wait('@deleteEnvFails');
      cy.get('.alert-danger').should('contain', 'Could not delete the variable. Try again.');
      cy.wait('@getEnv');
      cy.get('[data-cy=enviro-row]').should('have.length', 2);
      cy.get('@deleteEnv.all').should('have.length', 0);
    });

    it('Should prune the selection to the names still listed after a refresh (MGMT-04)', function() {
      // After the edit save the server lists ssid only.
      cy.intercept({ method: 'GET', pathname: ENV }, ok(['ssid'])).as('getEnvAfterWrite');
      rowSelect('ssid').check({ force: true });
      rowSelect('mqtt_host').check({ force: true });
      cy.get('[data-cy=enviro-bulk-delete]').should('contain', 'Delete selected (2)');

      cy.contains('[data-cy=enviro-row]', 'ssid').find('[data-cy=enviro-edit]').click();
      cy.get('[data-cy=enviro-edit-value]').type('fixture-value-prune-1');
      cy.get('[data-cy=enviro-edit-save]').click();
      cy.wait('@putEnvOk');
      cy.wait('@getEnvAfterWrite');

      cy.get('[data-cy=enviro-row]').should('have.length', 1);
      cy.get('[data-cy=enviro-bulk-delete]').should('contain', 'Delete selected (1)');
      cy.get('[data-cy=enviro-bulk-delete]').click();
      cy.get('#confirm-dialog').should('contain', 'Delete the variable "ssid"?');
      cy.confirmOk();
      cy.wait('@deleteEnv').its('request.body').should('deep.equal', { names: ['ssid'] });
    });

    it('Should show a hostile variable name as inert text in the confirm body (T-05-07)', function() {
      const hostile = '<img src=x onerror="window.__pwned=1">';
      cy.intercept({ method: 'GET', pathname: ENV }, ok([hostile])).as('getEnvHostile');
      cy.reload();
      cy.wait('@getEnvHostile');
      cy.get('[data-cy=enviro-row]').should('have.length', 1);
      cy.get('[data-cy=enviro-select]').check({ force: true });
      cy.get('[data-cy=enviro-bulk-delete]').click();
      cy.get('#confirm-dialog').should('contain.text', hostile);
      cy.get('#confirm-dialog img').should('not.exist');
      cy.confirmCancel();
      cy.window().its('__pwned').should('be.undefined');
    });

  });

  describe('the empty and failed states', function() {

    it('Should show the empty state and no bulk toolbar when no variable exists (MGMT-04)', function() {
      cy.intercept({ method: 'GET', pathname: ENV }, ok([])).as('getEnvEmpty');
      cy.visitAppRoute('/app/enviros', { session: true });
      cy.wait('@getEnvEmpty');
      cy.get('[data-cy=enviro-bulk-delete]').should('not.exist');
      cy.get('table.enviros-table').should('contain', 'No environment variables yet. Add one with Add Variable.');
      cy.get('[data-cy=enviro-row]').should('not.exist');
      cy.get('[data-cy=enviros-load-error]').should('not.exist');
    });

    it('Should show the load error and no table when the network read fails (MGMT-04)', function() {
      cy.intercept({ method: 'GET', pathname: ENV }, { forceNetworkError: true }).as('getEnvDown');
      cy.visitAppRoute('/app/enviros', { session: true });
      cy.wait('@getEnvDown');
      cy.get('[data-cy=enviros-load-error]').should('contain', 'Could not load environment variables. Refresh to retry.');
      cy.get('table.enviros-table').should('not.exist');
      cy.get('[data-cy=enviro-row]').should('not.exist');
      cy.get('[data-cy=enviro-bulk-delete]').should('not.exist');
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    // loadItems is strict: a refused answer (success:false) throws, where fetchItems would have kept
    // the stale list and shown an empty table. This test is what tells the two actions apart.
    it('Should show the load error, not the empty table, when the server refuses the read (MGMT-04)', function() {
      cy.intercept({ method: 'GET', pathname: ENV }, { statusCode: 200, body: { success: false, response: 'env_failed' } }).as('getEnvRefused');
      cy.visitAppRoute('/app/enviros', { session: true });
      cy.wait('@getEnvRefused');
      cy.get('[data-cy=enviros-load-error]').should('exist');
      cy.get('table.enviros-table').should('not.exist');
      cy.get('[data-cy=enviro-row]').should('not.exist');
    });

    it('Should show the load error when the answer is not a list (MGMT-04)', function() {
      cy.intercept({ method: 'GET', pathname: ENV }, ok('not-a-list')).as('getEnvOdd');
      cy.visitAppRoute('/app/enviros', { session: true });
      cy.wait('@getEnvOdd');
      cy.get('[data-cy=enviros-load-error]').should('exist');
      cy.get('table.enviros-table').should('not.exist');
    });

  });

});
