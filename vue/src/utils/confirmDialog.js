// The one confirm dialog (TEST-01, Phase 1 plan 08). Every $bvModal.msgBoxConfirm site goes
// through here so the OK and Cancel buttons carry the same app-owned hooks:
// data-cy="confirm-ok" / data-cy="confirm-cancel" on a span inside each button (a click on the
// span bubbles to the button), inside a modal with the stable id "confirm-dialog". Specs use
// cy.confirmOk() / cy.confirmCancel() and never a .modal-footer .btn-* selector.
// Phase 3's useConfirm() re-emits the same hooks.
//
// Resolves true only for an explicit OK; Esc, the backdrop, the close button and Cancel
// resolve false (BvTriggerableEvent.ok is null/false for those). A dialog that throws
// rejects, so each caller keeps its own failure handling.

export const CONFIRM_DIALOG_ID = 'confirm-dialog';
export const CONFIRM_OK_HOOK = 'confirm-ok';
export const CONFIRM_CANCEL_HOOK = 'confirm-cancel';

export function confirmDialog(vm, message, options = {}) {
  // A vm without a render helper (a bare object in a unit test) gets plain-text titles.
  const h = typeof vm.$createElement === 'function' ? vm.$createElement : null;
  const label = (text, hook) => (h ? h('span', { attrs: { 'data-cy': hook } }, text) : text);
  const { okTitle = 'OK', cancelTitle = 'Cancel', ...rest } = options;
  return Promise.resolve(vm.$bvModal.msgBoxConfirm(message, {
    ...rest,
    id: CONFIRM_DIALOG_ID,
    okTitle: label(okTitle, CONFIRM_OK_HOOK),
    cancelTitle: label(cancelTitle, CONFIRM_CANCEL_HOOK),
  })).then((answer) => answer === true);
}
