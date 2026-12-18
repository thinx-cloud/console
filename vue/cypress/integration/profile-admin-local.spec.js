// Profile tab frame and AdminUsers table (PROF-01/PROF-04, ADMIN-01, Phase 6 plan 06-03 tracer).
// The frozen shared profile.spec.js covers load/save and the admin tab toggle, and the shared
// admin.spec.js needs a live admin account (it skips without CYPRESS_ADMIN_USER). This own Vue 3
// spec pins what neither reaches: the five tabs bound by id, the Admin tab ABSENT from the DOM for a
// non-admin, the AdminUsers table rendering rows from a stubbed envelope, the Phase-4 WR-02 `|| []`
// guard for an empty `{success: true}` envelope, and the router-level block for a non-admin.
// It uses the frozen support layer only (cy.stubThinxApi, cy.visitAppRoute with a forged session).
// The fail-on-[Vue warn] hook and the securitypolicyviolation listener (support/e2e.js) run after
// every test, so a warning or a CSP break fails the test that raised it.
describe('Profile tab frame and AdminUsers table (Vue 3)', function() {

  beforeEach(function() {
    cy.viewport(1536, 754);
  });

  describe('Profile tabs by id', function() {

    it('Should render all five tabs by their data-cy for an admin profile', function() {
      cy.stubThinxApi({ profile: 'api/profile-admin.json' });
      cy.visitAppRoute('/app/profile', { session: true });
      cy.get('.page-title').should('contain', 'My Profile');
      ['profile', 'notifications', 'avatar', 'account', 'admin'].forEach((name) => {
        cy.get('[data-cy=tab-' + name + ']').should('exist');
      });
      cy.get('[data-cy=tab-profile]').should('have.attr', 'aria-selected', 'true');
      cy.get('[data-cy=pane-profile]').should('be.visible');
      cy.get('[data-cy=pane-admin]').should('not.be.visible');
    });

    it('Should switch the active tab by id when a tab is clicked', function() {
      cy.stubThinxApi({ profile: 'api/profile-admin.json' });
      cy.visitAppRoute('/app/profile', { session: true });
      cy.get('[data-cy=tab-profile]').should('have.attr', 'aria-selected', 'true');
      cy.get('[data-cy=tab-admin]').click();
      cy.get('[data-cy=tab-admin]').should('have.attr', 'aria-selected', 'true');
      cy.get('[data-cy=tab-profile]').should('have.attr', 'aria-selected', 'false');
      cy.get('[data-cy=pane-admin]').should('be.visible');
      cy.get('[data-cy=pane-profile]').should('not.be.visible');
      cy.get('[data-cy=tab-profile]').click();
      cy.get('[data-cy=pane-profile]').should('be.visible');
    });

    it('Should remove the Admin tab from the DOM (not merely hide it) for a non-admin profile', function() {
      cy.stubThinxApi();
      cy.visitAppRoute('/app/profile', { session: true });
      cy.get('[data-cy=tab-profile]').should('exist');
      cy.get('[data-cy=tab-notifications]').should('exist');
      cy.get('[data-cy=tab-avatar]').should('exist');
      cy.get('[data-cy=tab-account]').should('exist');
      cy.get('[data-cy=tab-admin]').should('not.exist');
      cy.get('[data-cy=pane-admin]').should('not.exist');
      cy.get('[role=tab]').should('have.length', 4);
    });

    it('Should replace the tabs with the load error when the profile cannot be reached', function() {
      cy.stubThinxApi();
      cy.intercept({ method: 'GET', pathname: '/api/v2/profile' }, { forceNetworkError: true }).as('profileDown');
      cy.visitAppRoute('/app/profile', { session: true });
      cy.get('[data-cy=profile-load-error]').should('contain', 'Could not load your profile. Refresh to retry.');
      cy.get('[data-cy=tab-profile]').should('not.exist');
      cy.get('[data-cy=profile-first-name]').should('not.exist');
    });

  });

  describe('Admin Status card (frozen Profile.vue parity, closed in 06-05)', function() {

    it('Should show the username, the owner id with a working copy button and the Admin badge for an admin', function() {
      cy.stubThinxApi({ profile: 'api/profile-admin.json' });
      cy.visitAppRoute('/app/profile', {
        session: true,
        onBeforeLoad(win) {
          cy.stub(win.navigator.clipboard, 'writeText').as('writeText').resolves();
        },
      });
      cy.get('[data-cy=tab-admin]').click();
      cy.get('[data-cy=pane-admin]').should('be.visible').within(() => {
        cy.contains('.card-title', 'Admin Status').should('be.visible');
        cy.contains('tr', 'Username').should('contain', 'cypress-test');
        cy.contains('tr', 'Owner ID').find('code').should('have.text', 'test-owner-0000');
        cy.contains('tr', 'Admin').find('.badge').should('contain', 'Yes').and('have.class', 'text-bg-success');
        // The existing Open Admin Console card stays below the status card.
        cy.contains('a', 'Open Admin Console').should('have.attr', 'href').and('include', '/app/admin/users');
        cy.get('button[title="Copy Owner ID to clipboard"]').click();
      });
      cy.get('@writeText').should('have.been.calledOnceWithExactly', 'test-owner-0000');
      cy.get('.toast.show').should('have.length', 1).and('contain.text', 'Copied to clipboard');
    });

    it('Should not render the card, or the Admin tab, for a non-admin profile', function() {
      cy.stubThinxApi();
      cy.visitAppRoute('/app/profile', { session: true });
      cy.get('[data-cy=tab-profile]').should('exist');
      cy.get('[data-cy=pane-admin]').should('not.exist');
      cy.contains('Admin Status').should('not.exist');
    });

    it('Should show a hostile owner id as literal text', function() {
      const hostile = '<img src=x onerror="window.__pwned=1">';
      cy.fixture('api/profile-admin.json').then((profile) => {
        const copy = JSON.parse(JSON.stringify(profile));
        copy.response.owner = hostile;
        cy.stubThinxApi();
        cy.intercept({ method: 'GET', pathname: '/api/v2/profile' }, { body: copy }).as('hostileAdmin');
      });
      cy.visitAppRoute('/app/profile', { session: true });
      cy.wait('@hostileAdmin');
      cy.get('[data-cy=tab-admin]').click();
      cy.get('[data-cy=pane-admin] code').should('have.text', hostile);
      cy.get('[data-cy=pane-admin] img').should('not.exist');
      cy.window().its('__pwned').should('be.undefined');
    });

  });

  describe('AdminUsers table', function() {

    it('Should render one user-row per user from the stubbed envelope', function() {
      cy.stubThinxApi({ profile: 'api/profile-admin.json' });
      cy.visitAppRoute('/app/admin/users', { session: true });
      cy.get('[data-cy=admin-users-title]').should('contain', 'Admin');
      cy.get('[data-cy=users-table]').should('be.visible');
      cy.get('[data-cy=user-row]').should('have.length', 3);
      cy.contains('[data-cy=user-row]', 'alpha-user').should('contain', 'alpha@example.test');
      cy.contains('[data-cy=user-row]', 'cypress-test').should('contain', 'Yes');
    });

    it('Should render zero rows and no error for an empty-success envelope (WR-02 || [] guard)', function() {
      cy.stubThinxApi({ profile: 'api/profile-admin.json' });
      // {success: true} with no `response`: the store keeps `undefined`, the page must read [].
      cy.intercept({ method: 'GET', pathname: '/api/v2/admin/users' }, { statusCode: 200, body: { success: true } }).as('emptyUsers');
      cy.visitAppRoute('/app/admin/users', { session: true });
      cy.wait('@emptyUsers');
      cy.get('[data-cy=users-table]').should('be.visible');
      cy.get('[data-cy=user-row]').should('have.length', 0);
      cy.get('[data-cy=users-table]').should('contain', 'No users.');
      cy.get('.alert-danger').should('not.exist');
    });

    it('Should show "Failed to load users." when the request never gets a response', function() {
      cy.stubThinxApi({ profile: 'api/profile-admin.json' });
      cy.intercept({ method: 'GET', pathname: '/api/v2/admin/users' }, { forceNetworkError: true }).as('usersDown');
      cy.visitAppRoute('/app/admin/users', { session: true });
      cy.get('.alert-danger').should('contain', 'Failed to load users.');
    });

  });

  describe('Admin route guard (UNREG-01 fix, consumed not re-implemented)', function() {

    // PROF-04's full non-admin NEGATIVE verification is deferred at v1.999 (no non-admin account to
    // run against live). This case proves the client guard redirect (meta.admin + to.matched), NOT
    // the API 403: the API stays the authority on every /admin route.
    it('Should redirect a non-admin direct visit to /app/admin/users to the dashboard', function() {
      cy.stubThinxApi();
      cy.visitAppRoute('/app/admin/users', { session: true });
      cy.hash().should('eq', '#/app/dashboard');
      cy.get('[data-cy=users-table]').should('not.exist');
      cy.get('[data-cy=admin-users-title]').should('not.exist');
    });

    it('Should let an admin reach /app/admin/users', function() {
      cy.stubThinxApi({ profile: 'api/profile-admin.json' });
      cy.visitAppRoute('/app/admin/users', { session: true });
      cy.hash().should('eq', '#/app/admin/users');
      cy.get('[data-cy=users-table]').should('be.visible');
    });

  });

});

// Profile Notifications / Avatar / Account bodies and the delete-account teardown (PROF-01, PROF-05,
// Phase 6 plan 06-04). The shared profile.spec.js proves each happy path once; these cases pin what it
// cannot reach: the avatar File arriving through b-form-file's model value (the one control that
// fails silently when read from event.target.files), the exact order of the delete teardown, the
// one-time GitHub token leaving the DOM, and hostile account strings rendering as inert text.
describe('Profile notifications, avatar and account (Vue 3)', function() {

  beforeEach(function() {
    cy.viewport(1536, 754);
  });

  describe('Avatar model-value path', function() {

    beforeEach(function() {
      cy.stubThinxApi();
      cy.visitAppRoute('/app/profile', { session: true });
      cy.get('[data-cy=tab-avatar]').click();
    });

    it('Should keep Save Avatar disabled until a file is chosen', function() {
      cy.get('[data-cy=save-avatar]').should('be.disabled');
      cy.get('[data-cy=avatar-file]').should('have.attr', 'accept', 'image/jpeg,image/png');
    });

    it('Should deliver the chosen File to the handler and post exactly its base64', function() {
      cy.fixture('api/avatar.png', 'base64').then((expected) => {
        cy.fixture('api/avatar.png', null).as('avatarPng');
        cy.get('[data-cy=avatar-file]').selectFile('@avatarPng', { force: true });
        cy.get('[data-cy=save-avatar]').should('not.be.disabled').click();
        cy.wait('@postProfile').its('request.body').should((body) => {
          expect(Object.keys(body)).to.deep.eq(['avatar']);
          expect(body.avatar).to.eq(expected);
        });
        cy.get('.alert-success').should('contain', 'Avatar updated.');
        // The File is consumed: the button is disabled again until another file is chosen.
        cy.get('[data-cy=save-avatar]').should('be.disabled');
      });
    });

    it('Should fall back to the bundled default avatar image when the profile has none', function() {
      cy.get('[data-cy=avatar-preview]').should('have.attr', 'src').and('match', /default_avatar_sm/);
    });

  });

  describe('Notifications', function() {

    beforeEach(function() {
      cy.stubThinxApi();
      cy.visitAppRoute('/app/profile', { session: true });
      cy.get('[data-cy=tab-notifications]').click();
    });

    it('Should keep "all" and the narrower choices mutually exclusive', function() {
      cy.get('input[data-cy=notif-important]').check({ force: true });
      cy.get('input[data-cy=notif-info]').check({ force: true });
      cy.get('input[data-cy=notif-all]').check({ force: true });
      cy.get('input[data-cy=notif-important]').should('not.be.checked');
      cy.get('input[data-cy=notif-info]').should('not.be.checked');
      cy.get('input[data-cy=notif-important]').check({ force: true });
      cy.get('input[data-cy=notif-all]').should('not.be.checked');
    });

    it('Should send only the notifications key with the three booleans', function() {
      cy.get('input[data-cy=notif-important]').check({ force: true });
      cy.get('[data-cy=save-notifications]').click();
      cy.wait('@postProfile').its('request.body.info').should((info) => {
        expect(Object.keys(info)).to.deep.eq(['notifications']);
        expect(info.notifications).to.deep.eq({ all: false, important: true, info: false });
      });
    });

  });

  describe('Account: GitHub token', function() {

    const TOKEN = 'ghp_localspecplaceholdertoken';

    beforeEach(function() {
      cy.stubThinxApi();
      cy.visitAppRoute('/app/profile', { session: true });
      cy.get('[data-cy=tab-account]').click();
    });

    it('Should clear the token from the DOM after submit and never display it', function() {
      cy.intercept({ method: 'POST', pathname: '/api/v2/github/token' }, {
        statusCode: 200,
        body: { success: true, response: { key_pushed: true, created_key: true, keys_in_use_elsewhere: 0 } },
      }).as('linkToken');
      cy.get('[data-cy=github-token]').should('have.attr', 'type', 'password').type(TOKEN, { log: false });
      cy.get('[data-cy=github-link]').click();
      cy.wait('@linkToken').its('request.body.token').should('eq', TOKEN);
      cy.get('[data-cy=github-result]').should('contain', 'GitHub token linked')
        .and('contain', 'a new RSA key was created and pushed to GitHub');
      cy.get('[data-cy=github-token]').should('have.value', '');
      cy.get('[data-cy=github-link]').should('be.disabled');
      cy.get('body').should('not.contain.text', TOKEN);
    });

    it('Should map a failure code to the verbatim message and still clear the token', function() {
      cy.intercept({ method: 'POST', pathname: '/api/v2/github/token' }, {
        statusCode: 403,
        body: { success: false, response: 'github_token_missing_scope' },
      }).as('linkToken');
      cy.get('[data-cy=github-token]').type(TOKEN, { log: false });
      cy.get('[data-cy=github-link]').click();
      cy.wait('@linkToken');
      cy.get('[data-cy=github-result]').should('have.class', 'alert-danger')
        .and('contain', 'This token cannot read your SSH keys. Give it admin:public_key (classic) or Git SSH keys: Read and write (fine-grained), then link it again.');
      cy.get('[data-cy=github-token]').should('have.value', '');
      cy.get('body').should('not.contain.text', TOKEN);
    });

    it('Should not echo an unmapped failure code', function() {
      cy.intercept({ method: 'POST', pathname: '/api/v2/github/token' }, {
        statusCode: 500,
        body: { success: false, response: 'some_internal_code' },
      }).as('linkToken');
      cy.get('[data-cy=github-token]').type(TOKEN, { log: false });
      cy.get('[data-cy=github-link]').click();
      cy.wait('@linkToken');
      cy.get('[data-cy=github-result]').should('contain', 'Failed to link GitHub token. Please try again.')
        .and('not.contain', 'some_internal_code');
    });

  });

  describe('Account: details render as inert text', function() {

    it('Should show a hostile username, email and owner id as literal text', function() {
      const hostile = '<img src=x onerror="window.__pwned=1">';
      cy.fixture('api/profile.json').then((profile) => {
        const copy = JSON.parse(JSON.stringify(profile));
        copy.response.username = hostile;
        copy.response.owner = hostile;
        copy.response.info = Object.assign({}, copy.response.info, { email: hostile });
        cy.stubThinxApi();
        cy.intercept({ method: 'GET', pathname: '/api/v2/profile' }, { body: copy }).as('hostileProfile');
      });
      cy.visitAppRoute('/app/profile', { session: true });
      cy.wait('@hostileProfile');
      cy.get('[data-cy=tab-account]').click();
      cy.get('[data-cy=pane-account]').should('contain.text', hostile);
      cy.get('[data-cy=pane-account] img').should('not.exist');
      cy.window().its('__pwned').should('be.undefined');
    });

  });

  describe('Delete Account teardown (PROF-05, G7 ordering)', function() {

    let calls;
    let loggedOut;

    beforeEach(function() {
      calls = [];
      loggedOut = false;
      cy.stubThinxApi();
      cy.intercept({ method: 'GET', pathname: '/api/v2/logout' }, { statusCode: 200, body: { success: true } }).as('logout');
      cy.visitAppRoute('/app/profile', { session: true });
      // Registered after visitApp's stubs so it outranks them. It records every API call in order and
      // plays the server's part: once the logout request has been made the session cookie is gone, so
      // a later session-token exchange is refused (otherwise the Login page would bounce back in).
      cy.intercept({ pathname: /^\/api\/v2\// }, (req) => {
        const path = new URL(req.url).pathname.replace('/api/v2', '');
        calls.push({ method: req.method, path, authorized: !!req.headers.authorization });
        if (req.method === 'GET' && path === '/logout') loggedOut = true;
        if (loggedOut && req.method === 'POST' && path === '/session/token') {
          req.reply({ statusCode: 401, body: { success: false, response: 'no_session' } });
        }
      });
      cy.get('[data-cy=tab-account]').click();
    });

    it('Should send nothing when the confirm is cancelled', function() {
      cy.get('[data-cy=delete-account]').click();
      cy.get('#confirm-dialog').should('be.visible').and('contain', 'Delete Account');
      cy.confirmCancel();
      cy.hash().should('eq', '#/app/profile');
      cy.get('@deleteAccount.all').should('have.length', 0);
      cy.get('@logout.all').should('have.length', 0);
    });

    it('Should DELETE /user, then log out, then land on /login with no authorized request after', function() {
      cy.get('[data-cy=delete-account]').click();
      cy.confirmOk();
      cy.wait('@deleteAccount').its('request.body').should('have.property', 'owner');
      cy.wait('@logout');
      cy.hash().should('eq', '#/login');
      // Give a stray post-redirect request time to show up before asserting its absence.
      cy.wait(800).then(() => {
        const del = calls.findIndex((c) => c.method === 'DELETE' && c.path === '/user');
        const out = calls.findIndex((c) => c.method === 'GET' && c.path === '/logout');
        expect(del, 'DELETE /user was made').to.be.greaterThan(-1);
        expect(out, 'GET /logout was made').to.be.greaterThan(del);
        const after = calls.slice(out + 1);
        expect(after.filter((c) => c.authorized), 'authorized requests after logout').to.deep.eq([]);
        expect(after.filter((c) => c.path === '/profile'), 'profile reads after logout').to.deep.eq([]);
      });
      cy.hash().should('eq', '#/login');
      // The orphaned profile page is gone: nothing of the account is left on screen.
      cy.get('[data-cy=pane-account]').should('not.exist');
    });

    it('Should keep the user on the page with an error when the delete is refused, and not log out', function() {
      cy.intercept({ method: 'DELETE', pathname: '/api/v2/user' }, {
        statusCode: 403,
        body: { success: false, response: 'delete_refused' },
      }).as('refusedDelete');
      cy.get('[data-cy=delete-account]').click();
      cy.confirmOk();
      cy.wait('@refusedDelete');
      cy.get('.alert-danger').should('exist');
      cy.hash().should('eq', '#/app/profile');
      cy.get('@logout.all').should('have.length', 0);
    });

  });

});
