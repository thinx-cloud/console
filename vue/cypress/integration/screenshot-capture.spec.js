// D-04 screenshot capture (07-07). ONE spec, run against BOTH apps, so the only differences between
// the two PNG trees are genuine rendering deltas:
//   Vue 3 : bash vue/next/scripts/run-screenshot-diff.sh   (Vite, 127.0.0.1:3000)
//   Vue 2 : the same script, pointing this spec at the frozen vue-cli server by baseUrl
// The spec lives under vue/next (the Vue 2 tree is frozen) and imports only the frozen shared
// support (cy.stubThinxApi, cy.stubSources, cy.visitAppRoute) through cypress/support/e2e.js.
//
// It is OPT-IN: without the public expose value SCREENSHOT_CAPTURE=1 the whole suite is skipped
// (pending), so the CI oracle job (`cypress/integration/**/*.spec.js`) does not spend time capturing
// or leave PNGs behind. run-screenshot-diff.sh passes `--expose SCREENSHOT_CAPTURE=1`.
//
// Determinism, neutralized at the source rather than hidden by a loose pixelmatch threshold:
//   * fixed 1536x754 viewport and `capture: 'viewport'`, so both PNGs have identical dimensions
//     (below-the-fold content is therefore NOT compared; see 07-07-SUMMARY.md);
//   * the API is fully stubbed with the SAME fixtures on both legs (cy.stubThinxApi), a forged session;
//   * cy.clock(fixedNow, ['Date']) freezes only Date. Timers stay real on purpose: freezing
//     setTimeout would stall route transitions, the toaster and the chart libraries. The forged JWT
//     expiry is derived from the frozen clock, so the session is valid on the page's clock and the
//     refresh timer never overflows setTimeout;
//   * all CSS animation and transition is switched off by an injected stylesheet, the caret is hidden,
//     document.fonts.ready is awaited, and a short settle wait follows;
//   * the dynamic canvases (chart.js Checkins timeline, amCharts DeviceMap), toast containers and
//     relative-time text ("2 months ago") are RECORDED as mask rectangles next to each PNG
//     (<screenshotsFolder>/_regions/<name>.json). screenshot-diff.mjs blanks the union of both legs'
//     rectangles in both images. A masked region is NOT a parity claim about that region.
//
// The viewport is also used by the shared specs (1536x754).

const VIEWPORT = [1536, 754];
// A fixed instant before any real run date; relative times and stats windows derive from it.
const FIXED_NOW = Date.UTC(2026, 11, 1, 12, 0, 0);

// Mask selectors: WebGL/canvas content that differs run to run and across engines, and the toast area.
const MASK_SELECTORS = [
  { kind: 'chartjs-canvas', selector: 'canvas' },
  { kind: 'amcharts-device-map', selector: '.device-map' },
  { kind: 'toast-area', selector: '.b-toaster, .toast-container, .toasted-container, .toast' },
];
// Relative-time cells: a text node that is exactly a dayjs/moment relative phrase.
const RELATIVE_TIME = '^(a few seconds ago|(an?|\\d+) (second|minute|hour|day|week|month|year)s? ago|in (a few seconds|(an?|\\d+) (second|minute|hour|day|week|month|year)s?))$';

const FREEZE_CSS = [
  '*, *::before, *::after {',
  '  animation: none !important;',
  '  transition: none !important;',
  '  caret-color: transparent !important;',
  '  scroll-behavior: auto !important;',
  '}',
].join('\n');

// name = the PNG file name (also the route key in the report).
// profile = fixture override, session = false for the logged-out public pages.
const PAGES = [
  // Public, logged out.
  { name: 'login', route: '/login', session: false, ready: '#username' },
  { name: 'password-reset', route: '/password-reset', session: false, ready: 'body' },
  { name: 'error', route: '/error', session: false, ready: 'body' },
  { name: 'oauth-return', route: '/oauth-return', session: false, ready: 'body' },
  { name: 'not-found-404', route: '/definitely-not-a-route', session: false, ready: 'body' },
  // Authenticated, non-admin.
  { name: 'dashboard', route: '/app/dashboard', ready: '[data-cy=checkins-card]' },
  { name: 'devices', route: '/app/devices', ready: '[data-cy=device-row]' },
  { name: 'device-detail', route: '/app/device/udid-z', ready: '[data-cy=card-device-info]' },
  { name: 'apikeys', route: '/app/apikeys', ready: 'body', apikeys: true },
  { name: 'repositories', route: '/app/repositories', ready: 'body', sources: true },
  { name: 'history-audit', route: '/app/history/audit', ready: 'body' },
  { name: 'history-builds', route: '/app/history/builds', ready: 'body' },
  { name: 'rsakeys', route: '/app/rsakeys', ready: '[data-cy=deploy-key-row]' },
  { name: 'transformers', route: '/app/transformers', ready: '[data-cy=transformer-row]', profile: 'api/profile-transformers.json' },
  { name: 'transformer-editor', route: '/app/transformer/utid-1', ready: 'body', profile: 'api/profile-transformers.json', extraSettle: 800 },
  { name: 'enviros', route: '/app/enviros', ready: 'body' },
  { name: 'channels', route: '/app/channels', ready: 'body' },
  { name: 'profile-tab-profile', route: '/app/profile', ready: '[data-cy=tab-profile]' },
  { name: 'profile-tab-avatar', route: '/app/profile', ready: '[data-cy=tab-profile]', click: '[data-cy=tab-avatar]' },
  { name: 'profile-tab-notifications', route: '/app/profile', ready: '[data-cy=tab-profile]', click: '[data-cy=tab-notifications]' },
  { name: 'profile-tab-account', route: '/app/profile', ready: '[data-cy=tab-profile]', click: '[data-cy=tab-account]' },
  // Admin.
  { name: 'admin-users', route: '/app/admin/users', ready: '[data-cy=users-table]', profile: 'api/profile-admin.json' },
  { name: 'profile-tab-admin', route: '/app/profile', ready: '[data-cy=tab-admin]', profile: 'api/profile-admin.json', click: '[data-cy=tab-admin]' },
  // Key modals.
  {
    name: 'modal-rsakey-rename', route: '/app/rsakeys', ready: '[data-cy=deploy-key-row]',
    open: () => {
      cy.contains('[data-cy=deploy-key-row]', 'Firmware repo key').find('[data-cy=key-rename]').click();
      cy.get('#rsakey-rename-modal').should('be.visible');
    },
  },
  {
    name: 'modal-device-revoke-confirm', route: '/app/devices', ready: '[data-cy=device-row]',
    open: () => {
      cy.contains('[data-cy=device-row]', 'alpha-node').find('[data-cy=row-revoke]').click();
      cy.get('[data-cy=confirm-ok]').should('be.visible');
    },
  },
  {
    name: 'modal-transformer-delete', route: '/app/transformers', ready: '[data-cy=transformer-row]', profile: 'api/profile-transformers.json',
    open: () => {
      cy.contains('[data-cy=transformer-row]', 'passthrough').find('input[data-cy=transformer-select]').check({ force: true });
      cy.get('[data-cy=transformer-bulk-delete]').click();
      cy.get('#transformer-delete-modal').should('be.visible');
    },
  },
  {
    name: 'modal-apikey-create', route: '/app/apikeys', ready: '[data-cy=apikey-add]', apikeys: true,
    open: () => {
      cy.get('[data-cy=apikey-add]').click();
      cy.get('#create-apikey-modal').should('be.visible');
    },
  },
];

// Runs inside the page: collects the mask rectangles (CSS px, relative to the viewport).
function collectMasks(win, selectors, relativeTimeSource) {
  const doc = win.document;
  const rects = [];
  const push = (kind, r) => {
    if (r.width > 0 && r.height > 0) {
      rects.push({ kind, x: Math.floor(r.left), y: Math.floor(r.top), w: Math.ceil(r.width), h: Math.ceil(r.height) });
    }
  };
  selectors.forEach(({ kind, selector }) => {
    doc.querySelectorAll(selector).forEach((el) => push(kind, el.getBoundingClientRect()));
  });
  const re = new win.RegExp(relativeTimeSource, 'i');
  const walker = doc.createTreeWalker(doc.body, win.NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    if (re.test(node.nodeValue.trim())) {
      const range = doc.createRange();
      range.selectNodeContents(node);
      push('relative-time', range.getBoundingClientRect());
    }
    node = walker.nextNode();
  }
  return { viewport: [win.innerWidth, win.innerHeight], devicePixelRatio: win.devicePixelRatio, masks: rects };
}

describe('Screenshot capture (D-04, opt-in: --expose SCREENSHOT_CAPTURE=1)', function() {

  before(function() {
    if (!Cypress.expose('SCREENSHOT_CAPTURE')) this.skip();
  });

  // Warm the dev server (RESEARCH Pitfall 3): a cold Vite dependency optimizer reloads the page once,
  // which would corrupt whichever capture came first. One throwaway visit absorbs it.
  it('warms the dev server (no capture)', function() {
    cy.viewport(VIEWPORT[0], VIEWPORT[1]);
    cy.stubThinxApi();
    cy.visit('/');
    cy.get('body').should('exist');
    cy.wait(4000);
  });

  PAGES.forEach((page) => {
    it(`captures ${page.name}`, function() {
      cy.viewport(VIEWPORT[0], VIEWPORT[1]);
      cy.stubThinxApi(page.profile ? { profile: page.profile } : {});
      if (page.sources) cy.stubSources();
      if (page.apikeys) {
        cy.intercept({ method: 'GET', pathname: '/api/v2/apikey' }, {
          statusCode: 200,
          body: { success: true, response: [
            { name: 'fixture-name-aaaaaaaaaa1', hash: 'fixture-hash-1', alias: 'Build Key' },
            { name: 'fixture-name-bbbbbbbbbb2', hash: 'fixture-hash-2', alias: 'Device Key' },
          ] },
        });
      }

      // Date only (see header). The session lifetime is relative to the frozen clock.
      cy.clock(FIXED_NOW, ['Date']);
      const lifetime = Math.round((FIXED_NOW - Date.now()) / 1000) + 3600;
      cy.visitAppRoute(page.route, page.session === false ? {} : { session: { expiresInSeconds: lifetime } });

      cy.get(page.ready, { timeout: 20000 }).should('exist');
      if (page.click) cy.get(page.click).click();
      if (page.open) page.open();

      // Neutralize animation, then let fonts and layout settle.
      cy.document().then((doc) => {
        const style = doc.createElement('style');
        style.setAttribute('data-screenshot-freeze', '');
        style.textContent = FREEZE_CSS;
        doc.head.appendChild(style);
        return doc.fonts.ready;
      });
      cy.wait(1200 + (page.extraSettle || 0));

      cy.window().then((win) => collectMasks(win, MASK_SELECTORS, RELATIVE_TIME)).then((regions) => {
        const folder = Cypress.config('screenshotsFolder');
        cy.writeFile(`${folder}/_regions/${page.name}.json`, { name: page.name, route: page.route, ...regions });
      });

      cy.screenshot(page.name, { capture: 'viewport', overwrite: true, blackout: [], scale: false });
    });
  });
});
