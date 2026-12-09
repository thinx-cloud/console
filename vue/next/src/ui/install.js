import { useModal, useToast } from 'bootstrap-vue-next';
import { installConfirm } from './confirm.js';
import { installNotify } from './notify.js';
import { installModal } from './modal.js';

// The one place the orchestrator composables are resolved. They throw outside setup() (they
// inject the registry that app.use(createBootstrap()) provides), and confirm()/notify() run from
// route guards and Options-API handlers, so each is resolved ONCE through the app's context and
// handed to the module that caches it. Call after createBootstrap() and the Rollbar plugin,
// before the router.
export function installUi(app) {
  const modalApi = app.runWithContext(() => useModal());
  const toastApi = app.runWithContext(() => useToast());
  installConfirm(modalApi);
  installModal(modalApi);
  installNotify(toastApi);
}
