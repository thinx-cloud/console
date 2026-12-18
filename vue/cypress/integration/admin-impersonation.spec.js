// AdminUsers pagination, session revoke and the impersonation ENTER flow with its no-residue
// invariant (ADMIN-01..03, PROF-02, D-04, threat T-06-08; Phase 6 plan 06-05). The shared admin.spec.js
// skips without CYPRESS_ADMIN_USER / CYPRESS_ADMIN_PASS, so this own Vue 3 spec carries the real proof
// against a stubbed API: nothing here reaches a real host and no real account is involved.
//
// The impersonation token is forged with the impersonator_owner claim and delivered through a stubbed
// POST /admin/impersonate. All ids and tokens are synthetic; nothing logs a token. The fail-on-[Vue
// warn] hook and the securitypolicyviolation listener (support/e2e.js) run after every test.
//
// Banner exit and countdown behaviour (single fire, interval cleanup) belong to impersonation.spec.js
// and are not repeated: this spec owns the ENTER flow and the enter -> Exit residue.

const API = '/api/v2';
const NOW_SECONDS = Math.floor(Date.now() / 1000);
const ADMIN_OWNER = 'test-owner-0000';
const VICTIM_OWNER = 'test-owner-0001';

function b64(obj) {
  // Plain btoa (NOT base64url): lib/jwt.js is JSON.parse(atob(segment)).
  return btoa(JSON.stringify(obj));
}

const IMPERSONATION_TOKEN = [
  b64({ alg: 'HS256', typ: 'JWT' }),
  b64({ owner: VICTIM_OWNER, username: 'alpha-user', impersonator_owner: ADMIN_OWNER, iat: NOW_SECONDS, exp: NOW_SECONDS + 900 }),
  'impersonation-signature',
].join('.');

const VICTIM_PROFILE = {
  success: true,
  response: {
    owner: VICTIM_OWNER,
    username: 'alpha-user',
    admin: false,
    avatar: '',
    info: { first_name: 'Alpha', last_name: 'User', email: 'alpha@example.test', notifications: { all: false, important: false, info: false }, transformers: [] },
  },
};

function pinia(win) {
  return win.document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value;
}

function claimsOf(token) {
  return JSON.parse(atob(token.split('.')[1]));
}

// Every value in both web storages, so a token cannot hide under a key the spec did not name.
function storageDump(win) {
  const out = [];
  [win.localStorage, win.sessionStorage].forEach((s) => {
    for (let i = 0; i < s.length; i += 1) out.push(s.key(i) + '=' + s.getItem(s.key(i)));
  });
  return out.join('\n');
}

function manyUsers(count) {
  return {
    success: true,
    response: Array.from({ length: count }, (_v, i) => ({
      owner: 'owner-' + String(i).padStart(3, '0'),
      username: 'user-' + String(i).padStart(3, '0'),
      email: 'user' + i + '@example.test',
      admin: false,
      last_login: '2026-10-15T19:40:00.000Z',
      device_count: i,
    })),
  };
}

describe('AdminUsers pagination, revoke and impersonate (Vue 3)', function() {

  beforeEach(function() {
    cy.viewport(1536, 754);
  });

  describe('Pagination (D-03, ADMIN-01)', function() {

    it('Should show the pagination controls with Prev disabled on a single page', function() {
      cy.stubThinxApi({ profile: 'api/profile-admin.json' });
      cy.visitAppRoute('/app/admin/users', { session: true });
      cy.get('[data-cy=user-row]').should('have.length', 3);
      cy.contains('Page 1 / 1');
      cy.contains('button', 'Prev').should('be.disabled');
      cy.contains('button', 'Next').should('be.disabled');
    });

    it('Should page at 20 per page: 45 users make 3 pages of 20, 20 and 5', function() {
      cy.stubThinxApi({ profile: 'api/profile-admin.json' });
      cy.intercept({ method: 'GET', pathname: `${API}/admin/users` }, { body: manyUsers(45) }).as('manyUsers');
      cy.visitAppRoute('/app/admin/users', { session: true });
      cy.get('[data-cy=user-row]').should('have.length', 20);
      cy.get('[data-cy=user-row]').first().should('contain', 'user-000');
      cy.contains('Page 1 / 3');
      cy.contains('button', 'Prev').should('be.disabled');

      cy.contains('button', 'Next').click();
      cy.contains('Page 2 / 3');
      cy.get('[data-cy=user-row]').should('have.length', 20);
      cy.get('[data-cy=user-row]').first().should('contain', 'user-020');
      cy.contains('button', 'Prev').should('not.be.disabled');

      cy.contains('button', 'Next').click();
      cy.contains('Page 3 / 3');
      cy.get('[data-cy=user-row]').should('have.length', 5);
      cy.get('[data-cy=user-row]').last().should('contain', 'user-044');
      cy.contains('button', 'Next').should('be.disabled');

      cy.contains('button', 'Prev').click();
      cy.contains('Page 2 / 3');
      cy.get('[data-cy=user-row]').first().should('contain', 'user-020');
    });

    it('Should keep exactly 20 users on one page and show Page 1 / 1', function() {
      cy.stubThinxApi({ profile: 'api/profile-admin.json' });
      cy.intercept({ method: 'GET', pathname: `${API}/admin/users` }, { body: manyUsers(20) });
      cy.visitAppRoute('/app/admin/users', { session: true });
      cy.get('[data-cy=user-row]').should('have.length', 20);
      cy.contains('Page 1 / 1');
    });

    it('Should render zero rows and no error for an empty-success envelope (WR-02 || [] guard)', function() {
      cy.stubThinxApi({ profile: 'api/profile-admin.json' });
      cy.intercept({ method: 'GET', pathname: `${API}/admin/users` }, { statusCode: 200, body: { success: true } }).as('emptyUsers');
      cy.visitAppRoute('/app/admin/users', { session: true });
      cy.wait('@emptyUsers');
      cy.get('[data-cy=users-table]').should('be.visible');
      cy.get('[data-cy=user-row]').should('have.length', 0);
      cy.get('[data-cy=users-table]').should('contain', 'No users.');
      cy.contains('Page 1 / 1');
      cy.get('.alert-danger').should('not.exist');
    });

    it('Should render hostile user fields as inert text (T-06-09)', function() {
      const hostile = '<img src=x onerror="window.__pwned=1">';
      cy.stubThinxApi({ profile: 'api/profile-admin.json' });
      cy.intercept({ method: 'GET', pathname: `${API}/admin/users` }, {
        body: { success: true, response: [{ owner: 'owner-x', username: hostile, email: hostile, admin: false, last_login: null, device_count: 0 }] },
      });
      cy.visitAppRoute('/app/admin/users', { session: true });
      cy.get('[data-cy=user-row]').should('contain.text', hostile);
      cy.get('[data-cy=users-table] img').should('not.exist');
      cy.window().its('__pwned').should('be.undefined');
    });

  });

  describe('Row actions (ADMIN-02, ADMIN-03)', function() {

    beforeEach(function() {
      cy.stubThinxApi({ profile: 'api/profile-admin.json' });
      cy.intercept({ method: 'DELETE', pathname: `${API}/admin/session/${VICTIM_OWNER}` }, { statusCode: 200, body: { success: true, response: 'revoked' } }).as('revokeSession');
      cy.intercept({ method: 'POST', pathname: `${API}/admin/impersonate` }, { statusCode: 200, body: { success: true, response: { access_token: IMPERSONATION_TOKEN } } }).as('impersonate');
      cy.visitAppRoute('/app/admin/users', { session: true });
      cy.get('[data-cy=user-row]').should('have.length', 3);
    });

    it('Should hide Impersonate on the admin row and keep Revoke (ADMIN-03 negative)', function() {
      cy.contains('[data-cy=user-row]', 'Yes').within(() => {
        cy.get('[data-cy=session-revoke]').should('exist');
        cy.get('[data-cy=impersonate]').should('not.exist');
      });
      cy.contains('[data-cy=user-row]', 'alpha-user').within(() => {
        cy.get('[data-cy=session-revoke]').should('exist');
        cy.get('[data-cy=impersonate]').should('exist');
      });
    });

    it('Should send nothing when the revoke confirm is cancelled', function() {
      cy.contains('[data-cy=user-row]', 'alpha-user').find('[data-cy=session-revoke]').click();
      cy.get('#confirm-dialog').should('be.visible').and('contain', 'Revoke Sessions').and('contain', 'Force-logout alpha-user?');
      cy.confirmCancel();
      cy.get('#confirm-dialog').should('not.exist');
      cy.get('@revokeSession.all').should('have.length', 0);
      cy.get('.alert-success').should('not.exist');
    });

    it('Should revoke only the chosen owner after the confirm and report it', function() {
      cy.contains('[data-cy=user-row]', 'alpha-user').find('[data-cy=session-revoke]').click();
      cy.get('#confirm-dialog').should('be.visible');
      cy.get('[data-cy=confirm-ok]').should('contain.text', 'Force logout');
      cy.confirmOk();
      cy.wait('@revokeSession');
      cy.get('.alert-success').should('contain', 'Sessions revoked for alpha-user.');
      cy.get('@revokeSession.all').should('have.length', 1);
    });

    it('Should show the server error and no success when the revoke is refused', function() {
      cy.intercept({ method: 'DELETE', pathname: `${API}/admin/session/${VICTIM_OWNER}` }, { statusCode: 403, body: { success: false, response: 'revoke_refused' } }).as('refusedRevoke');
      cy.contains('[data-cy=user-row]', 'alpha-user').find('[data-cy=session-revoke]').click();
      cy.confirmOk();
      cy.wait('@refusedRevoke');
      cy.get('.alert-danger').should('contain', 'revoke_refused');
      cy.get('.alert-success').should('not.exist');
    });

    it('Should send nothing, and keep the admin session, when the impersonate confirm is cancelled', function() {
      cy.contains('[data-cy=user-row]', 'alpha-user').find('[data-cy=impersonate]').click();
      cy.get('#confirm-dialog').should('be.visible').and('contain', 'Impersonate User').and('contain', '15 minutes');
      cy.confirmCancel();
      cy.get('@impersonate.all').should('have.length', 0);
      cy.hash().should('eq', '#/app/admin/users');
      cy.get('.impersonation-banner').should('not.exist');
    });

    it('Should show an error and change no identity when the reply has no access_token', function() {
      cy.intercept({ method: 'POST', pathname: `${API}/admin/impersonate` }, { statusCode: 200, body: { success: true, response: {} } }).as('noToken');
      cy.contains('[data-cy=user-row]', 'alpha-user').find('[data-cy=impersonate]').click();
      cy.confirmOk();
      cy.wait('@noToken');
      cy.get('.alert-danger').should('contain', 'Impersonation token missing from server response.');
      cy.hash().should('eq', '#/app/admin/users');
      cy.get('.impersonation-banner').should('not.exist');
      cy.window().should((win) => {
        expect(pinia(win).profile.profile.owner, 'the admin profile is untouched').to.eq(ADMIN_OWNER);
        expect(pinia(win).auth.accessToken, 'the admin token is untouched').to.not.eq(null);
        expect(claimsOf(pinia(win).auth.accessToken).impersonator_owner).to.eq(undefined);
      });
    });

  });

  describe('Impersonation enter -> Exit round-trip leaves no residue (D-04, T-06-08)', function() {

    let aut;
    let profileReads;
    let seenAfterExit;
    let exited;

    // Boot as the admin on the users page. The GET /profile stub answers by WHICH token asks: the
    // impersonation token gets the victim's profile, anything else the admin's. Each read records the
    // profile store as it was at the instant the request left, which is the moment the pre-read reset
    // has to have happened. A recorder registered last sees every call without answering it.
    function boot() {
      aut = null;
      profileReads = [];
      seenAfterExit = [];
      exited = false;
      cy.stubThinxApi({ profile: 'api/profile-admin.json' });
      cy.intercept({ method: 'POST', pathname: `${API}/admin/impersonate` }, { statusCode: 200, body: { success: true, response: { access_token: IMPERSONATION_TOKEN } } }).as('impersonate');
      cy.intercept({ method: 'GET', pathname: `${API}/profile` }, (req) => {
        const impersonated = String(req.headers.authorization || '').includes(IMPERSONATION_TOKEN);
        // `aut` is unset for the app's own boot read, which precedes the window capture.
        profileReads.push({ impersonated, storeAtRequest: aut ? JSON.parse(JSON.stringify(pinia(aut).profile.profile)) : null });
        if (impersonated) req.reply({ statusCode: 200, body: VICTIM_PROFILE });
        else req.reply({ statusCode: 200, fixture: 'api/profile-admin.json' });
      }).as('profileByToken');
      cy.intercept({ pathname: /^\/api\/v2\// }, (req) => {
        if (exited) seenAfterExit.push({ path: new URL(req.url).pathname, impersonated: String(req.headers.authorization || '').includes(IMPERSONATION_TOKEN) });
      });
      cy.visitAppRoute('/app/admin/users', { session: true });
      cy.get('[data-cy=user-row]').should('have.length', 3);
      cy.window().then((win) => { aut = win; });
    }

    function enter() {
      cy.contains('[data-cy=user-row]', 'alpha-user').find('[data-cy=impersonate]').click();
      cy.confirmOk();
      cy.wait('@impersonate').its('request.body').should('deep.eq', { owner: VICTIM_OWNER });
      cy.hash().should('eq', '#/app/dashboard');
    }

    it('Should swap the identity on enter: profile {} before the impersonated read, memory-only token, banner shown', function() {
      boot();
      cy.window().then((win) => {
        expect(pinia(win).auth.accessToken, 'admin token before enter').to.not.eq(null);
        expect(pinia(win).profile.profile.owner).to.eq(ADMIN_OWNER);
      });
      cy.get('[data-cy=nav-admin-users]').should('exist');

      enter();

      cy.get('.impersonation-banner').should('be.visible').and('contain.text', 'Impersonating').and('contain.text', 'alpha-user');
      cy.window().should((win) => {
        const state = pinia(win);
        // The identity is the impersonated one in the store, and the profile is the victim's.
        expect(state.auth.accessToken, 'in-memory impersonation token').to.eq(IMPERSONATION_TOKEN);
        expect(state.auth.refreshToken).to.eq(null);
        expect(state.profile.profile.owner).to.eq(VICTIM_OWNER);
        expect(state.profile.profile.admin).to.eq(false);
        // Memory only: the token is in neither web storage, under any key.
        expect(storageDump(win)).to.not.contain(IMPERSONATION_TOKEN);
        expect(storageDump(win)).to.not.contain('impersonation-signature');
      });
      // The first read carrying the minted token saw an EMPTY profile store: no admin data was left
      // for the router guard or the Sidebar to decide from.
      cy.then(() => {
        const read = profileReads.find((r) => r.impersonated);
        expect(read, 'a profile read with the impersonation token happened').to.not.eq(undefined);
        expect(read.storeAtRequest, 'profile store at the impersonated read').to.deep.eq({});
      });
      // The admin menu is gone for the impersonated, non-admin user.
      cy.get('[data-cy=nav-admin-users]').should('not.exist');
    });

    it('Should leave no admin or impersonated residue after Exit (cookie gone: stays on /login)', function() {
      boot();
      enter();
      cy.get('.impersonation-banner').should('be.visible');
      // The admin's session cookie is gone, so nothing re-hydrates an account after the exit.
      cy.intercept({ method: 'POST', pathname: `${API}/session/token` }, { statusCode: 401, body: { success: false, response: 'no_session' } }).as('noSession');
      cy.then(() => { exited = true; });
      cy.contains('.impersonation-banner button', 'Exit impersonation').click();

      cy.hash().should('eq', '#/login');
      cy.get('.impersonation-banner').should('not.exist');
      cy.window().should((win) => {
        const state = pinia(win);
        expect(state.auth.accessToken, 'access token after exit').to.eq(null);
        expect(state.auth.refreshToken, 'refresh token after exit').to.eq(null);
        expect(state.auth.user, 'user after exit').to.eq(null);
        expect(state.profile.profile, 'profile after exit').to.deep.eq({});
        // Nothing of either identity survives anywhere in the stores or the web storages.
        const held = JSON.stringify([state.auth, state.profile, state.admin]) + storageDump(win);
        expect(held).to.not.contain(IMPERSONATION_TOKEN);
        expect(held).to.not.contain(VICTIM_OWNER + '"');
        expect(held).to.not.contain('alpha@example.test');
      });
      // No request leaves with the impersonation token once the exit was clicked.
      cy.wait(800).then(() => {
        expect(seenAfterExit.filter((c) => c.impersonated), 'requests made with the impersonation token after exit').to.deep.eq([]);
      });
      cy.hash().should('eq', '#/login');
    });

    it('Should not show the admin\'s cached audit and build rows on the impersonated dashboard (WR-01)', function() {
      boot();
      // The admin visits History, which loads their audit and build rows into the cached log stores.
      // The Dashboard reads those stores without refetching, so ENTER has to drop them.
      cy.intercept({ method: 'GET', pathname: `${API}/logs/audit` }, { success: true, response: [{ date: '2026-12-01T10:00:00.000Z', message: 'ADMIN-AUDIT-SECRET' }] }).as('adminAudit');
      cy.intercept({ method: 'GET', pathname: `${API}/logs/build` }, { success: true, response: [{ _id: 'b-admin', build_id: 'b-admin', udid: 'udid-admin', name: 'ADMIN-BUILD-SECRET', state: 'completed', last_update: '2026-12-01T10:05:00.000Z' }] }).as('adminBuild');
      cy.window().then((win) => { win.location.hash = '#/app/history'; });
      cy.wait('@adminAudit');
      cy.wait('@adminBuild');
      cy.window().should((win) => {
        expect(JSON.stringify(pinia(win).auditlog.items), 'admin audit rows cached').to.contain('ADMIN-AUDIT-SECRET');
        expect(JSON.stringify(pinia(win).buildlog.items), 'admin build rows cached').to.contain('ADMIN-BUILD-SECRET');
      });
      // Back to the users page. The impersonated Dashboard refetches the first log pages, but those
      // loaders KEEP the previous rows when a fetch fails, so the failing replies below are exactly
      // the case where only the ENTER reset stands between the admin's rows and the new identity.
      cy.intercept({ method: 'GET', pathname: `${API}/logs/audit` }, { statusCode: 500, body: { success: false, response: 'down' } }).as('victimAudit');
      cy.intercept({ method: 'GET', pathname: `${API}/logs/build` }, { statusCode: 500, body: { success: false, response: 'down' } }).as('victimBuild');
      cy.window().then((win) => { win.location.hash = '#/app/admin/users'; });
      cy.get('[data-cy=user-row]').should('have.length', 3);
      enter();
      cy.wait('@victimAudit');
      cy.wait('@victimBuild');
      cy.get('[data-cy=recent-audit]').should('be.visible').and('not.contain.text', 'ADMIN-AUDIT-SECRET');
      cy.get('[data-cy=recent-builds]').should('be.visible').and('not.contain.text', 'ADMIN-BUILD-SECRET');
      cy.get('[data-cy=recent-audit]').should('contain.text', 'No audit events yet.');
      cy.get('[data-cy=recent-builds]').should('contain.text', 'No builds yet.');
      cy.window().should((win) => {
        const held = JSON.stringify([pinia(win).auditlog, pinia(win).buildlog]);
        expect(held).to.not.contain('ADMIN-AUDIT-SECRET');
        expect(held).to.not.contain('ADMIN-BUILD-SECRET');
      });
    });

    it('Should restore the ADMIN identity from the cookie after Exit, with no impersonated state', function() {
      boot();
      enter();
      cy.get('.impersonation-banner').should('be.visible');
      cy.contains('.impersonation-banner button', 'Exit impersonation').click();

      // The still-valid cookie re-hydrates the admin through /session/token; the reset profile forces a
      // fresh admin read instead of a decision from the victim's.
      cy.window().should((win) => {
        const state = pinia(win);
        expect(state.auth.accessToken, 'a session token is back').to.be.a('string');
        expect(state.auth.accessToken, 'it is not the impersonation token').to.not.eq(IMPERSONATION_TOKEN);
        expect(claimsOf(state.auth.accessToken).impersonator_owner, 'it carries no impersonator claim').to.eq(undefined);
        expect(state.profile.profile.owner, 'the admin profile, not the victim').to.eq(ADMIN_OWNER);
        expect(JSON.stringify(state.profile)).to.not.contain('alpha');
        expect(storageDump(win)).to.not.contain(IMPERSONATION_TOKEN);
      });
      cy.get('.impersonation-banner').should('not.exist');
    });

  });

});
