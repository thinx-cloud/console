// ImpersonationBanner countdown contract (AUTH-05, D3-06, SC3; 03-09, TDD). Runs only through the
// Vue 3 oracle (vue/next/scripts/run-oracle.sh) against the real /app Layout, which mounts the real
// ImpersonationBanner. The access token is forged with the impersonator_owner claim and delivered
// through a stubbed POST /session/token, so nothing reaches a real API host. The fail-on-[Vue warn]
// hook from the shared support runs after each test, so any Vue warning fails the spec.
//
// Time is controlled with cy.clock(NOW, ['Date']) (Date only, like notify.spec: the banner's
// setInterval stays a real 1000 ms timer, so a setInterval/clearInterval tracker installed in
// onBeforeLoad can prove the interval is cleared on unmount — the leak gate). cy.tick moves the
// faked Date; the real interval fire then recomputes the countdown, which Cypress retries onto.

const API = '/api/v2';
// A fixed, 1000-divisible epoch so Math.floor(NOW/1000) is exact.
const NOW = Date.UTC(2026, 0, 1, 0, 0, 0);
const NOW_SECONDS = Math.floor(NOW / 1000);

function b64(obj) {
  // Plain btoa (NOT base64url): the lib/jwt decoder is JSON.parse(atob(segment)), same as the
  // session stub's forgeJwt.
  return btoa(JSON.stringify(obj));
}

// A valid-at-boot access token carrying the impersonator_owner claim and expiring expInSeconds
// after NOW. The decoder never logs it.
function forgeImpersonation(expInSeconds) {
  return [
    b64({ alg: 'HS256', typ: 'JWT' }),
    b64({ owner: 'admin-0', username: 'victim-user', impersonator_owner: 'admin-0', iat: NOW_SECONDS, exp: NOW_SECONDS + expInSeconds }),
    'test-signature',
  ].join('.');
}

// A setInterval/clearInterval tracker. `live` is the set of live interval ids; `byId` keeps each
// interval's delay and a per-id callback count (kept after clear, for history). The dev server and
// Cypress keep their own background intervals alive, so the leak assertions diff the live set across
// the unmount to isolate the banner's own 1000 ms interval rather than expecting an empty set.
// Installed before the app boots so the banner's created() interval is wrapped. cy.clock here fakes
// only Date, so window.setInterval is the native one this wraps (not the sinon fake).
function installTracker(win) {
  win.__intervals = { live: new Set(), byId: new Map() };
  const realSet = win.setInterval.bind(win);
  const realClear = win.clearInterval.bind(win);
  win.setInterval = function (fn, ms, ...args) {
    const wrapped = function () {
      const entry = win.__intervals.byId.get(id);
      if (entry) entry.ticks += 1;
      return fn.apply(this, arguments);
    };
    const id = realSet(wrapped, ms, ...args);
    win.__intervals.byId.set(id, { ms, ticks: 0 });
    win.__intervals.live.add(id);
    return id;
  };
  win.clearInterval = function (id) {
    win.__intervals.live.delete(id);
    return realClear(id);
  };
}

// The pinia profile store state, reached through the mounted app.
function profileState(win) {
  return win.document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value.profile;
}

// Boot /app/dashboard with an impersonation session: the boot guard exchanges the stubbed
// POST /session/token for the forged token, so the banner mounts decoded.
function visitImpersonation(expInSeconds) {
  cy.clock(NOW, ['Date']);
  cy.stubThinxApi();
  const token = forgeImpersonation(expInSeconds);
  cy.intercept({ method: 'POST', pathname: `${API}/session/token` }, {
    statusCode: 200,
    body: { success: true, response: token },
  }).as('sessionToken');
  cy.visitApp('/#/app/dashboard', { onBeforeLoad: installTracker });
}

describe('ImpersonationBanner (Vue 3)', function() {

  beforeEach(function() {
    cy.viewport(1536, 754);
  });

  it('Should render only when the token carries impersonator_owner', function() {
    // A normal (non-impersonation) session: the banner is absent (v-if false).
    cy.stubThinxApi();
    cy.visitApp('/#/app/dashboard', { session: true });
    cy.get('[data-cy=settings-dropdown]').should('exist');
    cy.get('.impersonation-banner').should('not.exist');
  });

  it('Should show the target and a MM:SS countdown, decoded from the token', function() {
    visitImpersonation(125);
    cy.get('.impersonation-banner')
      .should('be.visible')
      .and('contain.text', 'Impersonating')
      .and('contain.text', 'victim-user')
      .and('contain.text', '02:05');
    cy.get('.impersonation-banner').contains('button', 'Exit impersonation').should('be.visible');
  });

  it('Should tick the countdown down every second (MM:SS, zero-padded)', function() {
    visitImpersonation(125);
    cy.get('.impersonation-banner').should('contain.text', '02:05');
    cy.tick(1000);
    cy.get('.impersonation-banner').should('contain.text', '02:04');
    cy.tick(1000);
    cy.get('.impersonation-banner').should('contain.text', '02:03');
  });

  it('Should stay visible (re-decoded) across /app navigation', function() {
    visitImpersonation(125);
    cy.get('.impersonation-banner').should('be.visible');
    cy.get('[data-cy=nav-devices]').click();
    cy.location('hash').should('eq', '#/app/devices');
    cy.get('.impersonation-banner').should('be.visible').and('contain.text', 'victim-user');
  });

  it('Should clear its interval on unmount — no live timer and a constant callback count (leak gate)', function() {
    visitImpersonation(125);
    cy.get('.impersonation-banner').should('be.visible');
    // The banner's 1000 ms interval is live and ticking while mounted.
    cy.window().its('__intervals.live.size').should('be.gte', 1);
    cy.tick(1000);
    cy.get('.impersonation-banner').should('contain.text', '02:04');

    // Snapshot the live set while the banner is mounted.
    cy.window().then((win) => { win.__liveMounted = [...win.__intervals.live]; });

    // Unmount the Layout (and the banner) by navigating to a public, non-Layout route in-app (hash
    // change, so the window and the tracker survive).
    cy.window().then((win) => { win.location.hash = '#/error'; });
    cy.get('.impersonation-banner').should('not.exist');

    // Diff the live set across the unmount: exactly one interval — the banner's 1000 ms countdown —
    // was cleared by beforeUnmount (background dev-server/Cypress intervals persist in both sets).
    cy.window().then((win) => {
      const after = new Set(win.__intervals.live);
      const removed = win.__liveMounted.filter((id) => !after.has(id));
      expect(removed.length, 'exactly the banner interval was cleared on unmount').to.equal(1);
      expect(win.__intervals.byId.get(removed[0]).ms, 'the cleared interval ran at 1000ms').to.equal(1000);
      win.__bannerId = removed[0];
      win.__baselineTicks = win.__intervals.byId.get(removed[0]).ticks;
    });

    // The cleared interval must never fire again: its own callback count stays constant.
    cy.tick(5000);
    cy.wait(1300); // real time; a leaked 1 s interval would have fired ~1 time by now
    cy.window().then((win) => {
      expect(win.__intervals.byId.get(win.__bannerId).ticks, 'no callbacks from the cleared interval').to.equal(win.__baselineTicks);
    });
  });

  it('Should auto-exit exactly once at 00:00, resetting the profile to {} and routing to /login', function() {
    visitImpersonation(3);
    cy.get('.impersonation-banner').should('be.visible').and('contain.text', '00:03');
    // The real Header loads the profile first; wait for it so the reset below is distinguishable
    // from "never loaded".
    cy.window().should((win) => {
      expect(Object.keys(profileState(win).profile).length, 'profile is loaded before exit').to.be.greaterThan(0);
    });
    // Snapshot the live interval set while the banner is still mounted.
    cy.window().then((win) => { win.__liveMounted = [...win.__intervals.live]; });

    cy.tick(3000);
    // The countdown reaches 00:00 and exit() clears the session and routes to /login.
    cy.location('hash').should('eq', '#/login');
    cy.get('.impersonation-banner').should('not.exist');
    // exit() reset the impersonated profile so it does not survive the exit (WR-01).
    cy.window().should((win) => {
      expect(profileState(win).profile, 'impersonated profile reset on exit').to.deep.equal({});
    });

    // The banner interval was cleared on unmount, and exit() (guarded) does not re-fire: its own
    // callback count stays constant and the profile stays reset.
    cy.window().then((win) => {
      const after = new Set(win.__intervals.live);
      const removed = win.__liveMounted.filter((id) => !after.has(id));
      expect(removed.length, 'exactly the banner interval was cleared on exit').to.equal(1);
      win.__bannerId = removed[0];
      win.__baselineTicks = win.__intervals.byId.get(removed[0]).ticks;
    });
    cy.tick(5000);
    cy.wait(1300);
    cy.window().then((win) => {
      expect(win.__intervals.byId.get(win.__bannerId).ticks, 'the cleared interval does not re-fire').to.equal(win.__baselineTicks);
      expect(profileState(win).profile, 'profile stays reset; exit did not re-fire').to.deep.equal({});
    });
    cy.location('hash').should('eq', '#/login');
  });

});
