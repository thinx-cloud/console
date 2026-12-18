// Toasts over the bootstrap-vue-next orchestrator (UI-02). Replaces this.$toasted.show(text,
// { type, duration }) and the global vue-toasted default of 10 s.

// The controller API, cached once by installUi(); never resolved per call (the composable throws
// outside setup()).
let toastApi = null;

const VARIANT = { success: 'success', error: 'danger', info: 'info', warning: 'warning' };

export const DEFAULT_DURATION = 10000;
export const COPIED_DURATION = 2000;

export function installNotify(api) {
  toastApi = api;
}

// Resolves when the toast is gone, and never rejects. destroy() runs in finally: a hidden toast
// node otherwise stays in the DOM at opacity 0.
export async function notify(message, { type = 'success', duration = DEFAULT_DURATION } = {}) {
  let controller = null;
  try {
    if (!toastApi) return;
    controller = toastApi.create({
      body: message,
      variant: VARIANT[type] || 'success',
      modelValue: duration,
    });
    await controller.show();
  } catch (_error) {
    // Fire-and-forget callers have no catch.
  } finally {
    if (controller) {
      try {
        await controller.destroy();
      } catch (_error) {
        // Nothing left to clean up.
      }
    }
  }
}

export const copied = (message = 'Copied to clipboard') =>
  notify(message, { type: 'success', duration: COPIED_DURATION });

// For setup() callers: the same two module functions.
export function useNotify() {
  return { notify, copied };
}
