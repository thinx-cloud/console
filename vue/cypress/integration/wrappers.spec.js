// AppAlert / AppTabs+AppTab / AppCheckbox+AppCheckboxGroup contract (UI-03, C3-C5). Written before
// the wrappers (03-RESEARCH Pattern 5: the BAlert/BTabs/BFormCheckbox interplay is MEDIUM
// confidence until a test pins it). Runs through the Vue 3 oracle against the dev-server harness
// (contract/index.html#/wrappers); the shared fail-on-[Vue warn] hook runs after every test, so a
// warning from any wrapper fails the test that raised it.
//
// Selectors are data-cy hooks and ids only; no .nav-tabs .nav-link or .btn-* selector.

const BASE = '/contract/index.html#/wrappers';
// The checkbox <input> may be styled out of view by the theme; the toggle is dispatched on it.
const FORCE = { force: true };

describe('wrappers contract (Vue 3)', function() {

  beforeEach(function() {
    cy.viewport(1536, 754);
    cy.visit(BASE);
    cy.get('[data-cy=wrappers]').should('exist');
  });

  describe('AppAlert', function() {

    const ALERT = '[data-cy=alert-a]';
    const CLOSE = '[data-cy=alert-a] button[aria-label=Close]';
    const COUNT = '[data-cy=alert-dismissed-count]';

    it('Should render with variant, class and data-cy passthrough and a close control', function() {
      cy.get(ALERT).should('be.visible')
        .and('have.class', 'alert-danger')
        .and('have.class', 'alert-sm')
        .and('contain.text', 'Alert A message');
      cy.get(ALERT).invoke('attr', 'role').should('eq', 'alert');
      cy.get(CLOSE).should('exist');
    });

    it('Should emit dismissed exactly once on the close click and hide itself', function() {
      cy.get(CLOSE).click();
      cy.get(ALERT).should('not.be.visible');
      cy.get(COUNT).should('have.text', '1');
      // nothing else fires dismissed later (the parent clearing `show` must not loop)
      cy.wait(300);
      cy.get(COUNT).should('have.text', '1');
    });

    it('Should re-show when show goes false -> true after a dismissal, and dismiss again', function() {
      cy.get(CLOSE).click();
      cy.get(ALERT).should('not.be.visible');
      cy.get('[data-cy=alert-show]').click();
      cy.get(ALERT).should('be.visible').and('contain.text', 'Alert A message');
      cy.get(CLOSE).click();
      cy.get(ALERT).should('not.be.visible');
      cy.get(COUNT).should('have.text', '2');
    });

    it('Should hide on show=false from the parent without emitting dismissed', function() {
      cy.get('[data-cy=alert-hide]').click();
      cy.get(ALERT).should('not.be.visible');
      cy.get(COUNT).should('have.text', '0');
      cy.get('[data-cy=alert-show]').click();
      cy.get(ALERT).should('be.visible');
      cy.get(COUNT).should('have.text', '0');
    });

    it('Should show no close control when it is not dismissible', function() {
      cy.get('[data-cy=alert-static]').should('be.visible')
        .and('have.class', 'alert-success')
        .and('contain.text', 'Not dismissible');
      cy.get('[data-cy=alert-static] button').should('not.exist');
    });

    it('Should work as a v-if alert (the parent removes it on dismissed)', function() {
      cy.get('[data-cy=alert-vif]').should('be.visible').and('have.class', 'alert-warning');
      cy.get('[data-cy=alert-vif] button[aria-label=Close]').click();
      cy.get('[data-cy=alert-vif]').should('not.exist');
      cy.get('[data-cy=vif-dismissed-count]').should('have.text', '1');
      cy.get('[data-cy=vif-toggle]').click();
      cy.get('[data-cy=alert-vif]').should('be.visible');
    });

  });

  describe('AppTabs / AppTab', function() {

    const INDEX = '[data-cy=tab-index]';
    const ID = '[data-cy=tab-id]';

    it('Should activate the first tab and forward the title-link and pane hooks', function() {
      cy.get('[data-cy=tab-one]').should('have.attr', 'aria-selected', 'true').and('contain.text', 'One');
      cy.get('[data-cy=pane-one]').should('be.visible').and('have.attr', 'id', 't-one').and('contain.text', 'Pane one');
      cy.get('[data-cy=pane-admin]').should('not.be.visible');
      cy.get('[data-cy=tab-admin]').should('have.attr', 'aria-controls', 't-admin');
      // the kebab Vue 2 spelling (title-link-attributes) is accepted too
      cy.get('[data-cy=tab-three]').should('have.attr', 'aria-controls', 't-three');
      cy.get(INDEX).should('have.text', '0');
      cy.get(ID).should('have.text', 't-one');
    });

    it('Should track v-model:index (number) and v-model:id (string) on a tab click', function() {
      cy.get('[data-cy=tab-admin]').click();
      cy.get('[data-cy=pane-admin]').should('be.visible');
      cy.get('[data-cy=tab-admin]').should('have.attr', 'aria-selected', 'true');
      cy.get(INDEX).should('have.text', '1');
      cy.get(ID).should('have.text', 't-admin');
    });

    it('Should move to the tab when the parent sets the index', function() {
      cy.get('[data-cy=set-index-2]').click();
      cy.get('[data-cy=pane-three]').should('be.visible');
      cy.get('[data-cy=tab-three]').should('have.attr', 'aria-selected', 'true');
      cy.get(ID).should('have.text', 't-three');
    });

    it('Should move to the tab when the parent sets the id', function() {
      cy.get('[data-cy=set-id-three]').click();
      cy.get('[data-cy=pane-three]').should('be.visible');
      cy.get('[data-cy=tab-three]').should('have.attr', 'aria-selected', 'true');
      cy.get(INDEX).should('have.text', '2');
    });

    it('Should keep the other tabs ids stable when a conditional tab goes away and comes back', function() {
      cy.get('[data-cy=admin-toggle]').click();
      cy.get('[data-cy=tab-admin]').should('not.exist');
      cy.get('[data-cy=pane-admin]').should('not.exist');
      cy.get('[data-cy=tab-three]').should('have.attr', 'aria-controls', 't-three');
      cy.get('[data-cy=tab-three]').click();
      cy.get('[data-cy=pane-three]').should('be.visible').and('have.attr', 'id', 't-three');
      cy.get(ID).should('have.text', 't-three');
      // by id, not index: three is now the second tab
      cy.get(INDEX).should('have.text', '1');
      cy.get('[data-cy=admin-toggle]').click();
      cy.get('[data-cy=tab-admin]').should('have.attr', 'aria-controls', 't-admin');
      cy.get('[data-cy=tab-three]').should('have.attr', 'aria-controls', 't-three');
      cy.get('[data-cy=pane-three]').should('have.attr', 'id', 't-three');
      cy.get(ID).should('have.text', 't-three');
    });

  });

  describe('AppCheckbox / AppCheckboxGroup', function() {

    const CHANGES = '[data-cy=cb-changes]';
    const changes = () => cy.get(CHANGES).invoke('text').then((text) => JSON.parse(text));

    it('Should pass data-cy and aria-label through to the input and render the slot text', function() {
      cy.get('[data-cy=cb-single]').should('match', 'input[type=checkbox]')
        .and('have.attr', 'aria-label', 'Single');
      cy.get('label').contains('Single').should('exist');
    });

    it('Should emit change(true) then change(false), never an Event, and re-emit native-change', function() {
      cy.get('[data-cy=cb-single]').click(FORCE);
      cy.get('[data-cy=cb-checked]').should('have.text', 'true');
      cy.get('[data-cy=cb-single]').click(FORCE);
      cy.get('[data-cy=cb-checked]').should('have.text', 'false');
      changes().then((list) => {
        expect(list).to.deep.equal([
          { name: 'single', kind: 'boolean', value: true },
          { name: 'single', kind: 'boolean', value: false },
        ]);
        list.forEach((entry) => expect(entry.kind).not.to.equal('Event'));
      });
      cy.get('[data-cy=cb-native-count]').should('have.text', '2');
    });

    it('Should pass disabled to the input so the browser blocks toggling, with no change emitted', function() {
      // A scripted force-click can still flip a disabled box (the browser only blocks real input), so the
      // contract is that disabled reaches the <input> and nothing was emitted; cb-single stays usable.
      cy.get('[data-cy=cb-disabled]').should('be.disabled').and('not.be.checked');
      cy.get('[data-cy=cb-single]').should('not.be.disabled');
      cy.get(CHANGES).should('have.text', '[]');
    });

    it('Should honour value / unchecked-value', function() {
      cy.get('[data-cy=cb-mode-value]').should('have.text', 'off');
      cy.get('[data-cy=cb-mode]').click(FORCE);
      cy.get('[data-cy=cb-mode-value]').should('have.text', 'on');
      cy.get('[data-cy=cb-mode]').click(FORCE);
      cy.get('[data-cy=cb-mode-value]').should('have.text', 'off');
      changes().then((list) => {
        expect(list).to.deep.equal([
          { name: 'mode', kind: 'string', value: 'on' },
          { name: 'mode', kind: 'string', value: 'off' },
        ]);
      });
    });

    it('Should still toggle and emit the value with no v-model bound', function() {
      cy.get('[data-cy=cb-free]').click(FORCE).should('be.checked');
      cy.get('[data-cy=cb-free]').click(FORCE).should('not.be.checked');
      changes().then((list) => {
        expect(list).to.deep.equal([
          { name: 'free', kind: 'boolean', value: true },
          { name: 'free', kind: 'boolean', value: false },
        ]);
      });
    });

    it('Should emit the new array when v-model is an array and value marks the entry', function() {
      cy.get('[data-cy=cb-array-a]').click(FORCE);
      cy.get('[data-cy=cb-array-b]').click(FORCE);
      cy.get('[data-cy=cb-selected]').should('have.text', '["a","b"]');
      cy.get('[data-cy=cb-array-a]').click(FORCE);
      cy.get('[data-cy=cb-selected]').should('have.text', '["b"]');
      changes().then((list) => {
        expect(list.map((entry) => entry.kind)).to.deep.equal(['array', 'array', 'array']);
        expect(list.map((entry) => entry.value)).to.deep.equal([['a'], ['a', 'b'], ['b']]);
      });
    });

    it('Should emit the array of selected values from the group, never an Event', function() {
      cy.get('[data-cy=cb-group]').should('have.attr', 'role', 'group');
      cy.get('[data-cy=cb-group] input[type=checkbox]').should('have.length', 3);
      cy.get('[data-cy=cb-group] input[type=checkbox]').eq(0).click(FORCE);
      cy.get('[data-cy=cb-group] input[type=checkbox]').eq(2).click(FORCE);
      cy.get('[data-cy=cb-group-value]').should('have.text', '["x","z"]');
      cy.get('[data-cy=cb-group] input[type=checkbox]').eq(0).click(FORCE);
      cy.get('[data-cy=cb-group-value]').should('have.text', '["z"]');
      changes().then((list) => {
        expect(list.map((entry) => entry.value)).to.deep.equal([['x'], ['x', 'z'], ['z']]);
        list.forEach((entry) => {
          expect(entry.name).to.equal('group');
          expect(entry.kind).to.equal('array');
        });
      });
    });

  });

});
