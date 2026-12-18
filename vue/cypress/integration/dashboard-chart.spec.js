// Dashboard check-ins timeline (DASH-03, Phase 6d, SC4): the own Vue 3 spec for what the frozen shared
// dashboard.spec.js cannot pin. That spec only asserts that a <canvas> exists and that the range
// buttons change class; it says nothing about chart.js 4 actually painting, the range window
// re-rendering, or the CSP. This spec asserts, through the frozen support layer only (cy.stubThinxApi,
// cy.visitApp with a forged session):
//  - the canvas is painted (non-transparent pixels), not just present;
//  - the 7 / 31 / 365 day selector re-renders the chart (the canvas bitmap changes with the window);
//  - zero securitypolicyviolation events while chart.js 4 renders, under a page that REALLY enforces
//    a script-src without 'unsafe-eval' (the Vite dev server sends no CSP, so the spec injects the
//    production script-src as a <meta> into the document) with a control proving that policy bites;
//  - no console.error and (via support/e2e.js) no [Vue warn]; a stats reply with no timeline shows
//    the empty copy instead of throwing.
// The fail-on-[Vue warn] hook and the securitypolicyviolation listener (support/e2e.js) also run after
// every test. Every value is a synthetic fixture.
const API = '/api/v2';
// The production console policy's script-src, reduced to what matters here: same-origin scripts only,
// and NO 'unsafe-eval' (vue/default.conf; tests/security/csp.cjs forbids it).
const SCRIPT_CSP = "script-src 'self'";
const DAY = 24 * 60 * 60 * 1000;

const stats = (checkins) => ({
  success: true,
  response: {
    DEVICE_CHECKIN: [42],
    DEVICE_NEW: [5],
    DEVICE_REVOCATION: [2],
    BUILD_STARTED: [7],
    BUILD_SUCCESS: [6],
    timeline: checkins === null ? undefined : { CHECKINS: checkins },
  },
});

// Check-ins relative to now, so every range window holds a different number of points:
// 7 days -> 2 (today, 3 days ago); 31 days -> 3 (+12 days ago); 365 days -> 5 (+100, +300 days ago).
const spread = () => [0, 3, 12, 100, 300].map((ago) => ({ date: new Date(Date.now() - ago * DAY).toISOString() }));

describe('Dashboard check-ins timeline (Vue 3, chart.js 4)', function() {

  beforeEach(function() {
    cy.viewport(1536, 754);
    cy.stubThinxApi();
    // Enforce the production script-src on the document itself. The Vite dev server sends no CSP
    // header, so without this the violation listener could never fire and the gate would be vacuous.
    cy.intercept({ method: 'GET', pathname: '/' }, (req) => {
      req.continue((res) => {
        res.body = String(res.body).replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="${SCRIPT_CSP}">`);
      });
    });
  });

  const useStats = (checkins) => {
    cy.intercept({ method: 'GET', pathname: API + '/stats' }, stats(checkins)).as('getStats');
  };

  // A hard load with a console.error spy and a CSP violation recorder.
  const visit = ({ swallowCsp = false } = {}) => {
    cy.visitApp('/#/app/dashboard', {
      session: true,
      onBeforeLoad(win) {
        cy.spy(win.console, 'error').as('consoleError');
        win.__cspViolations = [];
        win.document.addEventListener('securitypolicyviolation', (e) => {
          win.__cspViolations.push(e.violatedDirective);
          // Only the control test provokes a violation on purpose; keep it away from the global gate.
          if (swallowCsp) e.stopImmediatePropagation();
        });
      },
    });
    cy.get('[data-cy=checkins-card]').should('be.visible');
  };
  const noViolations = () => {
    cy.get('@consoleError').should('not.have.been.called');
    cy.window().its('__cspViolations').should('have.length', 0);
  };

  const canvas = () => cy.get('[data-cy=checkins-card] canvas');
  // The bitmap of the chart, as a string we can compare between ranges.
  const bitmap = () => canvas().then(($c) => $c[0].toDataURL());
  // chart.js animates updates for about a second (default 1000ms); let it finish before reading pixels.
  const settled = () => cy.wait(1300);

  describe('the CSP gate bites (control)', function() {

    it('Should block eval on the page, so a clean chart render below is a real result', function() {
      useStats(spread());
      visit({ swallowCsp: true });
      cy.window().then((win) => {
        expect(() => win.eval('1 + 1')).to.throw();
        expect(() => new win.Function('return 1')).to.throw();
      });
      cy.window().its('__cspViolations').should('include', 'script-src');
    });

  });

  describe('render and range selector (DASH-03)', function() {

    it('Should paint the timeline canvas with chart.js 4, with no CSP violation', function() {
      useStats(spread());
      visit();
      canvas().should('have.length', 1).and(($c) => {
        expect($c[0].width, 'canvas width').to.be.greaterThan(100);
        expect($c[0].height, 'canvas height').to.be.greaterThan(100);
      });
      settled();
      canvas().then(($c) => {
        const { data } = $c[0].getContext('2d').getImageData(0, 0, $c[0].width, $c[0].height);
        let painted = 0;
        let fill = 0;
        for (let i = 0; i < data.length; i += 4) {
          const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
          if (a !== 0) painted += 1;
          // The area under the line: the dataset's rgba(53,152,220,0.1) is a faint blue, alpha ~25.
          if (a > 10 && a < 60 && b > 150 && b > g && g > r) fill += 1;
        }
        expect(painted, 'non-transparent pixels (axes, grid, line)').to.be.greaterThan(500);
        // Without the Filler plugin registered chart.js draws the line but silently drops this area.
        expect(fill, 'area-fill pixels (Filler registered)').to.be.greaterThan(2000);
      });
      noViolations();
    });

    it('Should re-render the chart for the 7, 31 and 365 day windows', function() {
      useStats(spread());
      visit();
      settled();
      bitmap().then((seven) => {
        cy.get('[data-cy=chart-range-31]').click();
        cy.get('[data-cy=chart-range-31]').should('have.class', 'btn-primary');
        canvas().should(($c) => expect($c[0].toDataURL(), '31 days differs from 7').not.to.equal(seven));
        settled();
        bitmap().then((thirtyOne) => {
          cy.get('[data-cy=chart-range-365]').click();
          cy.get('[data-cy=chart-range-365]').should('have.class', 'btn-primary');
          canvas().should(($c) => expect($c[0].toDataURL(), '365 days differs from 31').not.to.equal(thirtyOne));
          settled();
          cy.get('[data-cy=chart-range-7]').click();
          cy.get('[data-cy=chart-range-7]').should('have.class', 'btn-primary');
          canvas().should(($c) => expect($c[0].toDataURL(), 'back to 7 days differs from 365').not.to.equal(thirtyOne));
          settled();
          // Same window, same data: the render is deterministic, so it matches the first 7-day paint.
          canvas().should(($c) => expect($c[0].toDataURL(), 'back to 7 days matches the first 7-day paint').to.equal(seven));
        });
      });
      cy.get('[data-cy=checkins-card] canvas').should('have.length', 1);
      noViolations();
    });

    it('Should show the empty copy, not a chart, when the stats carry no timeline', function() {
      useStats(null);
      visit();
      cy.get('[data-cy=checkins-card]').should('contain', 'No check-in data for this range.');
      cy.get('[data-cy=checkins-card] canvas').should('not.exist');
      // The range buttons still respond with nothing to draw.
      cy.get('[data-cy=chart-range-365]').click().should('have.class', 'btn-primary');
      cy.get('[data-cy=checkins-card]').should('contain', 'No check-in data for this range.');
      noViolations();
    });

    it('Should treat a hostile timeline record as inert data', function() {
      useStats([{ date: '<img src=x onerror=alert(1)>' }, { date: null }, null, { date: new Date().toISOString() }]);
      visit();
      canvas().should('have.length', 1);
      cy.get('[data-cy=checkins-card] img').should('not.exist');
      noViolations();
    });

  });

  describe('recent widgets render server text inertly (DASH-04, DASH-05)', function() {

    const HOSTILE = '<img src=x onerror="window.__pwned=1"><script>window.__pwned=2</script>';

    it('Should show hostile audit messages and build names as text, never as markup', function() {
      cy.intercept({ method: 'GET', pathname: API + '/logs/audit' }, {
        success: true,
        response: [{ date: '2026-09-18T09:00:00.000Z', message: HOSTILE, flags: ['danger'] }],
      }).as('getAuditLog');
      cy.intercept({ method: 'GET', pathname: API + '/logs/build' }, {
        success: true,
        response: [{ _id: 'build-h', build_id: 'build-h', udid: 'udid-h', name: HOSTILE, state: 'completed', last_update: '2026-09-18T09:30:00.000Z' }],
      }).as('getBuildLog');
      useStats(spread());
      visit();
      cy.get('[data-cy=recent-audit] tbody tr').should('have.length', 1).and('contain.text', '<img src=x');
      cy.get('[data-cy=recent-builds] tbody tr').should('have.length', 1).and('contain.text', '<img src=x');
      cy.get('[data-cy=recent-audit] img, [data-cy=recent-builds] img, [data-cy=recent-audit] script, [data-cy=recent-builds] script').should('not.exist');
      cy.window().its('__pwned').should('be.undefined');
      noViolations();
    });

    it('Should keep Download inert for a build the API has no artifact for (parity, no new capability)', function() {
      useStats(spread());
      // The API answers 200 with a JSON envelope when no artifact exists; the handler logs and stops.
      cy.intercept({ method: 'POST', pathname: API + '/build/artifacts' }, { success: false, response: 'no artifact' }).as('artifacts');
      cy.visitApp('/#/app/dashboard', {
        session: true,
        onBeforeLoad(win) { cy.spy(win.console, 'error').as('consoleError'); },
      });
      cy.get('[data-cy=build-download]').should('have.length', 3).first().click();
      cy.wait('@artifacts').its('request.body').should('have.all.keys', 'owner', 'udid', 'build_id');
      // No file is offered: the only console.error is the handler's own "Download failed" line.
      cy.get('@consoleError').should('have.been.calledWithMatch', 'Download failed:');
      cy.get('a[download]').should('not.exist');
    });

  });

});
