// notify() / copied() contract (UI-02): variants, 10 s default and 2 s copy duration, no leaked
// .toast nodes, never rejects. Runs through the Vue 3 oracle against the dev-server harness.
// Visibility is asserted on .toast.show, never on a bare .toast (a hidden toast node stays in the
// DOM until destroyed).
//
// Durations run on cy.clock()/cy.tick() with ONLY Date faked: bootstrap-vue-next counts a toast
// down on requestAnimationFrame by comparing Date.now() with a target, while the show/hide
// transitions need real setTimeout and rAF. A fully faked clock stops the toast from ever hiding.

describe('notify() contract (Vue 3)', function() {

  beforeEach(function() {
    cy.viewport(1536, 754);
    cy.visit('/contract/index.html');
    cy.get('[data-cy=home]').should('exist');
    // Installed after the page loaded, so the countdown's Date.now() is the fake one.
    cy.clock(Date.now(), ['Date']);
  });

  function fire(selector) {
    cy.get(selector).click();
  }

  it('Should keep the default toast for 10 s and then destroy its node', function() {
    fire('[data-cy=notify-default]');
    cy.get('.toast.show').should('have.length', 1).and('contain.text', 'Default toast');
    cy.tick(9000);
    cy.get('.toast.show').should('have.length', 1);
    cy.tick(2500);
    cy.get('.toast').should('not.exist');
  });

  it('Should hide a copied() toast after about 2 s and leave no node', function() {
    fire('[data-cy=copied-open]');
    cy.get('.toast.show').should('have.length', 1).and('contain.text', 'Copied to clipboard');
    cy.tick(1500);
    cy.get('.toast.show').should('have.length', 1);
    cy.tick(2500);
    cy.get('.toast').should('not.exist');
  });

  it('Should map success, error, info and warning to the theme variants', function() {
    const cases = [
      ['[data-cy=notify-default]', 'success'],
      ['[data-cy=notify-error]', 'danger'],
      ['[data-cy=notify-info]', 'info'],
      ['[data-cy=notify-warning]', 'warning'],
    ];
    cases.forEach(([trigger, variant]) => {
      fire(trigger);
      cy.get('.toast.show').should('have.length', 1).and('have.class', `text-bg-${variant}`);
      cy.tick(10500);
      cy.get('.toast').should('not.exist');
    });
  });

  it('Should stack concurrent toasts and destroy each one', function() {
    fire('[data-cy=notify-error]');
    fire('[data-cy=copied-open]');
    cy.get('.toast.show').should('have.length', 2);
    cy.tick(2500);
    cy.get('.toast.show').should('have.length', 1).and('contain.text', 'Error toast');
    cy.tick(8000);
    cy.get('.toast').should('not.exist');
  });

  it('Should resolve void and never reject, even for an unknown type', function() {
    cy.window().then((win) => {
      win.__harness.state.notifyResults.length = 0;
      win.__harness.notify('odd type', { type: 'nonsense', duration: 500 })
        .then((value) => win.__harness.state.notifyResults.push(String(value)));
    });
    cy.get('.toast.show').should('have.length', 1).and('have.class', 'text-bg-success');
    cy.tick(1000);
    cy.window().its('__harness.state.notifyResults').should('deep.equal', ['undefined']);
    cy.get('.toast').should('not.exist');
  });

});
