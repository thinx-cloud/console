// Device Detail (DEV-02, DEV-03, Phase 5): the own Vue 3 spec for what the shared device-detail.spec.js
// does not pin (D-07): confirm-on-leave with "Keep editing" focused (Esc, backdrop-less Cancel and a
// second leave all stay), a clean page leaving freely, the null API key staying null, Build History
// opening the one shared build-log dialog with no inline log card, the environment editor guards,
// the Create & Assign modal copy and the "Device not found." state. It uses the frozen support layer
// only (cy.stubThinxApi, cy.visitAppRoute, cy.confirmOk/confirmCancel) and runs through
// vue/next/scripts/run-oracle.sh. Fixture device udid-z (zephyr-01, esp32, source src-1, one
// transformer utid-1 "passthrough", build-1). Every value is a synthetic fixture.
const API = '/api/v2';
const DEVICE = { method: 'GET', pathname: API + '/device' };

describe('Device Detail (Vue 3)', function() {

  beforeEach(function() {
    cy.viewport(1536, 754);
    cy.stubThinxApi();
  });

  // A hard load with a console.error spy and a CSP violation recorder: neither may fire.
  const visit = (udid = 'udid-z') => {
    cy.visitAppRoute('/app/device/' + udid, {
      session: true,
      onBeforeLoad(win) {
        cy.spy(win.console, 'error').as('consoleError');
        win.__cspViolations = [];
        win.document.addEventListener('securitypolicyviolation', (e) => win.__cspViolations.push(e.violatedDirective));
      },
    });
    cy.wait('@getDevices');
  };
  const untick = () => cy.get('[data-cy=transformer-checkboxes] input[value=utid-1]').uncheck({ force: true });
  const noViolations = () => {
    cy.get('@consoleError').should('not.have.been.called');
    cy.window().its('__cspViolations').should('have.length', 0);
  };

  describe('confirm-on-leave (D-10, D-12)', function() {

    beforeEach(function() {
      visit();
      cy.get('[data-cy=transformer-checkboxes] input[type=checkbox]').should('be.checked');
    });

    it('Should ask first, focus Keep editing and stay on Esc and Cancel when the assignment is dirty', function() {
      untick();
      cy.get('[data-cy=transformers-dirty]').should('contain', 'Unsaved changes');
      cy.get('[data-cy=manage-transformers]').click();
      cy.get('#confirm-dialog .modal-title').should('contain.text', 'Unsaved Changes');
      cy.get('#confirm-dialog .modal-body').should('contain.text', 'You have unsaved changes. Leave anyway?');
      cy.get('#confirm-dialog [data-cy=confirm-ok]').should('contain.text', 'Leave without saving');
      cy.get('#confirm-dialog [data-cy=confirm-cancel]').should('contain.text', 'Keep editing');
      // Enter never discards: the focused button is Keep editing, not the destructive OK.
      cy.focused().should('have.class', 'confirm-cancel-btn');
      cy.focused().type('{esc}');
      cy.get('#confirm-dialog').should('not.exist');
      cy.hash().should('eq', '#/app/device/udid-z');

      cy.get('[data-cy=manage-transformers]').click();
      cy.get('#confirm-dialog').should('be.visible');
      cy.confirmCancel();
      cy.get('#confirm-dialog').should('not.exist');
      cy.hash().should('eq', '#/app/device/udid-z');
      // The unsaved ticks are still there.
      cy.get('[data-cy=transformers-dirty]').should('contain', 'Unsaved changes');
      noViolations();
    });

    it('Should leave only after Leave without saving', function() {
      untick();
      cy.get('[data-cy=manage-transformers]').click();
      cy.confirmOk();
      cy.hash().should('eq', '#/app/transformers');
      cy.get('@updateDevice.all').should('have.length', 0);
    });

    it('Should guard the breadcrumb and refuse a second leave while the dialog is open', function() {
      untick();
      // Two native clicks in the same tick: the second leave is refused, not a second dialog.
      cy.get('.breadcrumb a').contains('Devices').then(($a) => {
        $a[0].click();
        $a[0].click();
      });
      cy.get('#confirm-dialog').should('have.length', 1);
      cy.get('.modal.show').should('have.length', 1);
      cy.confirmCancel();
      cy.get('#confirm-dialog').should('not.exist');
      cy.hash().should('eq', '#/app/device/udid-z');
    });

    it('Should leave freely, without a dialog, when the assignment is clean', function() {
      cy.get('[data-cy=transformers-dirty]').should('have.text', '');
      cy.get('.breadcrumb a').contains('Devices').click();
      cy.hash().should('eq', '#/app/devices');
      cy.get('#confirm-dialog').should('not.exist');
      noViolations();
    });

  });

  describe('settings (event-drift)', function() {

    it('Should keep the "— No API key —" choice null and send exactly one PUT', function() {
      cy.intercept({ method: 'GET', pathname: API + '/apikey' }, {
        statusCode: 200,
        body: { success: true, response: [{ name: 'fixture-key-name-0001', hash: 'hash-aaaaaa-0001', alias: 'key-a' }] },
      }).as('getApikeys');
      cy.fixture('api/devices.json').then((devices) => {
        devices.response[0].keyhash = 'hash-aaaaaa-0001';
        cy.intercept(DEVICE, devices).as('getDevicesKeyed');
      });
      cy.visitAppRoute('/app/device/udid-z', { session: true });
      cy.wait('@getApikeys');
      cy.get('[data-cy=apikey-select]').should('have.value', 'hash-aaaaaa-0001');
      cy.get('[data-cy=apikey-missing]').should('not.exist');
      cy.get('[data-cy=apikey-select]').select('— No API key —');
      cy.wait('@updateDevice').its('request.body')
        .should('deep.equal', { changes: { udid: 'udid-z', keyhash: null } });
      cy.get('[data-cy=device-detail-content] .alert-success').should('contain', 'API key saved.');
      cy.get('@updateDevice.all').should('have.length', 1);
    });

    it('Should restore the stored value and show the error when a setting write is refused', function() {
      cy.intercept({ method: 'PUT', pathname: API + '/device' }, { statusCode: 403, body: { success: false, message: 'refused (stub)' } }).as('updateDevice');
      visit();
      cy.get('[data-cy=category-select]').should('have.value', 'green').select('blue');
      cy.wait('@updateDevice');
      cy.get('[data-cy=device-detail-content] .alert-danger').should('contain', 'refused (stub)');
      cy.get('[data-cy=category-select]').should('have.value', 'green');
    });

    it('Should save an icon choice once and tags only from Save', function() {
      visit();
      cy.get('[data-cy=device-icon-toggle]').click();
      cy.get('[data-cy=device-icon-picker] [role=option]').should('have.length', 73);
      cy.get('[data-cy=device-icon-picker] [role=option]').eq(4).click();
      cy.wait('@updateDevice').its('request.body')
        .should('deep.equal', { changes: { udid: 'udid-z', icon: 5 } });
      cy.get('@updateDevice.all').should('have.length', 1);
      // Typing a tag sends nothing until Save.
      cy.get('#device-tags').type('lab{enter}');
      cy.get('@updateDevice.all').should('have.length', 1);
      cy.get('[data-cy=tags-save]').should('be.enabled');
    });

  });

  describe('Build History (DEV-03)', function() {

    it('Should open the single shared build-log dialog from View and render no inline log card', function() {
      cy.intercept(
        { method: 'GET', pathname: API + '/logs/build/build-1' },
        { statusCode: 200, body: { success: true, response: { contents: 'FULL LOG build-1' } } }
      ).as('getBuildDetail');
      visit();
      cy.get('[data-cy=card-device-logs]').should('not.exist');
      cy.get('[data-cy=card-build-history] [data-cy=build-open-log]').should('have.length', 1).click();
      cy.wait('@getBuildDetail');
      cy.get('.modal.show').should('have.length', 1);
      cy.get('[data-cy=full-build-log]').should('have.length', 1).and('contain', 'FULL LOG build-1');
      cy.get('@getBuildDetail.all').should('have.length', 1);
      cy.get('[data-cy=build-log-close]').click();
      cy.get('.modal.show').should('not.exist');
      noViolations();
    });

  });

  describe('Environment editor and Create & Assign', function() {

    const stored = { udid: 'udid-z', alias: 'zephyr-01', environment: { ssid: 'lab-net', interval: 300 } };

    it('Should load the stored values, validate the JSON and require a second click to clear', function() {
      cy.intercept({ method: 'POST', pathname: API + '/device' }, stored).as('getDeviceDetail');
      visit();
      cy.get('[data-cy=env-edit]').click();
      cy.wait('@getDeviceDetail');
      cy.get('[data-cy=env-draft]').should('have.value', JSON.stringify(stored.environment, null, 2));
      cy.get('[data-cy=env-draft]').clear().type('not json', { parseSpecialCharSequences: false });
      cy.get('[data-cy=env-error]').should('be.visible');
      cy.get('[data-cy=env-save]').should('be.disabled');
      cy.get('[data-cy=env-draft]').clear().type('{}', { parseSpecialCharSequences: false });
      cy.get('[data-cy=env-error]').should('not.exist');
      cy.get('[data-cy=env-save]').should('contain', 'Save').click();
      cy.get('[data-cy=env-confirm-clear]').should('contain', '2 variable(s) will be removed');
      cy.get('@updateDevice.all').should('have.length', 0);
      cy.get('[data-cy=env-save]').should('contain', 'Confirm clear').click();
      cy.wait('@updateDevice').its('request.body')
        .should('deep.equal', { changes: { udid: 'udid-z', environment: {} } });
    });

    it('Should never open the editor when the stored environment cannot be read', function() {
      cy.intercept({ method: 'POST', pathname: API + '/device' }, { statusCode: 500, body: { success: false } }).as('getDeviceDetail');
      visit();
      cy.get('[data-cy=env-edit]').click();
      cy.wait('@getDeviceDetail');
      cy.get('[data-cy=device-detail-content] .alert-danger').should('contain', 'Could not load the stored environment.');
      cy.get('[data-cy=env-draft]').should('not.exist');
    });

    it('Should show the in-modal copy for a blank and a duplicate transformer name', function() {
      visit();
      cy.contains('[data-cy=card-transformers] button', 'Create & Assign').click();
      cy.get('#device-transformer-modal').should('be.visible');
      // Blank name first.
      cy.get('[data-cy=device-transformer-ok]').click();
      cy.get('#device-transformer-modal .alert-danger').should('contain', 'Enter a transformer name.');
      // Duplicate name. createTransformer reads transformerForm.alias synchronously on @ok; the CI
      // oracle (job 938) screenshotted the Name input EMPTY with the blank-name alert still up at
      // submit — the typed value had not landed in the input (and so not in the model) when the
      // click fired, so the duplicate branch was skipped and 'Enter a transformer name.' persisted.
      // Assert the value actually stuck before clicking OK (re-typing if a re-render dropped it) so
      // the handler can never see an empty alias. (Store timing is not the cause: the Create & Assign
      // button only renders once this.device is set, which loadDevice gates on fetchTransformers.)
      const typeAlias = (attempt = 0) => {
        cy.get('#device-transformer-name').should('be.visible').clear().type('passthrough');
        cy.get('#device-transformer-name').invoke('val').then((v) => {
          if (v !== 'passthrough' && attempt < 3) typeAlias(attempt + 1);
        });
      };
      typeAlias();
      cy.get('#device-transformer-name').should('have.value', 'passthrough');
      cy.get('[data-cy=device-transformer-ok]').click();
      cy.get('#device-transformer-modal .alert-danger').should('contain', 'A transformer with this name already exists.');
      cy.get('[data-cy=device-transformer-cancel]').click();
      cy.get('#device-transformer-modal').should('not.exist');
      cy.get('@updateDevice.all').should('have.length', 0);
    });

  });

  describe('Create & Assign success', function() {

    it('Should create the transformer, assign it from the stored list and keep the unsaved ticks', function() {
      visit();
      untick();
      cy.get('[data-cy=transformers-dirty]').should('contain', 'Unsaved changes');
      cy.contains('[data-cy=card-transformers] button', 'Create & Assign').click();
      cy.get('#device-transformer-name').type('battery');
      cy.get('[data-cy=device-transformer-ok]').click();
      cy.wait('@postProfile');
      cy.wait('@updateDevice').its('request.body').then((body) => {
        // Assigned from the STORED list (utid-1) plus the new one: the unticked draft is not written.
        expect(body.changes.udid).to.equal('udid-z');
        expect(body.changes.transformers).to.have.length(2);
        expect(body.changes.transformers).to.include('utid-1');
      });
      cy.get('#device-transformer-modal').should('not.exist');
      cy.get('[data-cy=device-detail-content] .alert-success').should('contain', 'Transformer created and assigned.');
      cy.get('@updateDevice.all').should('have.length', 1);
    });

  });

  describe('render states', function() {

    it('Should show "Device not found." with a Back to Devices button for an unknown udid', function() {
      visit('udid-unknown');
      cy.get('.alert-warning').should('contain', 'Device not found.');
      cy.contains('a.btn', 'Back to Devices').should('have.attr', 'href').and('include', '/app/devices');
    });

    it('Should show the loading spinner while the device list is in flight', function() {
      cy.intercept(DEVICE, (req) => req.reply({ delay: 1500, fixture: 'api/devices.json' })).as('getDevices');
      cy.visitAppRoute('/app/device/udid-z', { session: true });
      cy.contains('Loading device...').should('be.visible');
      cy.wait('@getDevices');
      cy.get('.page-title').should('contain', 'zephyr-01');
    });

  });

});
