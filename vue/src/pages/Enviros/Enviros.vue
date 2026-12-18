<template>
  <div>
    <b-breadcrumb>
      <b-breadcrumb-item active>Settings</b-breadcrumb-item>
    </b-breadcrumb>
    <h1 class="page-title">
      Settings - <span class="fw-semi-bold">Environment Globals</span>
    </h1>

    <div class="settings-add">
      <b-button variant="success" data-cy="enviro-add" @click="openCreate"><i class="fa fa-plus" aria-hidden="true"></i><span class="button-text">Add Variable</span></b-button>
    </div>

    <AppAlert v-if="error" variant="danger" show dismissible @dismissed="error = null">{{ error }}</AppAlert>
    <AppAlert v-if="loadFailed" variant="danger" show data-cy="enviros-load-error">Could not load environment variables. Refresh to retry.</AppAlert>

    <p>Global environment variables are available to all your devices during firmware builds.</p>

    <!-- Bulk delete (D-16, UI-T23): its own right-aligned row above the table. -->
    <div v-if="!loading && !loadFailed && items.length" class="bulk-toolbar" role="toolbar" aria-label="Selected environment variables">
      <b-button size="sm" variant="danger" data-cy="enviro-bulk-delete" :disabled="!selectedKeys.length || bulkDeleting" @click="deleteSelected">
        <i class="fa fa-trash" aria-hidden="true"></i><span class="button-text">{{ bulkLabel }}</span>
      </b-button>
    </div>

    <!-- Page-local table (UI-T19, UI-T20): rows keyed by the variable name; values are never listed. -->
    <div v-if="loading" role="status">Loading…</div>
    <div v-else-if="!loadFailed" class="table-responsive">
      <table class="table table-striped enviros-table">
        <caption class="visually-hidden">Environment variables</caption>
        <thead>
          <tr><th><span class="visually-hidden">Select</span></th><th>Key</th><th>Actions</th></tr>
        </thead>
        <tbody>
          <tr v-for="item in items" :key="item.label" data-cy="enviro-row">
            <td><AppCheckbox v-model="selectedKeys" :value="item.label" :aria-label="'Select ' + item.label" :disabled="isDeleting(item)" data-cy="enviro-select" /></td>
            <td><span class="enviro-key" :title="item.label" data-cy="enviro-key">{{ item.label }}</span></td>
            <td class="actions-cell">
              <IconButton icon="fa fa-pencil" label="Edit value" :disabled="isDeleting(item)" data-cy="enviro-edit" @click="openEdit(item)" />
            </td>
          </tr>
          <tr v-if="!items.length">
            <td colspan="3">No environment variables yet. Add one with Add Variable.</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Edit value (ENV-01, D-03, UI-T21, UI-T22): the current value is never shown, and the
         typed one stays inside this field (no toast, no error text, no log line). The footer is
         the AppModal #footer slot. -->
    <AppModal id="enviro-edit-modal" :title="'Change value of ' + editKey" title-class="text-break" @shown="focusValue" @hide="onEditHide" @hidden="onEditHidden">
      <b-form id="enviro-edit-form" class="dialog-stack" @submit.prevent="saveEdit">
        <div class="dialog-field">
          <span id="enviro-edit-key-label" class="dialog-label">Key</span>
          <p class="enviro-edit-key" aria-labelledby="enviro-edit-key-label" data-cy="enviro-edit-key">{{ editKey }}</p>
        </div>
        <div class="dialog-field">
          <label for="enviro-edit-value" class="dialog-label">New value</label>
          <b-form-input id="enviro-edit-value" ref="valueInput" v-model="editValue" autocomplete="off" spellcheck="false" :disabled="editSaving" aria-describedby="enviro-edit-feedback enviro-edit-help" data-cy="enviro-edit-value" />
          <p id="enviro-edit-feedback" class="dialog-feedback" aria-live="polite" data-cy="enviro-edit-feedback">{{ editError }}</p>
          <p id="enviro-edit-help" class="dialog-help">The current value is never shown. The new value replaces it when you save.</p>
        </div>
      </b-form>
      <template #footer>
        <b-button variant="default" :disabled="editSaving" data-cy="enviro-edit-keep" @click="closeEdit">Keep current value</b-button>
        <b-button variant="success" type="submit" form="enviro-edit-form" :disabled="!editValue.trim() || editSaving" data-cy="enviro-edit-save">{{ editSaving ? 'Saving…' : 'Save value' }}</b-button>
      </template>
    </AppModal>

    <!-- Add dialog (UI-T24): a listed key is refused, so Add never replaces a value silently;
         changing a value is Edit value's job. Its errors stay in its own feedback line. -->
    <AppModal id="create-enviro-modal" title="Add Environment Variable" ok-title="Add variable" ok-variant="success" cancel-title="Close without adding" cancel-variant="default" :ok-disabled="adding" @ok="create">
      <b-form-group label="Key" label-for="enviro-key">
        <b-form-input id="enviro-key" v-model="form.key" placeholder="e.g. WIFI_SSID" required aria-describedby="enviro-add-feedback" />
      </b-form-group>
      <b-form-group label="Value" label-for="enviro-value">
        <b-form-input id="enviro-value" v-model="form.value" placeholder="e.g. MyNetwork" required aria-describedby="enviro-add-feedback" />
      </b-form-group>
      <p id="enviro-add-feedback" class="dialog-feedback" aria-live="polite" data-cy="enviro-add-feedback">{{ addError }}</p>
    </AppModal>
  </div>
</template>

<script>
import { mapState, mapActions } from 'pinia';
import IconButton from '@/components/IconButton/IconButton.vue';
import AppAlert from '@/ui/AppAlert.vue';
import AppCheckbox from '@/ui/AppCheckbox.vue';
import AppModal from '@/ui/AppModal.vue';
import { confirm } from '@/ui/confirm.js';
import { showModal, hideModal } from '@/ui/modal.js';
import { notify } from '@/ui/notify.js';
import { useEnvirosStore } from '@/stores/enviros.js';

// MGMT-04, ported at strict parity from vue/src/pages/Enviros/Enviros.vue (D-01, D-02). The page
// keeps a plain <table> (never List). Only the variable names are listed: a value is write-only
// and never read back, shown, retained or logged (T-05-11). The page load uses loadItems, which
// throws on any failed answer, never fetchItems, which would swallow a refused reply.
export default {
  name: 'Enviros',
  components: { IconButton, AppAlert, AppCheckbox, AppModal },
  data() {
    return {
      items: [],
      selectedKeys: [],
      loading: true,
      loadFailed: false,
      error: null,
      form: { key: '', value: '' },
      adding: false,
      addError: null,
      editKey: '',
      editValue: '',
      editSaving: false,
      editError: null,
      confirming: false,
      bulkDeleting: false,
      deletingKeys: [],
    };
  },
  computed: {
    bulkLabel() {
      if (this.bulkDeleting) return 'Deleting…';
      return this.selectedKeys.length ? 'Delete selected (' + this.selectedKeys.length + ')' : 'Delete selected';
    },
  },
  created() {
    this.$watch(() => this.$route.params, () => { this.loadData(); }, { immediate: true });
  },
  methods: {
    ...mapState(useEnvirosStore, { getItems: 'getItems' }),
    ...mapActions(useEnvirosStore, { loadEnviros: 'loadItems', createItem: 'createItem', deleteItems: 'deleteItems' }),
    openCreate() {
      if (!this.adding) this.addError = null;
      showModal('create-enviro-modal');
    },
    // Add (UI-T24): an empty key or value keeps OK a no-op; a trimmed key that is already
    // listed is refused with nothing sent, because the PUT would replace its value. Without
    // a loaded list that cannot be checked, so the list is read first and Add refuses when it
    // still cannot be read. One click sends one request; the page alert is not used.
    async create(bvModalEvt) {
      bvModalEvt.preventDefault();
      if (this.adding) return;
      const key = this.form.key.trim();
      const value = this.form.value.trim();
      if (!key || !value) return;
      this.adding = true;
      this.addError = null;
      try {
        if (this.loading || this.loadFailed) await this.loadData();
        if (this.loadFailed) { this.addError = 'Could not add the variable. Try again.'; return; }
        if (this.items.some((item) => item.label === key)) {
          this.addError = 'A variable with this key already exists. Use Edit value to change it.';
          return;
        }
        let result = null;
        try {
          result = await this.createItem({ key, value });
        } catch (e) { result = null; }
        if (result && result.success) {
          this.form = { key: '', value: '' };
          hideModal('create-enviro-modal');
          if (result.refreshed === false) await this.loadData();
          else this.showItems(this.getItems());
          return;
        }
        this.addError = 'Could not add the variable. Try again.';
      } finally { this.adding = false; }
    },
    // Bulk delete (D-16, UI-T23): one plain confirmation that names every selected variable,
    // with the cancel button focused. `confirming` makes a click a no-op while it is open,
    // `bulkDeleting` and `deletingKeys` while the request runs, so one confirmation sends one
    // DELETE /api/v2/env. The names are passed as plain text, never as markup. confirm()
    // resolves false on Cancel, Esc, the backdrop and the header X, and never rejects.
    async deleteSelected() {
      if (this.confirming || this.bulkDeleting) return;
      const names = this.items.map((item) => item.label).filter((name) => this.selectedKeys.includes(name) && !this.deletingKeys.includes(name));
      if (!names.length) return;
      const one = names.length === 1;
      const text = one
        ? 'Delete the variable "' + names[0] + '"? This cannot be undone. Firmware builds will no longer receive it.'
        : 'Delete ' + names.length + ' variables (' + names.join(', ') + ')? This cannot be undone. Firmware builds will no longer receive them.';
      this.confirming = true;
      let confirmed = false;
      try {
        confirmed = await confirm(text, {
          title: 'Confirm Delete', okVariant: 'danger', okTitle: one ? 'Delete variable' : 'Delete variables',
          cancelTitle: one ? 'Keep variable' : 'Keep variables', autoFocusButton: 'cancel', bodyClass: 'text-break' });
      } catch (e) { confirmed = false; }
      finally { this.confirming = false; }
      if (!confirmed || this.bulkDeleting) return;
      const failure = one ? 'Could not delete the variable. Try again.' : 'Could not delete the variables. Try again.';
      this.bulkDeleting = true;
      this.deletingKeys = names.slice();
      this.error = null;
      try {
        const result = await this.deleteItems(names);
        if (result && result.success) {
          this.selectedKeys = [];
          if (result.refreshed === false) await this.loadData();
          else this.showItems(this.getItems());
          return;
        }
        this.error = failure;
        await this.loadData();
      } catch (e) {
        this.error = failure;
        await this.loadData();
      } finally {
        this.bulkDeleting = false;
        this.deletingKeys = [];
      }
    },
    // Edit value (D-03): the field opens empty on every open, and an earlier error is cleared.
    openEdit(item) {
      this.editKey = item.label;
      this.editValue = '';
      this.editError = null;
      showModal('enviro-edit-modal');
    },
    closeEdit() {
      hideModal('enviro-edit-modal');
    },
    // The text input behind the ref (BFormInput exposes its element, not always focus()).
    valueField() {
      const input = this.$refs.valueInput;
      const el = input && (input.element || input.$el);
      if (!el) return null;
      return el.tagName === 'INPUT' ? el : el.querySelector('input');
    },
    focusValue() {
      const el = this.valueField();
      if (el && typeof el.focus === 'function') el.focus();
    },
    // Esc, the backdrop and the header close are ignored while the request runs (UI-T22).
    onEditHide(evt) {
      if (this.editSaving) evt.preventDefault();
    },
    // The typed value never outlives the dialog.
    onEditHidden() {
      this.editValue = '';
      this.editError = null;
    },
    // One PUT /api/v2/env replaces the value in one write (D-01, made exact-key by 46-01).
    // A failure keeps the dialog open with the typed value and reloads the list (D-04); the
    // copy names the key only, never the value, and the toast is a fixed sentence.
    async saveEdit() {
      if (this.editSaving) return;
      const key = this.editKey;
      const value = this.editValue.trim();
      if (!key || !value) return;
      this.editSaving = true;
      this.editError = null;
      let result = null;
      try {
        result = await this.createItem({ key, value });
      } catch (e) { result = null; }
      this.editSaving = false;
      if (result && result.success) {
        hideModal('enviro-edit-modal');
        notify('Value saved', { type: 'success', duration: 2000 });
        // The store refreshed the list; when only that refresh failed, reload once.
        if (result.refreshed === false) await this.loadData();
        else this.showItems(this.getItems());
        return;
      }
      this.editError = 'Could not save the new value. ' + key + ' keeps its current value. Try again.';
      await this.loadData();
    },
    isDeleting(item) { return this.deletingKeys.includes(item.label); },
    // The listed rows; the selection keeps only names that are still listed (UI-T25). An
    // undefined store list is an empty one (WR-02).
    showItems(items) {
      const rows = items || [];
      const listed = rows.map((item) => item.label);
      this.items = rows;
      this.selectedKeys = this.selectedKeys.filter((name) => listed.includes(name));
    },
    // Only the first load shows Loading… (`loading` starts true); reloads refresh in place.
    // A failed load clears the rows and the selection behind one non-dismissible alert and
    // leaves the action error alone (UI-T25).
    async loadData() {
      try {
        await this.loadEnviros();
        this.showItems(this.getItems());
        this.loadFailed = false;
      } catch (e) {
        this.items = [];
        this.selectedKeys = [];
        this.loadFailed = true;
      } finally {
        this.loading = false;
      }
    },
  },
};
</script>
