<template>
  <div>
    <b-breadcrumb>
      <b-breadcrumb-item active>Settings</b-breadcrumb-item>
    </b-breadcrumb>
    <h1 class="page-title">
      Settings - <span class="fw-semi-bold">Deploy Keys</span>
    </h1>
    <div class="key-create">
      <b-form class="key-create-form" @submit.prevent="create">
        <label for="deploy-key-name">Key name</label>
        <b-form-input
          id="deploy-key-name"
          v-model="keyName"
          maxlength="120"
          required
          placeholder="e.g. Firmware Repository"
          :disabled="creating"
          aria-describedby="deploy-key-name-feedback"
          :aria-invalid="String(!!(createServerReason || createClientReason))"
        />
        <b-button type="submit" variant="success" :disabled="creating || !createNameValid || !!createServerReason">{{ creating ? 'Generating…' : 'Generate Deploy Key' }}</b-button>
      </b-form>
      <p id="deploy-key-name-feedback" class="key-name-feedback" aria-live="polite" data-cy="create-key-feedback">{{ createFeedback }}</p>
    </div>
    <AppAlert v-if="error" variant="danger" show dismissible data-cy="keys-error" @dismissed="error = null">{{ error }}</AppAlert>
    <AppAlert v-if="loadFailed" variant="danger" show data-cy="keys-load-error">Could not load deploy keys. Refresh to retry.</AppAlert>
    <p>Deploy keys grant access to private Git repositories. Add the public key to your repository's deploy keys.</p>
    <div v-if="!loading && !loadFailed && items.length" class="key-toolbar" role="toolbar" aria-label="Selected deploy keys">
      <b-button size="sm" variant="danger" data-cy="key-bulk-delete" :disabled="!selectedIds.length || bulkDeleting" @click="deleteSelected">
        <i class="fa fa-trash" aria-hidden="true"></i><span class="key-toolbar__text">{{ bulkLabel }}</span>
      </b-button>
    </div>
    <div v-if="loading" role="status">Loading…</div>
    <div v-else-if="!loadFailed" class="table-responsive">
      <table class="table deploy-keys-table">
        <caption class="visually-hidden">Deploy keys</caption>
        <thead>
          <tr><th><span class="visually-hidden">Select</span></th><th>Name</th><th>Generated</th><th>Public key</th><th>Actions</th></tr>
        </thead>
        <tbody v-for="item in items" :key="item.id" class="key-group" data-cy="deploy-key-group">
          <tr data-cy="deploy-key-row">
            <td><AppCheckbox v-model="selectedIds" :value="item.id" :aria-label="'Select ' + item.name" :disabled="isDeleting(item)" data-cy="key-select" /></td>
            <td><span class="key-name" dir="auto" :title="item.name" data-cy="key-name">{{ item.name }}</span></td>
            <td class="text-nowrap">{{ formatDate(item.date) }}</td>
            <td class="text-nowrap"><span class="key-fingerprint" title="SHA-256 fingerprint of the public key" data-cy="key-fingerprint">{{ fingerprintText(item.fingerprint) }}</span></td>
            <td class="actions-cell">
              <IconButton :icon="isShown(item) ? 'fa fa-eye-slash' : 'fa fa-eye'" :label="isShown(item) ? 'Hide key' : 'Show key'" :aria-expanded="String(isShown(item))" :aria-controls="'key-text-' + item.id" :disabled="isDeleting(item) || !hasPubkey(item)" data-cy="key-show" @click="toggleKey(item)" />
              <IconButton icon="fa fa-copy" label="Copy key" :disabled="isDeleting(item) || !hasPubkey(item)" data-cy="key-copy" @click="copyToClipboard(item.pubkey)" />
              <IconButton :ref="'rename-' + item.id" icon="fa fa-pencil" label="Rename" :disabled="isDeleting(item)" data-cy="key-rename" @click="openRename(item)" />
              <IconButton :icon="isDeleting(item) ? 'fa fa-spin fa-circle-o-notch' : 'fa fa-trash'" :label="isDeleting(item) ? 'Deleting…' : 'Delete'" variant="danger" :disabled="isDeleting(item)" data-cy="key-delete" @click="deleteRow(item)" />
            </td>
          </tr>
          <tr v-if="isShown(item)" class="key-detail-row">
            <td colspan="5"><pre class="key-text" :id="'key-text-' + item.id" data-cy="key-text">{{ item.pubkey }}</pre></td>
          </tr>
        </tbody>
        <tbody v-if="!items.length">
          <tr><td colspan="5">No deploy keys yet. Generate one with the form above.</td></tr>
        </tbody>
      </table>
    </div>

    <!-- Created-key result modal: the one-time public-key reveal (D-04). lazy + unmount-lazy (AppModal
         defaults) remove the body, and with it the textarea, from the DOM on close; @dismissed then
         drops the value. The value is bound with :model-value, a :value binding would stay blank. -->
    <AppModal id="rsakey-result-modal" data-cy="rsakey-result-modal" :title="'Deploy key — ' + shownName" ok-only ok-title="Close" ok-variant="default" @dismissed="discardKey">
      <p>Add this public key to your Git repository's deploy keys.</p>
      <b-form-group label="Public key" label-for="shown-deploy-key">
        <b-form-textarea id="shown-deploy-key" readonly :model-value="createdPubkey" rows="5" class="key-result-text" data-cy="result-pubkey" />
        <b-button variant="default" size="sm" data-cy="result-copy" @click="copyToClipboard(createdPubkey)"><i class="fa fa-copy" aria-hidden="true"></i><span class="key-toolbar__text">Copy key</span></b-button>
      </b-form-group>
    </AppModal>

    <AppModal id="rsakey-rename-modal" title="Rename deploy key" @shown="onRenameShown" @hide="onRenameHide" @hidden="onRenameHidden">
      <b-form id="rsakey-rename-form" @submit.prevent="saveRename">
        <label for="rename-key-name">Key name</label>
        <b-form-input
          id="rename-key-name"
          ref="renameInput"
          v-model="renameName"
          maxlength="120"
          :disabled="renaming"
          :aria-invalid="String(!!renameReason)"
          aria-describedby="rename-key-name-feedback rename-key-name-help"
          data-cy="rename-key-input"
        />
        <p id="rename-key-name-feedback" class="key-name-feedback" aria-live="polite" data-cy="rename-key-feedback">{{ renameFeedback }}</p>
        <p id="rename-key-name-help" class="key-name-help">Up to 120 characters. The key itself does not change.</p>
      </b-form>
      <template #footer>
        <b-button variant="default" :disabled="renaming" data-cy="rename-key-cancel" @click="closeRename">Keep current name</b-button>
        <b-button variant="success" type="submit" form="rsakey-rename-form" :disabled="renaming || !!renameReason" data-cy="rename-key-save">{{ renaming ? 'Saving…' : 'Save name' }}</b-button>
      </template>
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
import { copied, notify } from '@/ui/notify.js';
import { useRsakeysStore } from '@/stores/rsakeys.js';
import { validateKeyName, keyNameMessage, isReservedKeyName } from '@/utils/keyNames.js';

// MGMT-03, ported at strict parity from vue/src/pages/Rsakeys/Rsakeys.vue (D-01, D-02). The page
// keeps a plain <table>, one <tbody class="key-group"> per key, never a List/BTable (D-02).
// Phase 40 D-03: OpenBao unavailable or key generation switched off. The fixed sentence only; the
// code and any OpenBao detail are never shown.
// 45-REVIEW IN-03: the key is gone, so "Try again" would never succeed.
const GONE_ONE = 'This deploy key no longer exists. The list has been refreshed.';
const GONE_MANY = 'These deploy keys no longer exist. The list has been refreshed.';
const KEY_SERVICE_UNAVAILABLE = "Deploy keys can't be created right now, try again later.";

export default {
  name: 'Rsakeys',
  components: { IconButton, AppAlert, AppCheckbox, AppModal },
  data() {
    return {
      selectedIds: [],
      items: [],
      loading: true,
      loadFailed: false,
      creating: false,
      error: null,
      keyName: '',
      createServerReason: null,
      createdPubkey: '',
      shownName: '',
      deletingIds: [],
      confirming: false,
      bulkDeleting: false,
      shownIds: [],
      renameTarget: null,
      renameName: '',
      renaming: false,
      renameServerReason: null,
      renameError: null,
      renameFocusId: null,
    };
  },
  computed: {
    bulkLabel() {
      if (this.bulkDeleting) return 'Deleting…';
      return this.selectedIds.length ? 'Delete selected (' + this.selectedIds.length + ')' : 'Delete selected';
    },
    // Generate form (UI-K09): an empty field only disables Generate; any other refused name is
    // named under the form, and a server invalid_key_name reason replaces it until the name changes.
    createNameValid() { return validateKeyName(this.keyName).ok; },
    createClientReason() {
      const check = validateKeyName(this.keyName);
      return check.ok || check.reason === 'empty' ? null : check.reason;
    },
    createFeedback() {
      const reason = this.createServerReason || this.createClientReason;
      return reason ? keyNameMessage(reason) : '';
    },
    // Rename dialog (UI-K07..UI-K09): the client check runs as the user types; a server
    // invalid_key_name reason or the request error replaces it until the name changes. The key's own
    // default comment thinx-<timestamp> is refused as `reserved` (IN-02).
    renameClientReason() {
      const check = validateKeyName(this.renameName);
      if (!check.ok) return check.reason;
      const target = this.renameTarget;
      return target && isReservedKeyName(this.renameName, target.filename) ? 'reserved' : null;
    },
    renameReason() { return this.renameServerReason || this.renameClientReason; },
    renameFeedback() {
      if (this.renameError) return this.renameError;
      if (this.renameReason) return keyNameMessage(this.renameReason);
      return '';
    },
  },
  watch: {
    keyName() { this.createServerReason = null; },
    renameName() {
      this.renameServerReason = null;
      this.renameError = null;
    },
  },
  created() { this.loadData(); },
  methods: {
    ...mapState(useRsakeysStore, { getItems: 'getItems' }),
    ...mapActions(useRsakeysStore, ['fetchItems', 'createItem', 'renameItem', 'deleteItems']),
    // The client check runs first; the server stays the authority, so its invalid_key_name
    // reason is shown under the form and the typed name is kept (KEY-04, D-07).
    async create() {
      // A name the server refused stays refused until it is edited (the watcher clears it).
      if (this.creating || !validateKeyName(this.keyName).ok || this.createServerReason) return;
      this.creating = true;
      this.error = null;
      this.createServerReason = null;
      try {
        const result = await this.createItem(this.keyName.trim());
        if (result && result.success) {
          const key = result.response;
          if (key && key.pubkey) this.showKey(key);
          this.keyName = '';
          await this.loadData();
          return;
        }
        if (result && result.response === 'invalid_key_name') {
          this.createServerReason = typeof result.reason === 'string' && result.reason ? result.reason : 'unknown';
          return;
        }
        if (result && result.response === 'key_service_unavailable') {
          this.error = KEY_SERVICE_UNAVAILABLE;
          return;
        }
        this.error = 'Could not generate the deploy key. Try again.';
      } catch (e) {
        this.error = 'Could not generate the deploy key. Try again.';
      } finally {
        this.creating = false;
      }
    },
    // The created-key result modal only; row keys open inline (UI-K06). The value lives in component
    // state alone and is dropped when the dialog closes.
    showKey(item) {
      this.shownName = item.name;
      this.createdPubkey = item.pubkey;
      showModal('rsakey-result-modal');
    },
    discardKey() {
      this.createdPubkey = '';
      this.shownName = '';
    },
    isShown(item) { return this.shownIds.includes(item.id); },
    // Several keys may be open at once; ids are kept in an array.
    toggleKey(item) {
      this.shownIds = this.isShown(item) ? this.shownIds.filter((id) => id !== item.id) : this.shownIds.concat(item.id);
    },
    isDeleting(item) { return this.deletingIds.includes(item.id); },
    // Per-row delete (UI-K10, D-11): a named confirmation with the cancel button focused;
    // `confirming` makes every Delete a no-op while a dialog is open and `deletingIds` keeps one
    // click one request. The name is passed as plain text, never HTML. confirm() resolves false on
    // Esc, the backdrop and the header X, and never rejects.
    async deleteRow(item) {
      if (this.confirming || this.isDeleting(item)) return;
      this.confirming = true;
      let confirmed = false;
      try {
        confirmed = await confirm(
          'Delete the deploy key "' + item.name + '"? This cannot be undone. Repositories that use it stop building until a new key is generated and added to the Git host.',
          { title: 'Confirm Delete', okVariant: 'danger', okTitle: 'Delete', cancelTitle: 'Keep key', autoFocusButton: 'cancel', bodyClass: 'text-break' },
        );
      } catch (e) {
        confirmed = false;
      } finally {
        this.confirming = false;
      }
      if (!confirmed || this.isDeleting(item)) return;
      this.deletingIds.push(item.id);
      this.error = null;
      try {
        const result = await this.deleteItems([item.filename]);
        if (this.keysGone(result)) { await this.reloadGone(GONE_ONE); return; }
        if (!result || !result.success) { this.error = 'Could not delete the deploy key. Try again.'; return; }
        await this.loadData();
      } catch (e) {
        this.error = 'Could not delete the deploy key. Try again.';
      } finally {
        this.deletingIds = this.deletingIds.filter((id) => id !== item.id);
      }
    },
    // Bulk delete (UI-K11, D-11): the same confirmation options and single-shot guard as a row; a
    // key whose own delete is already in flight is not sent a second time.
    async deleteSelected() {
      if (this.confirming || this.bulkDeleting) return;
      const selected = this.selectedIds.map((id) => this.items.find((item) => item.id === id)).filter((item) => item && !this.isDeleting(item));
      if (!selected.length) return;
      // Deletion removes the key pair on disk and cannot be undone (35 WR-06).
      const one = selected.length === 1;
      const count = one ? 'this deploy key' : selected.length + ' deploy keys';
      this.confirming = true;
      let confirmed = false;
      try {
        confirmed = await confirm(
          'Delete ' + count + '? This cannot be undone. Repositories that use ' + (one ? 'it' : 'them') + ' stop building until a new key is generated and added to the Git host.',
          { title: 'Confirm Delete', okVariant: 'danger', okTitle: 'Delete', cancelTitle: one ? 'Keep key' : 'Keep keys', autoFocusButton: 'cancel', bodyClass: 'text-break' },
        );
      } catch (e) {
        confirmed = false;
      } finally {
        this.confirming = false;
      }
      if (!confirmed || this.bulkDeleting) return;
      const ids = selected.map((item) => item.id).filter((id) => !this.deletingIds.includes(id));
      if (!ids.length) return;
      this.bulkDeleting = true;
      this.deletingIds = this.deletingIds.concat(ids);
      this.error = null;
      try {
        const result = await this.deleteItems(selected.filter((item) => ids.includes(item.id)).map((item) => item.filename));
        if (this.keysGone(result)) {
          this.selectedIds = this.selectedIds.filter((id) => !ids.includes(id));
          await this.reloadGone(ids.length === 1 ? GONE_ONE : GONE_MANY);
          return;
        }
        if (!result || !result.success) { this.error = 'Could not delete the deploy keys. Try again.'; return; }
        this.selectedIds = [];
        await this.loadData();
      } catch (e) {
        this.error = 'Could not delete the deploy keys. Try again.';
      } finally {
        this.bulkDeleting = false;
        this.deletingIds = this.deletingIds.filter((id) => !ids.includes(id));
      }
    },
    // A revoke answered success:false with an empty list: none of the keys exists any more (deleted
    // elsewhere). Anything else (no body, a thrown request) may be transient.
    keysGone(result) {
      return !!result && result.success === false && Array.isArray(result.response) && result.response.length === 0;
    },
    // Rename (KEY-04, D-10): prefilled with the displayed name; feedback from an earlier dialog is
    // cleared.
    openRename(item) {
      this.renameTarget = item;
      this.renameName = typeof item.name === 'string' ? item.name : '';
      this.renameServerReason = null;
      this.renameError = null;
      showModal('rsakey-rename-modal');
    },
    closeRename() {
      hideModal('rsakey-rename-modal');
    },
    // The text input behind the ref (BFormInput exposes its element, not select()).
    renameField() {
      const input = this.$refs.renameInput;
      const el = input && (input.element || input.$el);
      if (!el) return null;
      return el.tagName === 'INPUT' ? el : el.querySelector('input');
    },
    onRenameShown() {
      const el = this.renameField();
      if (el) {
        el.focus();
        el.select();
      }
    },
    // Esc, the backdrop and the header close are ignored while the request runs (UI-K08).
    onRenameHide(evt) {
      if (this.renaming) evt.preventDefault();
    },
    // UI-REVIEW fix 3: once the dialog has closed, focus goes back to the renamed row's Rename
    // button. Reloads keep the table rendered (loadData), so the row is still there.
    onRenameHidden() {
      const id = this.renameFocusId;
      this.renameFocusId = null;
      if (id === null) return;
      const refs = this.$refs['rename-' + id];
      const button = Array.isArray(refs) ? refs[0] : refs;
      const el = button && button.$el && typeof button.$el.querySelector === 'function' ? button.$el.querySelector('button') : null;
      if (el && typeof el.focus === 'function') el.focus();
    },
    // UI-K08: the trimmed name is checked on the client first and an unchanged one closes the dialog
    // without a request. Otherwise one PATCH; the server stays the authority, so its
    // invalid_key_name reason is always shown.
    async saveRename() {
      if (this.renaming || !this.renameTarget) return;
      if (this.renameReason) return; // the feedback line names the problem, client or server
      const item = this.renameTarget;
      const name = this.renameName.trim();
      if (name === item.name) { hideModal('rsakey-rename-modal'); return; }
      this.renaming = true;
      this.renameServerReason = null;
      this.renameError = null;
      let result = null;
      try {
        result = await this.renameItem({ filename: item.filename, name });
      } catch (e) {
        result = null;
      }
      this.renaming = false;
      if (result && result.success) {
        this.renameFocusId = item.id; // onRenameHidden returns focus to this row's Rename button
        hideModal('rsakey-rename-modal');
        notify('Deploy key renamed', { type: 'success', duration: 2000 });
        await this.loadData();
        return;
      }
      if (result && result.response === 'invalid_key_name') {
        this.renameServerReason = typeof result.reason === 'string' && result.reason ? result.reason : 'unknown';
        this.$nextTick(() => {
          const el = this.renameField();
          if (el) el.focus();
        });
        return;
      }
      // IN-03: final answers. The key was deleted elsewhere, or its stored public key cannot be
      // rewritten; retrying never helps, so the list is reloaded and the copy says why.
      if (result && result.response === 'key_not_found') {
        hideModal('rsakey-rename-modal');
        await this.reloadGone(GONE_ONE);
        return;
      }
      if (result && result.response === 'rename_failed') {
        this.renameError = 'This deploy key cannot be renamed.';
        await this.loadData();
        return;
      }
      this.renameError = 'Could not rename the deploy key. Try again.';
    },
    async reloadGone(message) {
      await this.loadData();
      if (!this.loadFailed) this.error = message;
    },
    hasPubkey(item) { return typeof item.pubkey === 'string' && item.pubkey.length > 0; },
    fingerprintText(value) { return typeof value === 'string' && value ? value : '—'; },
    // A failed load clears everything behind one non-dismissible alert (UI-K12); a successful one
    // prunes the selection and the open keys to listed ids (UI-K13). Only the first load shows Loading… (`loading`
    // starts true); a reload after a generate, rename or delete refreshes the rows in place.
    async loadData() {
      try {
        await this.fetchItems();
        const items = this.getItems() || [];
        const listed = items.map((item) => item.id);
        this.items = items;
        this.loadFailed = false;
        this.selectedIds = this.selectedIds.filter((id) => listed.includes(id));
        this.shownIds = this.shownIds.filter((id) => listed.includes(id));
      } catch (e) {
        this.items = [];
        this.selectedIds = [];
        this.shownIds = [];
        this.loadFailed = true;
        this.error = null;
      } finally {
        this.loading = false;
      }
    },
    formatDate(value) {
      if (!value) return '—';
      const date = new Date(value);
      return isNaN(date.getTime()) ? '—' : date.toLocaleString();
    },
    async copyToClipboard(value) {
      if (!value) return;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          try { await navigator.clipboard.writeText(value); } catch (e) { this.copyFallback(value); }
        } else {
          this.copyFallback(value);
        }
        copied();
      } catch (e) {
        this.error = 'Could not copy the key. Use Show key and copy the text manually.';
      }
    },
    copyFallback(value) {
      const el = document.createElement('textarea');
      el.value = value;
      document.body.appendChild(el);
      try {
        el.select();
        if (!document.execCommand('copy')) throw new Error('copy failed');
      } finally {
        document.body.removeChild(el);
      }
    },
  },
};
</script>
