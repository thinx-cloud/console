// Header + Notifications contract (AUTH-05, D3-10; 03-09). Runs only through the Vue 3 oracle
// (vue/next/scripts/run-oracle.sh) against the real /app Layout, which mounts the real Header,
// Notifications and BuildLogDialog. Every request goes to cy.stubThinxApi() or a bespoke
// cy.intercept registered after it, so nothing reaches a real API host. The fail-on-[Vue warn]
// hook from the shared support runs after each test, so any Vue warning fails the spec.
//
// Selectors are data-cy hooks, ids and the frozen component classes only.

const API = '/api/v2';

// The pinia profile store state, reached through the mounted app. Used to drive a reactive profile
// change (a Profile save / impersonation start) without a Header remount, exactly as those flows do.
function profileState(win) {
  return win.document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value.profile;
}

// A build-log list of `count` items the store normalizer accepts, newest first.
function manyBuilds(count) {
  const response = [];
  for (let i = 0; i < count; i += 1) {
    response.push({
      _id: 'build-' + i,
      build_id: 'build-' + i,
      name: 'build-' + i,
      state: 'completed',
      log: [{
        build_id: 'build-' + i,
        udid: 'udid-' + i,
        alias: 'build-' + i,
        state: 'completed',
        last_update: new Date(Date.UTC(2026, 8, 18, 9, 30) - i * 60000).toISOString(),
        log: [],
      }],
    });
  }
  return { success: true, response };
}

describe('Header + Notifications (Vue 3)', function() {

  beforeEach(function() {
    cy.viewport(1536, 754);
  });

  describe('Profile fetch cardinality and reactivity (AUTH-05, SC3, Pitfall 7)', function() {

    it('Should fetch the profile EXACTLY ONCE per Layout mount and not refetch across /app navigation', function() {
      cy.stubThinxApi();
      cy.visitApp('/#/app/dashboard', { session: true });
      cy.get('[data-cy=settings-dropdown]').should('exist');
      cy.get('@getProfile.all').should('have.length', 1);

      // Navigate between two /app/* routes: the Layout (and so the Header) stays mounted, so no
      // second GET /profile fires.
      cy.get('[data-cy=nav-devices]').click();
      cy.location('hash').should('eq', '#/app/devices');
      cy.get('@getProfile.all').should('have.length', 1);

      cy.get('[data-cy=nav-repositories]').click();
      cy.location('hash').should('eq', '#/app/repositories');
      cy.get('@getProfile.all').should('have.length', 1);
    });

    it('Should show the name/avatar reactively and update on a profile change WITHOUT a remount/refetch', function() {
      cy.stubThinxApi();
      // The real API returns first_name/last_name at the profile top level (the default fixture only
      // nests them under info); the Header reads them top-level, as Vue 2 did.
      cy.intercept({ method: 'GET', pathname: `${API}/profile` }, {
        statusCode: 200,
        body: { success: true, response: { owner: 'o', username: 'u', admin: false, first_name: 'Ada', last_name: 'Lovelace', avatar: '' } },
      }).as('profileNamed');
      cy.visitApp('/#/app/dashboard', { session: true });

      cy.get('.avatar-toggle').should('contain.text', 'Ada Lovelace');
      cy.get('@profileNamed.all').should('have.length', 1);

      // A Profile save / impersonation start writes the store; the Header re-renders reactively with
      // no new GET /profile (it is not remounted).
      cy.window().then((win) => {
        profileState(win).profile = { owner: 'o', username: 'u', admin: false, first_name: 'Grace', last_name: 'Hopper', avatar: '' };
      });
      cy.get('.avatar-toggle').should('contain.text', 'Grace Hopper');
      cy.get('@profileNamed.all').should('have.length', 1);
    });

    it('Should swallow a failed profile fetch, keeping the empty name and no uncaught error', function() {
      cy.stubThinxApi();
      cy.intercept({ method: 'GET', pathname: `${API}/profile` }, { forceNetworkError: true }).as('profileFail');
      cy.visitApp('/#/app/dashboard', { session: true });

      // The Header still renders; the name span is empty (the fetch rejection was swallowed).
      cy.get('[data-cy=settings-dropdown]').should('exist');
      cy.get('.avatar-toggle .text-white').invoke('text').then((text) => {
        expect(text.trim(), 'the name stays empty after a failed fetch').to.equal('');
      });
      // The badge is hidden at 0 recent builds.
      cy.get('.avatar-toggle .circle.bg-danger').should('not.exist');
    });

  });

  describe('Notifications recent builds (AUTH-05, D3-10)', function() {

    it('Should cap the body at 10 recent-build rows and show the red count badge for 15 builds', function() {
      cy.stubThinxApi();
      cy.intercept({ method: 'GET', pathname: `${API}/logs/build` }, manyBuilds(15)).as('manyBuilds');
      cy.visitApp('/#/app/dashboard', { session: true });

      // The badge is shown (count > 0) on the toggle, without opening the dropdown.
      cy.get('.avatar-toggle .circle.bg-danger').should('be.visible');

      cy.get('.avatar-toggle .nav-link').first().click();
      cy.get('[data-cy=recent-build]').should('have.length', 10);
    });

    it('Should show "Loading..." before the build log resolves', function() {
      cy.stubThinxApi();
      cy.intercept({ method: 'GET', pathname: `${API}/logs/build` }, (req) => {
        req.reply({ delay: 4000, body: manyBuilds(2) });
      }).as('slowBuilds');
      cy.visitApp('/#/app/dashboard', { session: true });

      cy.get('.avatar-toggle .nav-link').first().click();
      cy.contains('.notifications', 'Loading...').should('be.visible');
    });

    it('Should show the muted "No recent builds." line and hide the badge for an empty build list', function() {
      cy.stubThinxApi();
      cy.intercept({ method: 'GET', pathname: `${API}/logs/build` }, { success: true, response: [] }).as('noBuilds');
      cy.visitApp('/#/app/dashboard', { session: true });

      cy.get('.avatar-toggle .circle.bg-danger').should('not.exist');
      cy.get('.avatar-toggle .nav-link').first().click();
      cy.get('[data-cy=recent-build]').should('have.length', 0);
      cy.contains('.notifications', 'No recent builds.').should('be.visible');
    });

    it('Should open BuildLogDialog when a recent-build row is clicked', function() {
      cy.stubThinxApi();
      cy.intercept({ method: 'GET', pathname: `${API}/logs/build` }, manyBuilds(3)).as('builds');
      cy.intercept({ method: 'GET', pathname: new RegExp(`${API}/logs/build/.+`) }, {
        statusCode: 200,
        body: { success: true, response: { contents: 'compiling...\nbuild ok' } },
      }).as('buildDetail');
      cy.visitApp('/#/app/dashboard', { session: true });

      cy.get('.avatar-toggle .nav-link').first().click();
      cy.get('[data-cy=recent-build]').should('have.length.greaterThan', 0).first().click();
      cy.get('.modal').should('be.visible');
      cy.get('.modal-title').should('contain.text', 'Build Log');
    });

  });

  describe('Settings dropdown hooks anchored to the toggle (AUTH-05, Pitfall 9)', function() {

    beforeEach(function() {
      cy.stubThinxApi();
      cy.visitApp('/#/app/dashboard', { session: true });
      cy.get('[data-cy=settings-dropdown]').should('exist');
    });

    it('Should resolve settings-dropdown/header-profile as descendants of the wrapper (not teleported)', function() {
      cy.get('[data-cy=settings-dropdown] .settings-dropdown-toggle').should('exist').click();
      // The menu renders inside the dropdown wrapper, so the frozen profile.spec descendant selectors
      // resolve (the menu is not teleported out of the wrapper).
      cy.get('[data-cy=settings-dropdown] [data-cy=header-profile]')
        .should('be.visible')
        .and('have.attr', 'href', '#/app/profile')
        .and('contain.text', 'My Profile');
    });

  });

});
