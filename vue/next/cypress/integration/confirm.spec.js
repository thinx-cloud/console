// confirm() / confirmLeave() contract (UI-01, C1 as corrected by 03-RESEARCH Pattern 1). Runs
// through the Vue 3 oracle against the dev-server harness (contract/index.html), which mounts the
// real src/ui/* primitives. The fail-on-[Vue warn] hook from the shared support runs after every
// test, so any warning fails the test that raised it.
//
// Selectors are ids and data-cy hooks only; no .modal-footer .btn-* selector.

const OPEN = '[data-cy=confirm-open]';
const LEAVE = '[data-cy=confirmleave-open]';
const RESULTS = '[data-cy=confirm-results]';

describe('confirm() contract (Vue 3)', function() {

  beforeEach(function() {
    cy.viewport(1536, 754);
    cy.visit('/contract/index.html');
    cy.get('[data-cy=home]').should('exist');
  });

  function openConfirm() {
    cy.get(OPEN).click();
    cy.get('#confirm-dialog').should('be.visible');
  }

  function expectClosed() {
    cy.get('.modal').should('not.exist');
    cy.get('#confirm-dialog').should('not.exist');
  }

  describe('outcome table', function() {

    it('Should resolve true only for the OK button, with the data-cy hooks inside the buttons', function() {
      openConfirm();
      cy.get('#confirm-dialog .modal-title').should('contain.text', 'Delete');
      cy.get('#confirm-dialog .modal-body').should('contain.text', 'Really delete?');
      cy.get('#confirm-dialog button [data-cy=confirm-ok]').should('contain.text', 'Delete');
      cy.get('#confirm-dialog button [data-cy=confirm-cancel]').should('contain.text', 'Cancel');
      cy.confirmOk();
      cy.get(RESULTS).should('have.text', 'true');
      expectClosed();
    });

    it('Should resolve false for the Cancel button', function() {
      openConfirm();
      cy.confirmCancel();
      cy.get(RESULTS).should('have.text', 'false');
      expectClosed();
    });

    it('Should resolve false for Esc', function() {
      openConfirm();
      // Wait until focus has moved into the dialog (onto OK), or Esc goes to the trigger button.
      cy.focused().should('have.class', 'confirm-ok-btn');
      cy.focused().type('{esc}');
      cy.get(RESULTS).should('have.text', 'false');
      expectClosed();
    });

    it('Should resolve false for a backdrop click', function() {
      openConfirm();
      cy.get('#confirm-dialog').click('topLeft');
      cy.get(RESULTS).should('have.text', 'false');
      expectClosed();
    });

    it('Should resolve false for the header close (X) button', function() {
      openConfirm();
      cy.get('#confirm-dialog .btn-close').click();
      cy.get(RESULTS).should('have.text', 'false');
      expectClosed();
    });

    it('Should resolve a second confirm() while one is open to false and keep the first open', function() {
      openConfirm();
      cy.window().then((win) => win.__harness.confirm('second')).should('eq', false);
      cy.get('#confirm-dialog').should('have.length', 1).and('be.visible');
      cy.confirmOk();
      cy.get(RESULTS).should('have.text', 'true');
      expectClosed();
    });

    it('Should resolve false, never reject, when the options throw, and recover afterwards', function() {
      cy.window().then((win) => win.__harness.confirm('boom', {
        get title() {
          throw new Error('options getter threw');
        },
      })).should('eq', false);
      expectClosed();
      // The single-flight flag was released: the next dialog opens and answers normally.
      openConfirm();
      cy.confirmOk();
      cy.get(RESULTS).should('have.text', 'true');
    });

  });

  describe('lifecycle', function() {

    it('Should leave 0 .modal nodes and no duplicate #confirm-dialog over 5 open/close cycles', function() {
      for (let cycle = 0; cycle < 5; cycle += 1) {
        openConfirm();
        cy.get('#confirm-dialog').should('have.length', 1);
        cy.get('.modal').should('have.length', 1);
        if (cycle % 2 === 0) {
          cy.confirmOk();
        } else {
          cy.confirmCancel();
        }
        expectClosed();
      }
      cy.get(RESULTS).should('have.text', 'true,false,true,false,true');
    });

  });

  describe('confirmLeave() focus contract', function() {

    it('Should carry the verbatim unsaved-changes strings and focus Keep editing', function() {
      cy.get(LEAVE).click();
      cy.get('#confirm-dialog').should('be.visible');
      cy.get('#confirm-dialog .modal-title').should('have.text', 'Unsaved Changes');
      cy.get('#confirm-dialog .modal-body').should('contain.text', 'You have unsaved changes. Leave anyway?');
      cy.get('[data-cy=confirm-ok]').should('have.text', 'Leave without saving');
      cy.get('[data-cy=confirm-cancel]').should('have.text', 'Keep editing');
      // The assertion SPIKE-01 found necessary: prove where focus is before sending a key.
      cy.focused().should('contain.text', 'Keep editing');
      cy.focused().type('{esc}');
      cy.get(RESULTS).should('have.text', 'false');
      expectClosed();
    });

    it('Should resolve false when Enter is pressed on the initially focused Keep editing', function() {
      cy.get(LEAVE).click();
      cy.get('#confirm-dialog').should('be.visible');
      cy.focused().should('contain.text', 'Keep editing');
      cy.focused().type('{enter}');
      cy.get(RESULTS).should('have.text', 'false');
      expectClosed();
    });

    it('Should use the warning variant for the OK button', function() {
      cy.get(LEAVE).click();
      cy.get('[data-cy=confirm-ok]').closest('button').should('have.class', 'btn-warning');
      cy.confirmCancel();
      expectClosed();
    });

  });

  describe('from a beforeRouteLeave guard outside setup()', function() {

    function goToForm() {
      cy.get('[data-cy=goto-form]').click();
      cy.get('[data-cy=form-page]').should('exist');
      cy.location('hash').should('eq', '#/form');
    }

    it('Should stay on the page when the guard dialog is cancelled', function() {
      goToForm();
      cy.get('[data-cy=leave-link]').click();
      cy.get('#confirm-dialog').should('be.visible');
      cy.focused().should('contain.text', 'Keep editing');
      cy.confirmCancel();
      expectClosed();
      cy.location('hash').should('eq', '#/form');
      cy.get('[data-cy=form-page]').should('exist');
    });

    it('Should navigate away when the guard dialog is confirmed', function() {
      goToForm();
      cy.get('[data-cy=leave-link]').click();
      cy.get('#confirm-dialog').should('be.visible');
      cy.confirmOk();
      cy.location('hash').should('eq', '#/');
      cy.get('[data-cy=home]').should('exist');
      expectClosed();
    });

    it('Should not ask at all once the form is clean', function() {
      goToForm();
      cy.get('[data-cy=toggle-dirty]').click();
      cy.get('[data-cy=leave-link]').click();
      cy.location('hash').should('eq', '#/');
      cy.get('#confirm-dialog').should('not.exist');
    });

  });

});
