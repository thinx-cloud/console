<template>
  <div>
    <b-breadcrumb>
      <b-breadcrumb-item active>Management</b-breadcrumb-item>
    </b-breadcrumb>
    <h1 class="page-title">
      Management - <span class="fw-semi-bold">API Keys</span>
    </h1>

    <p>
      <b-button variant="success" data-cy="apikey-add" @click="openCreate">Add API Key</b-button>
      <b-button
        variant="danger"
        data-cy="apikey-delete"
        @click="deleteSelected"
        :disabled="!isSelected"
        class="ms-2"
      >Delete ({{ selectedCount }})</b-button>
    </p>

    <AppAlert v-if="error" variant="danger" show dismissible data-cy="apikeys-error" @dismissed="error = null">{{ error }}</AppAlert>
    <AppAlert v-if="loadFailed" variant="danger" show data-cy="apikeys-load-error">Could not load API keys. Refresh to retry.</AppAlert>

    <List
      v-if="!loadFailed"
      data-cy="apikeys-table"
      @selection-update="selectionUpdated"
      :datasource="items"
      :dataheaders="headers"
      :showLoading="loading"
    ></List>

    <!-- Create Modal -->
    <AppModal id="create-apikey-modal" title="Add API Key" @ok="create" ok-title="Create">
      <b-form-group label="Alias" label-for="apikey-alias">
        <b-form-input id="apikey-alias" data-cy="apikey-create-alias" v-model="form.alias" placeholder="e.g. My Device Key" required />
      </b-form-group>
    </AppModal>

    <!-- Created Key Result Modal: the one-time reveal. lazy + unmount-lazy (AppModal defaults) remove
         the body, and with it the key, from the DOM on close; @dismissed then drops the value. -->
    <AppModal id="apikey-result-modal" data-cy="apikey-result-modal" title="API Key Created" ok-only ok-title="Close" @dismissed="discardKey">
      <p>Your new API key has been created. Copy it now — it will not be shown again.</p>
      <b-form-input readonly :model-value="createdKey" class="mb-2" data-cy="apikey-created-value" />
      <b-button variant="outline-secondary" size="sm" data-cy="apikey-copy" @click="copyToClipboard(createdKey)">Copy to clipboard</b-button>
    </AppModal>
  </div>
</template>

<script>
import List from '@/components/List/List.vue';
import AppAlert from '@/ui/AppAlert.vue';
import AppModal from '@/ui/AppModal.vue';
import { showModal, hideModal } from '@/ui/modal.js';
import { copied } from '@/ui/notify.js';
import { mapState, mapActions } from 'pinia';
import { useApikeysStore } from '@/stores/apikeys.js';

// MGMT-01, ported at strict parity from vue/src/pages/Apikeys/Apikeys.vue (D-01, D-02). The created
// key (D-04) is held in component state only: never in Pinia, localStorage, a log or a toast. It is
// dropped when the result dialog closes.
export default {
  name: "Apikeys",
  components: { List, AppAlert, AppModal },
  data() {
    return {
      isSelected: false,
      selectedCount: 0,
      selectedIds: [],
      items: [],
      headers: [],
      loading: true,
      loadFailed: false,
      error: null,
      createdKey: null,
      form: { alias: '' },
    };
  },
  created() {
    this.$watch(() => this.$route.params, () => { this.loadData(); }, { immediate: true });
  },
  methods: {
    ...mapState(useApikeysStore, { getItems: 'getItems', getHeaders: 'getHeaders' }),
    ...mapActions(useApikeysStore, ['fetchItems', 'createItem', 'deleteItems']),
    openCreate() {
      showModal('create-apikey-modal');
    },
    async create(bvModalEvt) {
      bvModalEvt.preventDefault();
      if (!this.form.alias.trim()) return;
      const result = await this.createItem(this.form.alias.trim());
      if (result.success) {
        this.createdKey = result.response && result.response.api_key ? result.response.api_key : null;
        this.form.alias = '';
        hideModal('create-apikey-modal');
        if (this.createdKey) showModal('apikey-result-modal');
        this.loadData();
      } else {
        this.error = result.message || 'Failed to create API key.';
      }
    },
    // The result dialog is gone: the plaintext key goes with it.
    discardKey() {
      this.createdKey = null;
    },
    async deleteSelected() {
      const hashes = this.selectedIds
        .map(id => this.items.find(item => item.id === id))
        .filter(Boolean)
        .map(item => item.hash);
      if (!hashes.length) return;
      const result = await this.deleteItems(hashes);
      if (!result.success) {
        this.error = result.message || 'Failed to delete API keys.';
      } else if (result.refreshed === false) {
        // The delete was stored but the follow-up read failed: reload, so the page shows
        // the load error instead of the deleted rows (audit W2).
        await this.loadData();
      } else {
        // The store re-read the list after the delete; show it (PD-09).
        this.items = this.getItems() || [];
      }
      this.selectedIds = [];
      this.isSelected = false;
      this.selectedCount = 0;
    },
    selectionUpdated(value) {
      this.isSelected = value.count > 0;
      this.selectedCount = value.count;
      this.selectedIds = value.items || [];
    },
    // A network failure throws out of apikeys/fetchItems (audit W2): show one load error and
    // no stale rows or selection, so nothing stale can be deleted. A refused reply resolves
    // with the current list, as before.
    async loadData() {
      this.loading = true;
      try {
        await this.fetchItems();
        this.items = this.getItems() || [];
        this.headers = this.getHeaders() || [];
        this.loadFailed = false;
      } catch (e) {
        this.items = [];
        this.selectedIds = [];
        this.isSelected = false;
        this.selectedCount = 0;
        this.loadFailed = true;
        this.error = null;
      } finally {
        this.loading = false;
      }
    },
    copyToClipboard(value) {
      navigator.clipboard.writeText(value).catch(() => {
        const el = document.createElement('textarea');
        el.value = value;
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      });
      copied();
    },
  },
};
</script>
