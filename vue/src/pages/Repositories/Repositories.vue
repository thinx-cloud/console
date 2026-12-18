<template>
  <div>
    <b-breadcrumb>
      <b-breadcrumb-item active>Management</b-breadcrumb-item>
    </b-breadcrumb>
    <h1 class="page-title">
      Management - <span class="fw-semi-bold">Repositories</span>
    </h1>

    <p>
      <b-button variant="success" data-cy="repo-add" @click="openCreate">Add Repository</b-button>
      <b-button
        variant="danger"
        data-cy="repo-delete"
        @click="deleteSelected"
        :disabled="!isSelected"
        class="ms-2"
      >Delete ({{ selectedCount }})</b-button>
    </p>

    <AppAlert v-if="error" variant="danger" show dismissible data-cy="repositories-error" @dismissed="error = null">{{ error }}</AppAlert>
    <AppAlert v-if="loadFailed" variant="danger" show data-cy="repositories-load-error">Could not load repositories. Refresh to retry.</AppAlert>

    <List
      v-if="!loadFailed"
      data-cy="repos-table"
      @selection-update="selectionUpdated"
      :datasource="items"
      :dataheaders="headers"
      :showLoading="loading"
    >
      <template #cell(platform)="{ value }"><PlatformBullet :platform="value" /></template>
    </List>

    <!-- Create Modal -->
    <AppModal id="create-repo-modal" title="Add Repository" @ok="create" ok-title="Add" size="lg">
      <AppAlert :show="!!error" variant="danger" class="mb-3">{{ error }}</AppAlert>
      <b-form-group label="Git URL *" label-for="repo-url">
        <b-form-input
          id="repo-url"
          data-cy="repo-create-url"
          v-model="form.url"
          placeholder="https://github.com/your/repo.git"
          @update:model-value="autoAlias"
          required
        />
      </b-form-group>
      <b-form-group label="Alias *" label-for="repo-alias">
        <b-form-input id="repo-alias" data-cy="repo-create-alias" v-model="form.alias" placeholder="my-firmware-repo" required />
      </b-form-group>
      <b-form-group label="Branch" label-for="repo-branch">
        <b-form-input id="repo-branch" data-cy="repo-create-branch" v-model="form.branch" placeholder="origin/master" />
      </b-form-group>
      <b-form-group>
        <AppCheckbox v-model="form.is_private" data-cy="repo-create-private">Private repository (requires an RSA deploy key)</AppCheckbox>
      </b-form-group>
      <b-form-group label="CircleCI Token" label-for="repo-circle-token">
        <b-form-input id="repo-circle-token" data-cy="repo-create-circle-token" v-model="form.circleToken" placeholder="Optional" />
      </b-form-group>
      <b-form-group label="Git Secret" label-for="repo-secret">
        <b-form-input id="repo-secret" data-cy="repo-create-secret" v-model="form.secret" placeholder="Optional webhook secret" />
      </b-form-group>
    </AppModal>
  </div>
</template>

<script>
import List from '@/components/List/List.vue';
import PlatformBullet from '@/components/PlatformBullet/PlatformBullet.vue';
import AppAlert from '@/ui/AppAlert.vue';
import AppCheckbox from '@/ui/AppCheckbox.vue';
import AppModal from '@/ui/AppModal.vue';
import { showModal, hideModal } from '@/ui/modal.js';
import { mapState, mapActions } from 'pinia';
import { useRepositoriesStore } from '@/stores/repositories.js';

function blankForm() {
  return { url: '', alias: '', branch: 'origin/master', is_private: false, circleToken: '', secret: '' };
}

// MGMT-02, ported at strict parity from vue/src/pages/Repositories/Repositories.vue (D-01, D-02).
// There is deliberately no device-count column: GET /source does not return one (REPO-05 is
// deferred in the store), so the columns are exactly what getHeaders() returns.
export default {
  name: "Repositories",
  components: { List, PlatformBullet, AppAlert, AppCheckbox, AppModal },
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
      form: blankForm(),
    };
  },
  created() {
    this.$watch(() => this.$route.params, () => { this.loadData(); }, { immediate: true });
  },
  methods: {
    ...mapState(useRepositoriesStore, { getItems: 'getItems', getHeaders: 'getHeaders' }),
    ...mapActions(useRepositoriesStore, ['fetchItems', 'createItem', 'deleteItems']),
    openCreate() {
      showModal('create-repo-modal');
    },
    // Event drift: bootstrap-vue-next fires update:model-value with the new text, and the native
    // input event may run before the v-model write, so this.form.url can still hold the previous
    // keystroke. The alias is derived from the handler ARGUMENT, never from this.form.url.
    autoAlias(value) {
      const match = String(value == null ? '' : value).match(/\/([^/]+?)(\.git)?$/);
      if (match) this.form.alias = match[1];
    },
    async create(bvModalEvt) {
      bvModalEvt.preventDefault();
      this.error = null;
      if (!this.form.url.trim() || !this.form.alias.trim()) return;
      const duplicate = this.items.find(r => r.alias === this.form.alias.trim());
      if (duplicate) {
        this.error = 'A repository with this alias already exists.';
        return;
      }
      const payload = {
        url: this.form.url.trim(),
        alias: this.form.alias.trim(),
        branch: this.form.branch.trim() || 'origin/master',
        is_private: this.form.is_private,
      };
      if (this.form.circleToken.trim()) payload.circleToken = this.form.circleToken.trim();
      if (this.form.secret.trim()) payload.secret = this.form.secret.trim();
      const result = await this.createItem(payload);
      if (result.success) {
        this.form = blankForm();
        hideModal('create-repo-modal');
        this.loadData();
      } else if (result.networkError || result.status === 502 || result.status === 504) {
        // Adding a private repository clones it once per RSA key and can outlast the proxy
        // timeout while the server still stores it; a retry would then add it twice.
        this.error = 'The server is still adding this repository (a private one can take over a minute). '
          + 'Refresh the list in a minute before you retry.';
      } else {
        this.error = result.message || 'Failed to add repository.';
      }
    },
    async deleteSelected() {
      const source_ids = this.selectedIds
        .map(id => this.items.find(item => item.id === id))
        .filter(Boolean)
        .map(item => item.id);
      if (!source_ids.length) return;
      const result = await this.deleteItems(source_ids);
      if (!result.success) {
        this.error = result.message || 'Failed to delete repositories.';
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
    // A network failure throws out of repositories/fetchItems (audit W2): show one load error
    // and no stale rows or selection, so nothing stale can be deleted. A refused reply resolves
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
  },
};
</script>
