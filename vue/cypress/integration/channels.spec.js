// Mesh Channels (MGMT-05, Phase 5 tracer). Mesh Channels had no Vue 2 oracle, so this is an own
// Vue 3 spec run through vue/next/scripts/run-oracle.sh. It uses the frozen support layer only
// (cy.stubThinxApi, cy.visitAppRoute); GET/PUT/DELETE /api/v2/mesh are bespoke intercepts
// registered after stubThinxApi so they outrank its catch-all.
// Wire shapes (store/channels.js): GET /mesh answers { success, response: [{ mesh_id, alias }] };
// create is PUT { mesh_id, alias }; delete is DELETE { mesh_ids }.
const MESH = '/api/v2/mesh';
const ok = (response) => ({ statusCode: 200, body: { success: true, response } });

const TWO = [
  { mesh_id: 'living-room', alias: 'Living Room Sensors' },
  { mesh_id: 'garage', alias: 'Garage' },
];

describe('Mesh Channels (Vue 3)', function() {

  beforeEach(function() {
    cy.viewport(1536, 754);
    cy.stubThinxApi();
  });

  describe('once loaded', function() {

    beforeEach(function() {
      cy.intercept({ method: 'GET', pathname: MESH }, ok(TWO)).as('getMesh');
      cy.intercept({ method: 'PUT', pathname: MESH }, ok('mesh_created')).as('createMesh');
      cy.intercept({ method: 'DELETE', pathname: MESH }, ok('mesh_deleted')).as('deleteMesh');
      cy.visitAppRoute('/app/channels', { session: true });
      cy.wait('@getMesh');
    });

    it('Should render the frame and the List table with the loaded channels (MGMT-05)', function() {
      cy.get('.breadcrumb').should('contain', 'Settings');
      cy.get('.page-title').should('contain', 'Settings - Mesh Channels');
      cy.contains('p', 'Mesh channels allow groups of devices to communicate with each other.').should('exist');
      cy.get('table[data-cy=channels-table]').should('have.class', 'table-striped');
      cy.get('[data-cy=channels-table] thead th').then(($th) => {
        expect($th.map((i, el) => el.textContent.trim()).get()).to.deep.equal(['', 'alias', 'mesh_id']);
      });
      cy.get('[data-cy=channels-table] tbody tr').should('have.length', 2);
      cy.get('[data-cy=channels-table] tbody tr').first().should('contain', 'Living Room Sensors').and('contain', 'living-room');
      cy.get('[data-cy=channel-delete]').should('be.disabled').and('contain', 'Delete (0)');
    });

    it('Should create a channel with the entered alias and reload the list (MGMT-05)', function() {
      cy.get('[data-cy=channel-add]').click();
      cy.get('#create-channel-modal').should('be.visible');
      cy.get('[data-cy=channel-create-mesh-id]').type('  living-room  ');
      cy.get('[data-cy=channel-create-alias]').type('Living Room Sensors');
      cy.contains('#create-channel-modal button', 'Create').click();

      cy.wait('@createMesh').its('request.body').should('deep.equal', { mesh_id: 'living-room', alias: 'Living Room Sensors' });
      cy.wait('@getMesh');
      cy.get('#create-channel-modal').should('not.exist');
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should default the alias to the trimmed channel id when it is blank (MGMT-05)', function() {
      cy.get('[data-cy=channel-add]').click();
      cy.get('[data-cy=channel-create-mesh-id]').type('  kitchen  ');
      cy.contains('#create-channel-modal button', 'Create').click();

      cy.wait('@createMesh').its('request.body').should('deep.equal', { mesh_id: 'kitchen', alias: 'kitchen' });
      cy.get('#create-channel-modal').should('not.exist');
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should delete the selected channel by mesh_id and show the refreshed list (MGMT-05)', function() {
      // The store re-reads GET /mesh after the delete; serve the shortened list from then on.
      cy.intercept({ method: 'GET', pathname: MESH }, ok([TWO[1]])).as('getMeshAfterDelete');

      cy.get('#checkbox0').check({ force: true });
      cy.get('[data-cy=channel-delete]').should('be.enabled').and('contain', 'Delete (1)');
      cy.get('[data-cy=channel-delete]').click();

      cy.wait('@deleteMesh').its('request.body').should('deep.equal', { mesh_ids: ['living-room'] });
      cy.wait('@getMeshAfterDelete');
      cy.get('[data-cy=channels-table] tbody tr').should('have.length', 1);
      cy.get('[data-cy=channels-table] tbody tr').should('contain', 'Garage');
      // The selection resets after the delete attempt.
      cy.get('[data-cy=channel-delete]').should('be.disabled').and('contain', 'Delete (0)');
      cy.get('@unstubbed.all').should('have.length', 0);
    });


    it('Should send nothing for a blank or whitespace-only channel id and keep the modal open (MGMT-05)', function() {
      cy.get('[data-cy=channel-add]').click();
      cy.get('#create-channel-modal').should('be.visible');
      cy.contains('#create-channel-modal button', 'Create').click();
      cy.get('[data-cy=channel-create-mesh-id]').type('   ');
      cy.get('[data-cy=channel-create-alias]').type('Orphan alias');
      cy.contains('#create-channel-modal button', 'Create').click();

      cy.get('#create-channel-modal').should('be.visible');
      cy.get('@createMesh.all').should('have.length', 0);
      cy.get('[data-cy=channels-error]').should('not.exist');
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should delete two selected channels by their mesh_ids with select-all (MGMT-05)', function() {
      cy.get('#checkboxX').check({ force: true });
      cy.get('[data-cy=channel-delete]').should('contain', 'Delete (2)');
      cy.get('[data-cy=channel-delete]').click();

      cy.wait('@deleteMesh').its('request.body').should('deep.equal', { mesh_ids: ['living-room', 'garage'] });
      cy.get('[data-cy=channel-delete]').should('be.disabled').and('contain', 'Delete (0)');
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should show the create failure in the dismissible page alert and keep the modal open (MGMT-05)', function() {
      cy.intercept({ method: 'PUT', pathname: MESH }, { statusCode: 400, body: { success: false, response: 'mesh_exists' } }).as('createMeshRefused');
      cy.get('[data-cy=channel-add]').click();
      cy.get('[data-cy=channel-create-mesh-id]').type('living-room');
      cy.contains('#create-channel-modal button', 'Create').click();

      cy.wait('@createMeshRefused').its('request.body').should('deep.equal', { mesh_id: 'living-room', alias: 'living-room' });
      cy.get('[data-cy=channels-error]').should('contain', 'Failed to create mesh channel.');
      cy.get('#create-channel-modal').should('be.visible');
      // The alert sits behind the open modal's backdrop; dispatch the click straight to the close control.
      cy.get('[data-cy=channels-error] .btn-close').click({ force: true });
      cy.get('[data-cy=channels-error]').should('not.exist');
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should show the delete failure and reset the selection (MGMT-05)', function() {
      cy.intercept({ method: 'DELETE', pathname: MESH }, { statusCode: 500, body: { success: false, response: 'delete_failed' } }).as('deleteMeshRefused');
      cy.get('#checkbox1').check({ force: true });
      cy.get('[data-cy=channel-delete]').click();

      cy.wait('@deleteMeshRefused').its('request.body').should('deep.equal', { mesh_ids: ['garage'] });
      cy.get('[data-cy=channels-error]').should('contain', 'Failed to delete mesh channels.');
      cy.get('[data-cy=channel-delete]').should('be.disabled').and('contain', 'Delete (0)');
      cy.get('[data-cy=channels-table] tbody tr').should('have.length', 2);
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should reload into the load error when the delete is stored but the follow-up read fails (MGMT-05)', function() {
      // A network failure on the re-read after a stored delete: the store resolves refreshed: false,
      // and the page reloads, so it shows the load error and no stale rows (audit W2).
      cy.intercept({ method: 'GET', pathname: MESH }, { forceNetworkError: true }).as('getMeshDown');
      cy.get('#checkbox0').check({ force: true });
      cy.get('[data-cy=channel-delete]').click();

      cy.wait('@deleteMesh').its('request.body').should('deep.equal', { mesh_ids: ['living-room'] });
      cy.get('[data-cy=channels-load-error]').should('contain', 'Could not load mesh channels. Refresh to retry.');
      cy.get('[data-cy=channels-table]').should('not.exist');
      cy.get('[data-cy=channel-delete]').should('be.disabled').and('contain', 'Delete (0)');
    });

    it('Should render hostile channel strings as inert text (T-05-01)', function() {
      const hostile = '<img src=x onerror="window.__pwned=1">';
      cy.intercept({ method: 'GET', pathname: MESH }, ok([{ mesh_id: hostile, alias: '{"toString":1}' }])).as('getMeshHostile');
      cy.reload();
      cy.wait('@getMeshHostile');
      cy.get('[data-cy=channels-table] tbody tr').should('have.length', 1);
      cy.get('[data-cy=channels-table] tbody tr').should('contain.text', hostile).and('contain.text', '{"toString":1}');
      cy.get('[data-cy=channels-table] tbody img').should('not.exist');
      cy.window().its('__pwned').should('be.undefined');
    });

  });

  describe('when the list cannot be loaded', function() {

    it('Should show the load error and render no table (MGMT-05)', function() {
      cy.intercept({ method: 'GET', pathname: MESH }, { forceNetworkError: true }).as('getMeshDown');
      cy.visitAppRoute('/app/channels', { session: true });
      cy.wait('@getMeshDown');

      cy.get('[data-cy=channels-load-error]').should('contain', 'Could not load mesh channels. Refresh to retry.');
      cy.get('[data-cy=channels-table]').should('not.exist');
      cy.get('[data-cy=channel-delete]').should('be.disabled').and('contain', 'Delete (0)');
      // The header reads the profile once; the failed mesh read is the only other page request.
      cy.get('@getProfile.all').should('have.length', 1);
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should show an empty table, not the load error, when the server refuses the read (MGMT-05)', function() {
      cy.intercept({ method: 'GET', pathname: MESH }, { statusCode: 500, body: { success: false, response: 'mesh_failed' } }).as('getMeshRefused');
      cy.visitAppRoute('/app/channels', { session: true });
      cy.wait('@getMeshRefused');

      cy.get('[data-cy=channels-table] tbody tr').should('have.length', 0);
      cy.get('[data-cy=channels-load-error]').should('not.exist');
    });

  });

});
