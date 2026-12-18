// History tab-by-id + deep-link (HIST-01/HIST-02, Phase 6 tracer, D-02). The frozen shared
// history.spec.js covers URL reflection after a hard load at /app/history; this own Vue 3 spec is the
// discriminator for the wrapper binding: the route is the source of truth for the active tab (bound
// by AppTabs v-model:id, not by index), so a deep link lands on the right tab and a tab click
// pushes the route name. It uses the frozen support layer only (cy.stubThinxApi, cy.visitAppRoute
// with a forged session). The fail-on-[Vue warn] hook and the securitypolicyviolation listener
// (support/e2e.js) run after every test, so a warning or a CSP break fails the test that raised it.
describe('History tab-by-id and deep links (Vue 3)', function() {

  beforeEach(function() {
    cy.viewport(1536, 754);
    cy.stubThinxApi();
  });

  function loaded() {
    cy.get('.page-title').should('contain', 'History');
    cy.get('[data-cy=audit-row]').should('have.length', 4);
  }

  it('Should activate the Build Log tab on a deep link to /app/history/builds', function() {
    cy.visitAppRoute('/app/history/builds', { session: true });
    cy.get('.page-title').should('contain', 'History');
    cy.get('[data-cy=tab-build-log]').should('have.attr', 'aria-selected', 'true');
    cy.get('[data-cy=tab-audit-log]').should('have.attr', 'aria-selected', 'false');
    cy.get('[data-cy=pane-build]').should('be.visible');
    cy.get('[data-cy=pane-audit]').should('not.be.visible');
    cy.get('[data-cy=build-row]').should('have.length', 3);
    cy.hash().should('eq', '#/app/history/builds');
  });

  it('Should activate the Audit Log tab on a deep link to /app/history/audit', function() {
    cy.visitAppRoute('/app/history/audit', { session: true });
    loaded();
    cy.get('[data-cy=tab-audit-log]').should('have.attr', 'aria-selected', 'true');
    cy.get('[data-cy=tab-build-log]').should('have.attr', 'aria-selected', 'false');
    cy.get('[data-cy=pane-audit]').should('be.visible');
    cy.get('[data-cy=pane-build]').should('not.be.visible');
    cy.hash().should('eq', '#/app/history/audit');
  });

  it('Should redirect /app/history to the Audit tab', function() {
    cy.visitAppRoute('/app/history', { session: true });
    loaded();
    cy.hash().should('eq', '#/app/history/audit');
    cy.get('[data-cy=tab-audit-log]').should('have.attr', 'aria-selected', 'true');
  });

  it('Should push the route name when a tab is clicked, in both directions', function() {
    cy.visitAppRoute('/app/history/audit', { session: true });
    loaded();
    cy.get('[data-cy=tab-build-log]').click();
    cy.hash().should('eq', '#/app/history/builds');
    cy.get('[data-cy=tab-build-log]').should('have.attr', 'aria-selected', 'true');
    cy.get('[data-cy=pane-build]').should('be.visible');
    cy.get('[data-cy=tab-audit-log]').click();
    cy.hash().should('eq', '#/app/history/audit');
    cy.get('[data-cy=tab-audit-log]').should('have.attr', 'aria-selected', 'true');
    cy.get('[data-cy=pane-audit]').should('be.visible');
  });

  it('Should follow the route (browser back) because the route, not the tab order, is the source of truth', function() {
    cy.visitAppRoute('/app/history/audit', { session: true });
    loaded();
    cy.get('[data-cy=tab-build-log]').click();
    cy.hash().should('eq', '#/app/history/builds');
    cy.go('back');
    cy.hash().should('eq', '#/app/history/audit');
    cy.get('[data-cy=tab-audit-log]').should('have.attr', 'aria-selected', 'true');
    cy.get('[data-cy=pane-audit]').should('be.visible');
  });

});

// 06-02: the Vue-3-only paths the frozen history.spec.js does not reach. Query hydration (the shared
// spec never opens a deep link WITH filters), the inline expand / View wiring on hostile text, and
// the build-table paging retry (the shared spec retries the audit table only).
describe('History filters, inline expand and paging (Vue 3)', function() {

  beforeEach(function() {
    cy.viewport(1536, 754);
    cy.stubThinxApi();
  });

  describe('filter hydration from the URL query (D-02)', function() {

    it('Should hydrate the date range and flag filter from a deep link and write changes back', function() {
      // audit-log.json: 09-18 danger, 09-17 warning, 09-16 info, 09-10 info.
      cy.visitAppRoute('/app/history/audit?from=2026-09-15&to=2026-09-18&flags=danger,warning', { session: true });
      cy.get('.page-title').should('contain', 'History');
      cy.get('[data-cy=pane-audit] [data-cy=date-from]').should('have.value', '2026-09-15');
      cy.get('[data-cy=pane-audit] [data-cy=date-to]').should('have.value', '2026-09-18');
      cy.get('[data-cy=flag-filter] input[value=danger]').should('be.checked');
      cy.get('[data-cy=flag-filter] input[value=warning]').should('be.checked');
      cy.get('[data-cy=flag-filter] input[value=info]').should('not.be.checked');
      cy.get('[data-cy=audit-row]').should('have.length', 2);
      cy.get('[data-cy=audit-row]').should('not.contain', 'User logged in');
      // The filtered range shows up on the Build Log tab too (one shared state).
      cy.get('[data-cy=pane-build] [data-cy=date-from]').should('have.value', '2026-09-15');

      // A change writes back to the hash query; the route itself stays on the audit tab.
      cy.get('[data-cy=flag-filter] input[value=warning]').uncheck({ force: true });
      cy.hash().should('contain', 'flags=danger');
      cy.hash().should('not.contain', 'warning');
      cy.hash().should('contain', 'from=2026-09-15');
      cy.hash().should('match', /^#\/app\/history\/audit\?/);
      cy.get('[data-cy=audit-row]').should('have.length', 1);

      // Restoring the defaults and clearing the dates removes every filter key from the URL.
      cy.get('[data-cy=flag-filter] input[value=warning]').check({ force: true });
      cy.get('[data-cy=flag-filter] input[value=info]').check({ force: true });
      cy.get('[data-cy=pane-audit] [data-cy=date-from]').clear();
      cy.get('[data-cy=pane-audit] [data-cy=date-to]').clear();
      cy.hash().should('eq', '#/app/history/audit');
      cy.get('[data-cy=audit-row]').should('have.length', 4);
    });

    it('Should treat hostile query values as inert filter text, never markup', function() {
      cy.visitAppRoute('/app/history/audit?from=%3Cscript%3Ewindow.__pwn%3D1%3C%2Fscript%3E&flags=%3Cimg%20src%3Dx%20onerror%3Dwindow.__pwn%3D1%3E,danger', { session: true });
      cy.get('.page-title').should('contain', 'History');
      // Only the real flag matches; the junk flag selects nothing and renders nowhere.
      cy.get('[data-cy=audit-row]').should('have.length', 1);
      cy.get('[data-cy=pane-audit] img').should('not.exist');
      cy.get('[data-cy=pane-audit] script').should('not.exist');
      cy.window().then((win) => { expect(win.__pwn).to.equal(undefined); });
    });

    it('Should land on the builds tab with the date range applied', function() {
      // build-log.json: zephyr-01 09-18, the other two earlier.
      cy.visitAppRoute('/app/history/builds?from=2026-09-18', { session: true });
      cy.get('[data-cy=tab-build-log]').should('have.attr', 'aria-selected', 'true');
      cy.get('[data-cy=build-row]').should('have.length', 1);
      cy.get('[data-cy=build-row]').should('contain', 'zephyr-01');
      cy.get('[data-cy=pane-build] [data-cy=date-from]').should('have.value', '2026-09-18');
    });

  });

  describe('inline build-log expand and the row View action (D-02)', function() {

    const hostileLog = '<img src=x onerror=window.__pwn=1> ' + 'x'.repeat(500);

    // build-log row shapes: a normal log-bearing row with a >400-char log carrying hostile markup,
    // a short log row, and a row with no _id / build_id / log at all (nothing to open).
    function stubHostileBuilds() {
      cy.intercept({ method: 'GET', pathname: '/api/v2/logs/build' }, {
        success: true,
        response: [
          {
            _id: 'h-1', name: '<img src=x onerror=window.__pwn=1>', state: 'completed',
            log: [{ build_id: 'h-1', udid: 'u-1', alias: 'hostile', state: 'completed', last_update: '2026-09-18T09:30:00.000Z',
              log: [{ udid: 'u-1', alias: 'hostile', state: 'completed', last_update: '2026-09-18T09:30:00.000Z', contents: hostileLog }] }],
          },
          {
            _id: 'h-2', name: 'short-log', state: 'completed',
            log: [{ build_id: 'h-2', udid: 'u-2', alias: 'short-log', state: 'completed', last_update: '2026-09-17T09:30:00.000Z',
              log: [{ udid: 'u-2', alias: 'short-log', state: 'completed', last_update: '2026-09-17T09:30:00.000Z', contents: 'tiny log' }] }],
          },
          { name: 'ghost-row', state: 'completed', last_update: '2026-09-16T09:30:00.000Z' },
        ],
      }).as('getBuildLogHostile');
      cy.intercept({ method: 'GET', pathname: '/api/v2/logs/build/h-1' }, {
        success: true, response: { contents: 'detail for h-1' },
      }).as('getBuildDetailH1');
    }

    function openBuilds() {
      cy.visitAppRoute('/app/history/builds', { session: true });
      cy.get('[data-cy=build-row]').should('have.length', 3);
    }

    it('Should expand a long log to the full text, re-truncate on collapse, and keep hostile text inert', function() {
      stubHostileBuilds();
      openBuilds();
      cy.get('[data-cy=build-expand]').should('have.length', 1);
      cy.get('[data-cy=build-row]').first().within(() => {
        cy.get('[data-cy=build-log-pre]').invoke('text').then((collapsed) => {
          // 400 characters plus the ellipsis; the 500 x tail is cut off.
          expect(collapsed.length).to.equal(401);
          expect(collapsed.endsWith('…')).to.equal(true);
          cy.get('[data-cy=build-expand]').should('contain', 'Expand').click();
          cy.get('[data-cy=build-log-pre]').invoke('text').should('have.length', hostileLog.length);
          cy.get('[data-cy=build-expand]').should('contain', 'Collapse').click();
          cy.get('[data-cy=build-log-pre]').invoke('text').should('have.length', collapsed.length);
          cy.get('[data-cy=build-expand]').should('contain', 'Expand');
        });
        // The hostile markup is text: it is readable, it is not an element.
        cy.get('[data-cy=build-log-pre]').should('contain', '<img src=x onerror=window.__pwn=1>');
        cy.get('[data-cy=build-log-pre] img').should('not.exist');
      });
      cy.get('[data-cy=pane-build] img').should('not.exist');
      cy.get('[data-cy=pane-build] script').should('not.exist');
      cy.window().then((win) => { expect(win.__pwn).to.equal(undefined); });
    });

    it('Should show an em dash, not the dialog opener, on a log-less row', function() {
      stubHostileBuilds();
      openBuilds();
      cy.contains('[data-cy=build-row]', 'ghost-row').within(() => {
        cy.get('[data-cy=build-open-log]').should('not.exist');
        cy.get('[data-cy=build-log-pre]').should('not.exist');
        cy.get('[data-cy=build-no-log]').should('contain', '—').and('contain', 'No build log');
      });
      cy.contains('[data-cy=build-row]', 'ghost-row').should('not.have.class', 'build-row');
      // Log-bearing rows carry the class and the opener with its per-build label.
      cy.contains('[data-cy=build-row]', 'short-log').should('have.class', 'build-row');
      cy.get('[data-cy=build-open-log]').should('have.length', 2);
      cy.get('[data-cy=build-open-log]').first().should('have.attr', 'aria-label', 'View build log h-1');
      // Clicking the log-less row opens nothing.
      cy.contains('[data-cy=build-row]', 'ghost-row').click();
      cy.get('[data-cy=full-build-log]').should('not.exist');
      cy.get('.modal.show').should('not.exist');
    });

    it('Should open the one shared dialog from the View action, once, on that build', function() {
      stubHostileBuilds();
      openBuilds();
      cy.get('[data-cy=build-open-log]').first().click();
      cy.wait('@getBuildDetailH1');
      cy.get('[data-cy=full-build-log]').should('have.length', 1).and('contain', 'detail for h-1');
      // Exactly one dialog exists in the app: History mounts none of its own.
      cy.get('.modal.show').should('have.length', 1);
      cy.get('[data-cy=build-log-close]').click();
      cy.get('.modal.show').should('not.exist');
      // Expand did not open it (the row-click shortcut skips controls inside the row).
      cy.get('[data-cy=build-expand]').click();
      cy.get('.modal.show').should('not.exist');
    });

  });

  describe('Load more retry on the build table (LOG-03/04)', function() {

    // Same two-page stub shape as the shared spec: no cursor = first page, a cursor = Load more;
    // `failures` cursor requests answer 500 before page 2 is served.
    function stubPagedBuilds(failures) {
      let failed = 0;
      cy.intercept({ method: 'GET', pathname: '/api/v2/logs/build' }, (req) => {
        const cursor = new URL(req.url).searchParams.get('cursor');
        if (!cursor) {
          req.reply({ fixture: 'api/build-log-page1.json' });
        } else if (failed < failures) {
          failed += 1;
          req.reply({ statusCode: 500, body: { success: false, response: 'stub_page_error' } });
        } else {
          req.reply({ fixture: 'api/build-log-page2.json' });
        }
      }).as('getBuildLogPaged');
    }

    function cursorCalls() {
      return cy.get('@getBuildLogPaged.all').then((calls) =>
        calls.filter((call) => new URL(call.request.url).searchParams.get('cursor')));
    }

    it('Should keep rows and the button after a failed page and append the same page on retry', function() {
      stubPagedBuilds(1);
      cy.visitAppRoute('/app/history/builds', { session: true });
      cy.get('[data-cy=build-row]').should('have.length', 2);
      cy.get('[data-cy=build-load-more]').should('be.visible').click();
      cy.get('[data-cy=build-load-more-error]')
        .should('be.visible')
        .and('have.attr', 'role', 'alert')
        .and('have.text', "Couldn't load older entries. Select Load more to try again.");
      cy.get('[data-cy=build-row]').should('have.length', 2);
      cy.get('[data-cy=build-load-more]').should('be.visible').and('not.have.attr', 'aria-disabled');
      cy.get('[data-cy=build-paging-status]').should('have.text', '');

      cy.get('[data-cy=build-load-more]').click();
      cy.get('[data-cy=build-row]').should('have.length', 3);
      cy.get('[data-cy=build-load-more-error]').should('not.exist');
      cy.get('[data-cy=build-load-more]').should('not.exist');
      cy.get('[data-cy=build-paging-status]').should('have.text', 'Loaded 1 more entry. All 3 entries loaded.');
      cursorCalls().should((calls) => {
        expect(calls).to.have.length(2);
        calls.forEach((call) => {
          expect(new URL(call.request.url).searchParams.get('cursor')).to.eq('build-cursor-2');
        });
      });
    });

    it('Should keep Load more reachable while a build filter matches nothing', function() {
      stubPagedBuilds(0);
      cy.visitAppRoute('/app/history/builds?from=2026-12-01', { session: true });
      cy.get('[data-cy=pane-build]').should('contain', 'No loaded entries match these filters.');
      cy.get('[data-cy=build-row]').should('not.exist');
      cy.get('[data-cy=build-load-more]').should('be.visible');
      cy.get('[data-cy=build-filter-hint]').should('have.text', 'Filtering 2 loaded entries; older entries exist.');
      cy.get('[data-cy=audit-load-more]').should('not.exist');
    });

  });

});
