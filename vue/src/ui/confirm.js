import { h } from 'vue';
import { BButton } from 'bootstrap-vue-next';

// The one confirm dialog (UI-01, C1 as executed in 03-RESEARCH Pattern 1). It replaces the Vue 2
// confirmDialog(vm, ...) / confirmLeave(vm) pair, minus the vm argument, so Options-API pages and
// a beforeRouteLeave guard (both outside setup()) can call it.
//
// The labels are NOT passed as VNodes through okTitle/cancelTitle (those props are strings: a
// VNode renders as JSON text and carries no data-cy hook). BModal renders the "ok" and "cancel"
// slots AS the buttons, so each slot is a functional component that renders the button itself
// and calls scope.ok / scope.cancel. Focus is a selector for the same reason: replacing the
// buttons removes the default button refs that focus: 'cancel' would resolve.
//
// Hooks and id are frozen by the Vue 2 helper: the modal is #confirm-dialog and each label sits
// in a span (data-cy confirm-ok / confirm-cancel) inside its button, so cy.confirmOk() and
// cy.confirmCancel() work unmodified.
export const CONFIRM_DIALOG_ID = 'confirm-dialog';
export const CONFIRM_OK_HOOK = 'confirm-ok';
export const CONFIRM_CANCEL_HOOK = 'confirm-cancel';

// The orchestrator controller API, cached once by installUi(); never resolved per call, because
// the composable throws outside setup().
let modalApi = null;
// One dialog id, one dialog: a second confirm() while one is open resolves false at once.
let open = false;

export function installConfirm(api) {
  modalApi = api;
}

// Resolves true only for an explicit OK. Cancel, Esc, the backdrop, the header X, a second call
// while open and anything that throws (no BApp mounted, a render error) all resolve false.
// Never rejects: fire-and-forget callers have no catch.
export async function confirm(message, options = {}) {
  if (open) return false;
  open = true;
  let controller = null;
  try {
    if (!modalApi) return false;
    const {
      title,
      okTitle = 'OK',
      cancelTitle = 'Cancel',
      okVariant = 'primary',
      cancelVariant = 'secondary',
      autoFocusButton,
      size,
      bodyClass,
    } = options;
    const OkButton = (scope) => h(
      BButton,
      { variant: okVariant, class: 'confirm-ok-btn', onClick: scope.ok },
      () => h('span', { 'data-cy': CONFIRM_OK_HOOK }, okTitle),
    );
    const CancelButton = (scope) => h(
      BButton,
      { variant: cancelVariant, class: 'confirm-cancel-btn', onClick: scope.cancel },
      () => h('span', { 'data-cy': CONFIRM_CANCEL_HOOK }, cancelTitle),
    );
    controller = modalApi.create({
      id: CONFIRM_DIALOG_ID,
      title,
      body: message,
      size,
      bodyClass,
      lazy: true,
      unmountLazy: true,
      noCloseOnBackdrop: false,
      noCloseOnEsc: false,
      slots: { ok: OkButton, cancel: CancelButton },
      focus: autoFocusButton === 'cancel' ? '.confirm-cancel-btn' : '.confirm-ok-btn',
    });
    const event = await controller.show();
    // BApp sets ok to true for the OK button, false for Cancel and null for Esc/backdrop/X.
    return !!event && event.ok === true;
  } catch (_error) {
    return false;
  } finally {
    open = false;
    if (controller) {
      try {
        await controller.destroy();
      } catch (_error) {
        // Nothing left to clean up.
      }
    }
  }
}

// The unsaved-changes confirm used by the route-leave guards. Keep editing is focused, so Enter
// never discards. The strings are the verbatim Vue 2 values (vue/src/utils/confirmLeave.js).
export function confirmLeave() {
  return confirm('You have unsaved changes. Leave anyway?', {
    title: 'Unsaved Changes',
    okVariant: 'warning',
    okTitle: 'Leave without saving',
    cancelTitle: 'Keep editing',
    autoFocusButton: 'cancel',
  });
}

// For setup() callers: the same two module functions.
export function useConfirm() {
  return { confirm, confirmLeave };
}
