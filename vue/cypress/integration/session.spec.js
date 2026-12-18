// Vue 3 session / boot contract (AUTH-02, AUTH-03; 03-03). Runs only through the Vue 3 oracle
// (vue/next/scripts/run-oracle.sh); there is no Vue 2 counterpart. Every request goes to
// cy.stubThinxApi() or an intercept registered here, so nothing reaches a real API host.
//
// This spec proves the BOOT, not the pages: request order, redirects, memory-only tokens, the
// admin guard and the identity-switch profile reset. Since Phase 3 the public pages (Login,
// OAuthReturn, Error/catch-all) and the /app shell are REAL, so those routes are asserted via a
// real-page marker (#username, "Completing sign-in", .errorCode), not the `.page-title`
// placeholder; the /app CHILD routes (dashboard, history, admin/users) are still placeholders
// (`.page-title` = route name) until Phases 5-6. The real Layout's Header fetches the profile once
// per Layout mount (the Layout persists across /app/*, so it is exactly one extra read), so a
// protected-route profile-read count is the admin guard's read(s) PLUS that one Header read. The
// fail-on-[Vue warn] hook from the shared support runs after each test, so a boot that warns fails.

const TOKEN_KEYS = ['accessToken', 'refreshToken', 'authenticated'];

// Reaches the live Pinia stores through the mounted app (dev build). `_s` is Pinia's own store
// registry; it is private, which is acceptable for a test that drives actions the placeholder UI
// has no button for (logout) and reads state no page renders yet (profile).
function storeOf(win, id) {
  const app = win.document.querySelector('#app').__vue_app__;
  return app.config.globalProperties.$pinia._s.get(id);
}

describe('Session and boot contract (Vue 3)', function() {

  beforeEach(function() {
    cy.viewport(1536, 754);
    cy.stubThinxApi();
    // fetch(.../logout, { redirect: 'manual' }) in auth.logout; nothing may reach the real API.
    cy.intercept({ method: 'GET', pathname: '/api/v2/logout' }, { statusCode: 200, body: { success: true } }).as('logout');
  });

  // The catch-all answers 500 for session/token, which is what an expired cookie does; this
  // alias just counts the posts (Cypress routes the most recent matching intercept first).
  function stubLoggedOutToken() {
    cy.intercept(
      { method: 'POST', pathname: '/api/v2/session/token' },
      { statusCode: 500, body: { success: false, response: 'no_session' } },
    ).as('sessionTokenPost');
  }

  describe('boot request contract (AUTH-02, D3-05)', function() {

    it('Should post /session/token exactly twice on a logged-out cold load of a protected route', function() {
      stubLoggedOutToken();
      cy.visitApp('/#/app/history');
      cy.location('hash').should('eq', '#/login');
      cy.wait(['@sessionTokenPost', '@sessionTokenPost']);
      // A short settle so a third post (a regression that retries or re-hydrates) would be seen.
      cy.wait(500);
      cy.get('@sessionTokenPost.all').should('have.length', 2);
      cy.get('#username').should('exist');
    });

    it('Should post /session/token once on a logged-out load of a public route and stay there', function() {
      stubLoggedOutToken();
      cy.visitApp('/#/login');
      cy.get('#username').should('exist');
      cy.wait('@sessionTokenPost');
      cy.wait(500);
      cy.get('@sessionTokenPost.all').should('have.length', 1);
      cy.location('hash').should('eq', '#/login');
    });

    it('Should keep /oauth-return public (the guard lets it mount, not bounce to /login) while logged out', function() {
      stubLoggedOutToken();
      cy.visitApp('/#/oauth-return');
      // /oauth-return is in PUBLIC_PATHS, so the guard lets the OAuthReturn component mount and run
      // its "Completing sign-in…" dispatch instead of bouncing straight to /login like a protected
      // route. With no OAuth token the component itself then navigates to /login ("Missing sign-in
      // token.") — parity with Vue 2, covered by oauth-return.spec.js, not this boot test.
      cy.contains('Completing sign-in').should('be.visible');
      cy.wait('@sessionTokenPost');
    });

    it('Should reach the dashboard on an authed cold load with a single token exchange', function() {
      cy.visitApp('/#/app/dashboard', { session: true });
      cy.location('hash').should('eq', '#/app/dashboard');
      cy.get('.page-title').should('contain', 'Dashboard');
      cy.wait(500);
      // The guard hydrates; App.created then finds the in-memory token and posts nothing more.
      cy.get('@sessionToken.all').should('have.length', 1);
    });

    it('Should send an authed load of /#/ to the dashboard', function() {
      cy.visitApp('/#/', { session: true });
      cy.location('hash').should('eq', '#/app/dashboard');
      cy.get('.page-title').should('contain', 'Dashboard');
    });

    it('Should land an authed deep link on its route and redirect /app/history to the audit tab', function() {
      cy.visitApp('/#/app/history', { session: true });
      cy.location('hash').should('eq', '#/app/history/audit');
      cy.get('.page-title').should('contain', 'History');
    });

    it('Should render the catch-all for an unknown authed path instead of an empty page', function() {
      cy.visitApp('/#/no/such/page', { session: true });
      cy.get('.errorCode').should('contain', '404');
      cy.location('hash').should('eq', '#/no/such/page');
    });

    it('Should re-hydrate from the session cookie after a reload', function() {
      cy.visitApp('/#/app/dashboard', { session: true });
      cy.get('.page-title').should('contain', 'Dashboard');
      cy.reload();
      cy.get('.page-title').should('contain', 'Dashboard');
      cy.location('hash').should('eq', '#/app/dashboard');
      // One exchange per cold load: the first load plus the reload.
      cy.get('@sessionToken.all').should('have.length', 2);
    });

  });

  describe('memory-only session (AUTH-03, D3-03, T-03-04)', function() {

    it('Should hold the token in memory and never in web storage or a cookie', function() {
      cy.visitApp('/#/app/dashboard', { session: true });
      cy.get('.page-title').should('contain', 'Dashboard');
      cy.wait('@sessionToken').then(({ response }) => {
        const token = response.body.response;
        expect(token, 'forged token').to.be.a('string').and.not.be.empty;
        cy.window().then((win) => {
          [win.localStorage, win.sessionStorage].forEach((storage) => {
            for (let i = 0; i < storage.length; i += 1) {
              const key = storage.key(i);
              expect(TOKEN_KEYS, 'token key in web storage').not.to.include(key);
              expect(String(storage.getItem(key)).includes(token), 'token value in web storage').to.equal(false);
            }
          });
          expect(win.document.cookie.includes(token), 'token value in document.cookie').to.equal(false);
          expect(storeOf(win, 'auth').accessToken, 'in-memory token').to.equal(token);
        });
      });
    });

    it('Should scrub token keys an older build left in web storage', function() {
      cy.visitApp('/#/app/dashboard', {
        session: true,
        onBeforeLoad(win) {
          // Planted AFTER visitApp's own scrub (its onBeforeLoad runs first), as an old build would.
          win.localStorage.setItem('accessToken', 'stale-token');
          win.sessionStorage.setItem('refreshToken', 'stale-token');
        },
      });
      cy.get('.page-title').should('contain', 'Dashboard');
      cy.window().then((win) => {
        TOKEN_KEYS.forEach((key) => {
          expect(win.localStorage.getItem(key), 'localStorage ' + key).to.equal(null);
          expect(win.sessionStorage.getItem(key), 'sessionStorage ' + key).to.equal(null);
        });
      });
    });

    // The profile store is created by its first caller, so these two tests enter through the
    // admin route: the guard's profile read puts a real admin profile in the store.
    it('Should reset the profile to {} and drop the token on logout (identity switch)', function() {
      cy.stubThinxApi({ profile: 'api/profile-admin.json' });
      cy.intercept({ method: 'GET', pathname: '/api/v2/logout' }, { statusCode: 200, body: { success: true } }).as('logout');
      cy.visitApp('/#/app/admin/users', { session: true });
      cy.get('[data-cy=admin-users-title]').should('contain', 'Users');
      cy.window().then((win) => {
        expect(storeOf(win, 'profile').profile.admin, 'admin profile loaded by the guard').to.equal(true);
        expect(storeOf(win, 'auth').accessToken, 'token before logout').to.be.a('string');
      });
      cy.window().then(async (win) => { await storeOf(win, 'auth').logout(); });
      cy.wait('@logout');
      cy.window().then((win) => {
        expect(storeOf(win, 'auth').accessToken, 'token after logout').to.equal(null);
        expect(storeOf(win, 'profile').profile, 'profile after logout').to.deep.equal({});
      });
    });

    it('Should NOT blank the profile when the token expires and the session is torn down', function() {
      // The expiry path calls clearSession (never the profile reset) so a silent re-hydrate of
      // the same account does not blank the admin menu. The stub keeps answering the same
      // short-lived token, so the re-hydrate fails and the app lands on /login.
      cy.stubThinxApi({ profile: 'api/profile-admin.json' });
      cy.visitApp('/#/app/admin/users', { session: { expiresInSeconds: 6 } });
      cy.get('[data-cy=admin-users-title]').should('contain', 'Users');
      cy.hash({ timeout: 15000 }).should('eq', '#/login');
      cy.window().then((win) => {
        expect(storeOf(win, 'auth').accessToken, 'token after expiry').to.equal(null);
        expect(storeOf(win, 'profile').profile.admin, 'admin profile survives expiry').to.equal(true);
      });
    });

    it('Should re-read the profile for the admin guard after an identity switch', function() {
      cy.stubThinxApi({ profile: 'api/profile-admin.json' });
      cy.intercept({ method: 'GET', pathname: '/api/v2/logout' }, { statusCode: 200, body: { success: true } });
      cy.visitApp('/#/app/admin/users', { session: true });
      cy.get('[data-cy=admin-users-title]').should('contain', 'Users');
      // guard's admin read (1) + the Header's one-per-Layout-mount read (1). Wait for both so the
      // async Header read cannot race the count under full-suite load.
      cy.wait('@getProfile');
      cy.wait('@getProfile');
      cy.get('@getProfile.all').should('have.length', 2);
      cy.window().then(async (win) => { await storeOf(win, 'auth').logout(); });
      cy.window().then((win) => { win.location.hash = '#/app/dashboard'; });
      cy.get('.page-title').should('contain', 'Dashboard');
      cy.window().then((win) => { win.location.hash = '#/app/admin/users'; });
      cy.get('[data-cy=admin-users-title]').should('contain', 'Users');
      // Not trusted from the previous account: the reset forced the guard to re-read. Total =
      // initial guard read + Header read (2) + the forced admin re-read (1); the Layout persists
      // across /app/* so the Header is not remounted and does not read again. Wait for the re-read.
      cy.wait('@getProfile');
      cy.get('@getProfile.all').should('have.length', 3);
    });

  });

  describe('admin guard fails closed (AUTH-03, D3-04, T-03-06)', function() {

    const ADMIN_URL = '/#/app/admin/users';

    function expectDashboardRedirect() {
      cy.location('hash').should('eq', '#/app/dashboard');
      cy.get('.page-title').should('contain', 'Dashboard');
    }

    it('Should send an authed admin load straight to the admin route (guard read + Header read)', function() {
      cy.stubThinxApi({ profile: 'api/profile-admin.json' });
      cy.visitApp(ADMIN_URL, { session: true });
      cy.get('[data-cy=admin-users-title]').should('contain', 'Users');
      cy.location('hash').should('eq', ADMIN_URL.slice(1));
      // guard's admin read (1) + the Header's one-per-Layout-mount read (1). Wait for both so the
      // async Header read cannot race the count under full-suite load.
      cy.wait('@getProfile');
      cy.wait('@getProfile');
      cy.get('@getProfile.all').should('have.length', 2);
    });

    it('Should send a non-admin to the dashboard', function() {
      cy.visitApp(ADMIN_URL, { session: true });
      expectDashboardRedirect();
    });

    it('Should fail closed when the profile read returns a 500', function() {
      cy.intercept(
        { method: 'GET', pathname: '/api/v2/profile' },
        { statusCode: 500, body: { success: false, response: 'boom' } },
      ).as('profile500');
      cy.visitApp(ADMIN_URL, { session: true });
      expectDashboardRedirect();
      // guard's fail-closed read (500) on the admin route (1) + the Header's read on the dashboard
      // it redirected to (1); wait for both before counting. The Header swallows the 500, no retry.
      cy.wait('@profile500');
      cy.wait('@profile500');
      cy.get('@profile500.all').should('have.length', 2);
    });

    it('Should fail closed when the profile comes back as {}', function() {
      cy.intercept(
        { method: 'GET', pathname: '/api/v2/profile' },
        { statusCode: 200, body: { success: true, response: {} } },
      ).as('profileEmpty');
      cy.visitApp(ADMIN_URL, { session: true });
      expectDashboardRedirect();
    });

    it('Should fail closed when the profile read never reaches the server', function() {
      cy.intercept({ method: 'GET', pathname: '/api/v2/profile' }, { forceNetworkError: true }).as('profileDown');
      cy.visitApp(ADMIN_URL, { session: true });
      expectDashboardRedirect();
    });

    it('Should send a logged-out admin deep link to /login without reading the profile', function() {
      stubLoggedOutToken();
      cy.visitApp(ADMIN_URL);
      cy.location('hash').should('eq', '#/login');
      cy.wait(['@sessionTokenPost', '@sessionTokenPost']);
      cy.get('@getProfile.all').should('have.length', 0);
    });

  });

});
