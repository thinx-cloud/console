// Declarative modals (<AppModal id="...">) driven by id.
//
// The composable's own show('id') and hide(undefined, 'id') are SILENT NO-OPS on a declarative modal in
// bootstrap-vue-next 1.2.4: the modal exposes its id as a computed ref and the lookup compares it
// without unwrapping (SPIKE-01 F1/F2). get(id) resolves the registered instance correctly, so
// these two helpers go through it. They replace this.$bvModal.show('id') / .hide('id'), which
// have 14 and 17 call sites in the Vue 2 pages. A modal driven by v-model needs neither.

// The controller API, cached once by installUi().
let modalApi = null;

export function installModal(api) {
  modalApi = api;
}

export function showModal(id) {
  return modalApi ? modalApi.get(id)?.show() : undefined;
}

export function hideModal(id) {
  return modalApi ? modalApi.get(id)?.hide() : undefined;
}
