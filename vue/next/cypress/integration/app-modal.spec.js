// AppModal + showModal()/hideModal() contract (UI-01, D3-06): lazy and unmount-lazy by default,
// ids drive declarative modals (the useModal().show(id) no-op trap is avoided), @ok keeps
// preventDefault(), `dismissed` is re-emitted after the hidden transition, show()/hide() on the
// component ref. Runs through the Vue 3 oracle against the dev-server harness.

// The harness buttons sit behind an open modal; dispatch the click straight to the element.
const FORCE = { force: true };

describe('AppModal contract (Vue 3)', function() {

  beforeEach(function() {
    cy.viewport(1536, 754);
    cy.visit('/contract/index.html?eager=1');
    cy.get('[data-cy=home]').should('exist');
  });

  describe('lazy defaults', function() {

    it('Should not render a lazy modal until it is shown and unmount it after it is hidden', function() {
      cy.get('#decl-modal').should('not.exist');
      cy.get('[data-cy=decl-body]').should('not.exist');
      cy.get('[data-cy=modal-show]').click();
      cy.get('#decl-modal').should('be.visible');
      cy.get('[data-cy=decl-body]').should('contain.text', 'Declarative body');
      cy.get('[data-cy=modal-hide]').click(FORCE);
      cy.get('#decl-modal').should('not.exist');
      cy.get('[data-cy=decl-body]').should('not.exist');
    });

    it('Should let a page switch both defaults off (the eager modal is rendered while hidden)', function() {
      cy.get('#decl-eager').should('exist').and('not.be.visible');
      cy.get('[data-cy=eager-show]').click();
      cy.get('#decl-eager').should('be.visible');
    });

  });

  describe('showModal(id) / hideModal(id)', function() {

    it('Should open and close a declarative modal by id', function() {
      cy.get('[data-cy=modal-show]').click();
      cy.get('#decl-modal').should('be.visible');
      cy.get('#decl-modal .modal-title').should('have.text', 'Declarative');
      cy.get('[data-cy=modal-hide]').click(FORCE);
      cy.get('#decl-modal').should('not.exist');
    });

    it('Should open and close it again (repeatable)', function() {
      for (let round = 0; round < 3; round += 1) {
        cy.get('[data-cy=modal-show]').click();
        cy.get('#decl-modal').should('be.visible');
        cy.get('[data-cy=modal-hide]').click(FORCE);
        cy.get('#decl-modal').should('not.exist');
      }
    });

    it('Should ignore an id that matches no modal', function() {
      cy.window().then((win) => {
        expect(win.__harness.showModal('no-such-modal')).to.equal(undefined);
        expect(win.__harness.hideModal('no-such-modal')).to.equal(undefined);
      });
    });

  });

  describe('@ok payload', function() {

    it('Should close on ok when the handler leaves the event alone', function() {
      cy.get('[data-cy=modal-show]').click();
      cy.get('#decl-modal').should('be.visible');
      cy.contains('#decl-modal button', 'Create').click();
      cy.get('[data-cy=ok-count]').should('have.text', '1');
      cy.get('#decl-modal').should('not.exist');
    });

    it('Should keep the modal open when the @ok handler calls preventDefault()', function() {
      cy.get('[data-cy=block-ok]').click(FORCE);
      cy.get('[data-cy=modal-show]').click();
      cy.get('#decl-modal').should('be.visible');
      cy.contains('#decl-modal button', 'Create').click();
      cy.get('[data-cy=ok-count]').should('have.text', '1');
      // Still there after a settle: the hide was prevented, not just delayed.
      cy.wait(500);
      cy.get('#decl-modal').should('be.visible');
      // Releasing the block lets the next ok close it.
      cy.get('[data-cy=block-ok]').click(FORCE);
      cy.contains('#decl-modal button', 'Create').click();
      cy.get('[data-cy=ok-count]').should('have.text', '2');
      cy.get('#decl-modal').should('not.exist');
    });

  });

  describe('dismissed', function() {

    it('Should re-emit dismissed once, after the modal has been hidden', function() {
      cy.get('[data-cy=dismissed-count]').should('have.text', '0');
      cy.get('[data-cy=modal-show]').click();
      cy.get('#decl-modal').should('be.visible');
      cy.get('[data-cy=modal-hide]').click(FORCE);
      cy.get('#decl-modal').should('not.exist');
      cy.get('[data-cy=dismissed-count]').should('have.text', '1');
    });

    it('Should re-emit dismissed for a header close as well', function() {
      cy.get('[data-cy=modal-show]').click();
      cy.get('#decl-modal .btn-close').click();
      cy.get('#decl-modal').should('not.exist');
      cy.get('[data-cy=dismissed-count]').should('have.text', '1');
    });

  });

  describe('component ref', function() {

    it('Should expose show() and hide() on the ref', function() {
      cy.get('[data-cy=ref-show]').click();
      cy.get('#ref-modal').should('be.visible');
      cy.get('[data-cy=ref-hide]').click(FORCE);
      cy.get('#ref-modal').should('not.exist');
    });

  });

});
