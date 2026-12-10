// Shell frame contract (AUTH-05, SC3; 03-08). Runs only through the Vue 3 oracle
// (vue/next/scripts/run-oracle.sh); there is no Vue 2 counterpart. It visits the real app's
// /app shell (the Layout the router now resolves) with a stubbed session and profile, so the
// Sidebar and AppFooter render in the ported BS5.3 theme. Every request goes to cy.stubThinxApi()
// or visitApp()'s session-token stub, so nothing reaches a real API host.
//
// The fail-on-[Vue warn] hook from the shared support runs after each test, so a shell that warns
// (a leftover Vue 2 construct, an undefined-to router-link, a missing component) fails here.
//
// Selectors are data-cy hooks and ids only.

const HASH_RE = /^[0-9a-f]{7}$/i;
const API = '/api/v2';

describe('Shell frame (Vue 3)', function() {

  beforeEach(function() {
    cy.viewport(1536, 754);
  });

  describe('Sidebar sections and routes (AUTH-05, SC3)', function() {

    beforeEach(function() {
      cy.stubThinxApi();
      cy.visitApp('/#/app/dashboard', { session: true });
      cy.get('[data-cy=sidebar-logo]').should('be.visible');
    });

    it('Should render the SUMMARY and MANAGEMENT sections with the frozen copy and routes', function() {
      cy.get('[data-cy=sidebar-logo]').should('contain.text', 'THiNX').and('have.attr', 'href', '#/app');
      cy.get('[data-cy=nav-section-summary]').should('contain.text', 'SUMMARY');
      cy.get('[data-cy=nav-section-management]').should('contain.text', 'MANAGEMENT');

      cy.get('[data-cy=nav-dashboard]').should('contain.text', 'Dashboard').and('have.attr', 'href', '#/app/dashboard');
      cy.get('[data-cy=nav-devices]').should('contain.text', 'Devices').and('have.attr', 'href', '#/app/devices');
      cy.get('[data-cy=nav-apikeys]').should('contain.text', 'API Keys').and('have.attr', 'href', '#/app/apikeys');
      cy.get('[data-cy=nav-repositories]').should('contain.text', 'Repositories').and('have.attr', 'href', '#/app/repositories');
      cy.get('[data-cy=nav-history]').should('contain.text', 'History').and('have.attr', 'href', '#/app/history');
      cy.get('[data-cy=nav-settings]').should('contain.text', 'Settings');
    });

    it('Should keep the Settings sub-menu collapsed until the header is clicked, then expand and collapse it', function() {
      // bootstrap-vue-next's <b-collapse> keeps its content mounted and toggles it with v-show
      // (inline display:none), so a collapsed child is present but hidden.
      cy.get('[data-cy=nav-rsakeys]').should('not.be.visible');

      cy.get('[data-cy=nav-settings]').click();
      cy.get('[data-cy=nav-rsakeys]').should('be.visible').and('contain.text', 'Deploy Keys').and('have.attr', 'href', '#/app/rsakeys');
      cy.get('[data-cy=nav-transformers]').should('be.visible').and('contain.text', 'Transformers').and('have.attr', 'href', '#/app/transformers');
      cy.get('[data-cy=nav-enviros]').should('be.visible').and('contain.text', 'Environment Globals').and('have.attr', 'href', '#/app/enviros');
      cy.get('[data-cy=nav-channels]').should('be.visible').and('contain.text', 'Mesh Channels').and('have.attr', 'href', '#/app/channels');
      cy.get('[data-cy=nav-profile]').should('be.visible').and('contain.text', 'My Profile').and('have.attr', 'href', '#/app/profile');

      cy.get('[data-cy=nav-settings]').click();
      cy.get('[data-cy=nav-rsakeys]').should('not.be.visible');
    });

  });

  describe('ADMIN section gating fails closed (AUTH-03, AUTH-05, T-03-14)', function() {

    it('Should show the ADMIN section only for a loaded profile.admin === true', function() {
      cy.stubThinxApi({ profile: 'api/profile-admin.json' });
      cy.visitApp('/#/app/admin/users', { session: true });
      cy.get('[data-cy=sidebar-logo]').should('be.visible');
      cy.location('hash').should('eq', '#/app/admin/users');
      cy.get('[data-cy=nav-section-admin]').should('contain.text', 'ADMIN');
      cy.get('[data-cy=nav-admin-users]').should('contain.text', 'Admin Users').and('have.attr', 'href', '#/app/admin/users');
    });

    it('Should hide the ADMIN section when the profile fetch fails — the {} sentinel fails closed', function() {
      cy.stubThinxApi();
      // The real Header (03-09) fetches the profile once on Layout mount, so the old "nothing has
      // fetched it" setup no longer yields the {} sentinel. Make that one fetch FAIL instead: the
      // Header swallows it (keeps the empty name), the profile store stays the {} sentinel, and the
      // ADMIN nav must still be hidden — fail closed on the sentinel, not only on a loaded non-admin.
      // The fetch-once count itself is covered authoritatively by header.spec.js.
      cy.intercept({ method: 'GET', pathname: `${API}/profile` }, { statusCode: 500, body: {} }).as('getProfileFail');
      cy.visitApp('/#/app/dashboard', { session: true });
      cy.get('[data-cy=sidebar-logo]').should('be.visible');
      cy.wait('@getProfileFail');
      cy.get('[data-cy=nav-section-admin]').should('not.exist');
      cy.get('[data-cy=nav-admin-users]').should('not.exist');
    });

    it('Should hide the ADMIN section for a loaded non-admin profile (admin !== true)', function() {
      // Default profile.json carries admin:false. The admin guard loads it, decides false, and
      // redirects to the dashboard — so the store now holds a LOADED non-admin profile and the
      // ADMIN nav must still be hidden (fail closed on a real profile, not just the sentinel).
      cy.stubThinxApi();
      cy.visitApp('/#/app/admin/users', { session: true });
      cy.location('hash').should('eq', '#/app/dashboard');
      cy.get('[data-cy=sidebar-logo]').should('be.visible');
      cy.get('[data-cy=nav-section-admin]').should('not.exist');
      cy.get('[data-cy=nav-admin-users]').should('not.exist');
    });

  });

  describe('AppFooter hash/year validators (AUTH-05)', function() {

    beforeEach(function() {
      cy.stubThinxApi();
      cy.visitApp('/#/app/dashboard', { session: true });
      cy.get('footer.contentFooter').should('be.visible');
    });

    it('Should render one line with both external links carrying target=_blank and rel=noopener noreferrer', function() {
      cy.get('footer.contentFooter a[target=_blank]').should('have.length', 2);
      cy.get('footer.contentFooter a[target=_blank]').each(($a) => {
        expect($a.attr('rel'), 'rel on external footer link').to.equal('noopener noreferrer');
      });
      cy.get('footer.contentFooter')
        .should('contain.text', 'THiNX Console')
        .and('contain.text', 'THiNX Cloud')
        .and('contain.text', '2018');
    });

    it('Should show a 7-hex build hash with the Build title and a visually-hidden prefix, never dev', function() {
      cy.get('footer.contentFooter .build-hash').should('exist')
        .invoke('attr', 'title').should('match', /^Build [0-9a-f]{7}$/i);
      cy.get('footer.contentFooter .build-hash .visually-hidden').should('contain.text', 'Build');
      cy.get('footer.contentFooter .build-hash').invoke('text').then((text) => {
        expect(text.replace(/build/i, '').trim(), 'the rendered hash is exactly 7 hex').to.match(HASH_RE);
      });
      cy.get('footer.contentFooter').should('not.contain.text', 'dev');
    });

    it('Should show a copyright year greater than 2018 when the build year is valid', function() {
      cy.get('footer.contentFooter').invoke('text').then((text) => {
        const years = (text.match(/20\d\d/g) || []).map(Number).filter((y) => y > 2018);
        expect(years.length, 'a 4-digit year > 2018 is shown after 2018').to.be.greaterThan(0);
      });
    });

  });

});
