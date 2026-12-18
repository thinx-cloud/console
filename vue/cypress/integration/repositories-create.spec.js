// Repositories create/delete flow (MGMT-02, Phase 5). The shared repositories.spec.js (Vue 2 oracle)
// covers the list, the platform bullets and the load error; it has no create path, so this is an own
// Vue 3 spec run through vue/next/scripts/run-oracle.sh. It uses the frozen support layer only
// (cy.stubThinxApi, cy.visitAppRoute); GET/PUT/DELETE /api/v2/source are bespoke intercepts
// registered after stubThinxApi so they outrank its catch-all.
// Wire shapes (stores/repositories.js): GET answers { success, response: [{ id, alias, url, branch,
// platform }] }; create is PUT <JSON payload>; delete is DELETE { source_ids }. Every url, alias and
// token below is a synthetic fixture, never a real credential.
const SOURCE = '/api/v2/source';
const ok = (response) => ({ statusCode: 200, body: { success: true, response } });

const TWO = [
  { id: 'source-one-0001', alias: 'esp-arduino', url: 'https://git.example.test/firmware/esp-arduino.git', branch: 'origin/master', platform: 'arduino:esp8266' },
  { id: 'source-two-0002', alias: 'pio-sensor', url: 'https://git.example.test/firmware/pio-sensor.git', branch: 'origin/main', platform: 'platformio' },
];

describe('Repositories create and delete (Vue 3)', function() {

  beforeEach(function() {
    cy.viewport(1536, 754);
    cy.stubThinxApi();
  });

  describe('once loaded', function() {

    beforeEach(function() {
      cy.intercept({ method: 'GET', pathname: SOURCE }, ok(TWO)).as('getSource');
      cy.intercept({ method: 'PUT', pathname: SOURCE }, ok('source_added')).as('createSource');
      cy.intercept({ method: 'DELETE', pathname: SOURCE }, ok('source_deleted')).as('deleteSources');
      cy.visitAppRoute('/app/repositories', { session: true });
      cy.wait('@getSource');
    });

    const openCreate = () => {
      cy.get('[data-cy=repo-add]').click();
      cy.get('#create-repo-modal').should('be.visible');
    };
    const submit = () => cy.contains('#create-repo-modal button', 'Add').click();

    it('Should render the frame, the columns and no device-count column (MGMT-02)', function() {
      cy.get('.breadcrumb').should('contain', 'Management');
      cy.get('.page-title').should('contain', 'Management - Repositories');
      cy.get('[data-cy=repos-table] thead th').then(($th) => {
        const labels = $th.map((i, el) => el.textContent.trim()).get();
        expect(labels).to.deep.equal(['', 'alias', 'branch', 'platform']);
        expect(labels.join(' ').toLowerCase()).not.to.contain('device');
      });
      cy.get('[data-cy=repos-table] tbody tr').should('have.length', 2);
      cy.get('[data-cy=repo-delete]').should('be.disabled').and('contain', 'Delete (0)');
    });

    it('Should derive the alias from the typed URL on every change (MGMT-02)', function() {
      openCreate();
      cy.get('[data-cy=repo-create-url]').type('https://git.example.test/firmware/new-repo.git');
      cy.get('[data-cy=repo-create-alias]').should('have.value', 'new-repo');
      // A URL without .git keeps the whole last segment.
      cy.get('[data-cy=repo-create-url]').clear().type('https://git.example.test/firmware/other-repo');
      cy.get('[data-cy=repo-create-alias]').should('have.value', 'other-repo');
      // The alias is overwritten on each change while the URL still matches, exactly as Vue 2.
      cy.get('[data-cy=repo-create-alias]').clear().type('hand-typed');
      cy.get('[data-cy=repo-create-url]').type('x');
      cy.get('[data-cy=repo-create-alias]').should('have.value', 'other-repox');
      // The alias follows the LAST keystroke, not the one before it (the event-drift trap).
      cy.get('[data-cy=repo-create-url]').type('{backspace}{backspace}');
      cy.get('[data-cy=repo-create-alias]').should('have.value', 'other-repo'.slice(0, -1));
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should send the full payload, reset the form and reload the list (MGMT-02)', function() {
      openCreate();
      cy.get('[data-cy=repo-create-branch]').should('have.value', 'origin/master');
      cy.get('[data-cy=repo-create-url]').type('  https://git.example.test/firmware/new-repo.git');
      // Vue 2 parity: the alias regex runs on the untrimmed URL, so trailing blanks would end up in the
      // alias; only a leading blank is typed here. The payload still trims the URL.
      cy.get('[data-cy=repo-create-branch]').clear().type('origin/develop');
      cy.get('[data-cy=repo-create-private]').check({ force: true });
      cy.get('[data-cy=repo-create-circle-token]').type('  fixture-circle-token  ');
      cy.get('[data-cy=repo-create-secret]').type('  fixture-git-secret  ');
      submit();

      cy.wait('@createSource').its('request.body').should('deep.equal', {
        url: 'https://git.example.test/firmware/new-repo.git',
        alias: 'new-repo',
        branch: 'origin/develop',
        is_private: true,
        circleToken: 'fixture-circle-token',
        secret: 'fixture-git-secret',
      });
      cy.wait('@getSource');
      cy.get('#create-repo-modal').should('not.exist');

      // The form was reset: branch is back to the default, nothing else is carried over.
      openCreate();
      cy.get('[data-cy=repo-create-url]').should('have.value', '');
      cy.get('[data-cy=repo-create-alias]').should('have.value', '');
      cy.get('[data-cy=repo-create-branch]').should('have.value', 'origin/master');
      cy.get('[data-cy=repo-create-private]').should('not.be.checked');
      cy.get('[data-cy=repo-create-circle-token]').should('have.value', '');
      cy.get('[data-cy=repo-create-secret]').should('have.value', '');
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should default a blank branch to origin/master and omit blank tokens (MGMT-02)', function() {
      openCreate();
      cy.get('[data-cy=repo-create-url]').type('https://git.example.test/firmware/new-repo.git');
      cy.get('[data-cy=repo-create-branch]').clear().type('   ');
      cy.get('[data-cy=repo-create-circle-token]').type('   ');
      cy.get('[data-cy=repo-create-secret]').type('   ');
      submit();

      cy.wait('@createSource').its('request.body').should('deep.equal', {
        url: 'https://git.example.test/firmware/new-repo.git',
        alias: 'new-repo',
        branch: 'origin/master',
        is_private: false,
      });
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should refuse a duplicate alias without sending anything (MGMT-02)', function() {
      openCreate();
      cy.get('[data-cy=repo-create-url]').type('https://git.example.test/other/pio-sensor.git');
      cy.get('[data-cy=repo-create-alias]').should('have.value', 'pio-sensor');
      // The comparison is on the trimmed alias.
      cy.get('[data-cy=repo-create-alias]').type('  ');
      submit();

      cy.get('[data-cy=repositories-error]').should('contain', 'A repository with this alias already exists.');
      cy.get('#create-repo-modal').should('be.visible').and('contain', 'A repository with this alias already exists.');
      cy.get('@createSource.all').should('have.length', 0);
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should send nothing for a blank URL or alias and keep the modal open (MGMT-02)', function() {
      openCreate();
      submit();
      cy.get('[data-cy=repo-create-url]').type('   ');
      cy.get('[data-cy=repo-create-alias]').type('some-alias');
      submit();

      cy.get('#create-repo-modal').should('be.visible');
      cy.get('@createSource.all').should('have.length', 0);
      cy.get('[data-cy=repositories-error]').should('not.exist');
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should keep the modal open and show the failure message when the create is refused (MGMT-02)', function() {
      cy.intercept({ method: 'PUT', pathname: SOURCE }, { statusCode: 400, body: { success: false, response: 'source_failed' } }).as('createSourceRefused');
      openCreate();
      cy.get('[data-cy=repo-create-url]').type('https://git.example.test/firmware/new-repo.git');
      submit();

      cy.wait('@createSourceRefused');
      cy.get('[data-cy=repositories-error]').should('contain', 'Failed to add repository.');
      cy.get('#create-repo-modal').should('be.visible');
      // The values stay for a retry.
      cy.get('[data-cy=repo-create-alias]').should('have.value', 'new-repo');
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should say the add may still finish when the proxy times out (no blind retry)', function() {
      cy.intercept({ method: 'PUT', pathname: SOURCE }, { statusCode: 504, body: 'Gateway Timeout' }).as('createSourceTimedOut');
      openCreate();
      cy.get('[data-cy=repo-create-url]').type('https://git.example.test/firmware/new-repo.git');
      submit();

      cy.wait('@createSourceTimedOut');
      cy.get('[data-cy=repositories-error]').should('contain', 'The server is still adding this repository');
      cy.get('[data-cy=repositories-error]').should('not.contain', 'Failed to add repository.');
      cy.get('#create-repo-modal').should('be.visible');
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should delete the selected repository by its id and show the refreshed list (MGMT-02)', function() {
      // The store re-reads GET /source after the delete; serve the shortened list from then on.
      cy.intercept({ method: 'GET', pathname: SOURCE }, ok([TWO[1]])).as('getSourceAfterDelete');

      cy.get('#checkbox0').check({ force: true });
      cy.get('[data-cy=repo-delete]').should('be.enabled').and('contain', 'Delete (1)');
      cy.get('[data-cy=repo-delete]').click();

      cy.wait('@deleteSources').its('request.body').should('deep.equal', { source_ids: ['source-one-0001'] });
      cy.wait('@getSourceAfterDelete');
      cy.get('[data-cy=repos-table] tbody tr').should('have.length', 1);
      cy.get('[data-cy=repos-table] tbody tr').should('contain', 'pio-sensor');
      cy.get('[data-cy=repo-delete]').should('be.disabled').and('contain', 'Delete (0)');
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should show the delete failure and reset the selection (MGMT-02)', function() {
      cy.intercept({ method: 'DELETE', pathname: SOURCE }, { statusCode: 500, body: { success: false, response: 'delete_failed' } }).as('deleteSourcesRefused');
      cy.get('#checkboxX').check({ force: true });
      cy.get('[data-cy=repo-delete]').should('contain', 'Delete (2)').click();

      cy.wait('@deleteSourcesRefused').its('request.body').should('deep.equal', { source_ids: ['source-one-0001', 'source-two-0002'] });
      cy.get('[data-cy=repositories-error]').should('contain', 'Failed to delete repositories.');
      cy.get('[data-cy=repo-delete]').should('be.disabled').and('contain', 'Delete (0)');
      cy.get('[data-cy=repos-table] tbody tr').should('have.length', 2);
      cy.get('@unstubbed.all').should('have.length', 0);
    });

    it('Should render hostile alias, url and platform strings as inert text (T-05-08)', function() {
      const hostile = '<img src=x onerror="window.__pwned=1">';
      cy.intercept({ method: 'GET', pathname: SOURCE }, ok([
        { id: 'source-hostile-0003', alias: hostile, url: 'https://git.example.test/x.git', branch: 'origin/master', platform: hostile },
      ])).as('getSourceHostile');
      cy.reload();
      cy.wait('@getSourceHostile');

      cy.get('[data-cy=repos-table] tbody tr').should('have.length', 1);
      cy.get('[data-cy=repos-table] tbody tr').should('contain.text', hostile);
      cy.get('[data-cy=repos-table] tbody img').should('not.exist');
      // The platform column never reflects the raw string: it maps to the fixed unknown bullet.
      cy.get('[data-cy=repos-table] .platform-bullet').should('have.class', 'platform-unknown').and('have.text', 'unknown');
      cy.get('[data-cy=repos-table] .platform-bullet').invoke('attr', 'class').should('not.contain', 'img');
      cy.window().its('__pwned').should('be.undefined');
    });

  });

  describe('when the list cannot be loaded', function() {

    it('Should show the load error, render no table and keep Delete disabled (MGMT-02)', function() {
      cy.intercept({ method: 'GET', pathname: SOURCE }, { forceNetworkError: true }).as('getSourceDown');
      cy.visitAppRoute('/app/repositories', { session: true });
      cy.wait('@getSourceDown');

      cy.get('[data-cy=repositories-load-error]').should('contain', 'Could not load repositories. Refresh to retry.');
      cy.get('[data-cy=repos-table]').should('not.exist');
      cy.get('[data-cy=repo-delete]').should('be.disabled').and('contain', 'Delete (0)');
      cy.get('@unstubbed.all').should('have.length', 0);
    });

  });

});
