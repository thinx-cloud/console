<template>
  <div>
    <b-breadcrumb>
      <b-breadcrumb-item active>Settings</b-breadcrumb-item>
    </b-breadcrumb>
    <h1 class="page-title">
      Settings - <span class="fw-semi-bold">Mesh Channels</span>
    </h1>

    <p>
      <b-button variant="success" data-cy="channel-add" @click="$bvModal.show('create-channel-modal')">Add Mesh Channel</b-button>
      <b-button
        variant="danger"
        data-cy="channel-delete"
        @click="deleteSelected"
        :disabled="!isSelected"
        class="ml-2"
      >Delete ({{ selectedCount }})</b-button>
    </p>

    <b-alert v-if="error" variant="danger" show dismissible data-cy="channels-error" @dismissed="error = null">{{ error }}</b-alert>
    <b-alert v-if="loadFailed" variant="danger" show data-cy="channels-load-error">Could not load mesh channels. Refresh to retry.</b-alert>

    <p>Mesh channels allow groups of devices to communicate with each other.</p>

    <List
      v-if="!loadFailed"
      data-cy="channels-table"
      @selection-update="selectionUpdated"
      :datasource="items"
      :dataheaders="headers"
      :showLoading="loading"
    ></List>

    <!-- Create Modal -->
    <b-modal id="create-channel-modal" title="Add Mesh Channel" @ok="create" ok-title="Create">
      <b-form-group label="Channel ID" label-for="channel-mesh-id">
        <b-form-input id="channel-mesh-id" data-cy="channel-create-mesh-id" v-model="form.mesh_id" placeholder="e.g. living-room" required />
      </b-form-group>
      <b-form-group label="Alias" label-for="channel-alias">
        <b-form-input id="channel-alias" data-cy="channel-create-alias" v-model="form.alias" placeholder="e.g. Living Room Sensors" />
      </b-form-group>
    </b-modal>
  </div>
</template>

<script>
import List from '@/components/List/List';
import { mapGetters, mapActions } from 'vuex';

export default {
  name: "Channels",
  components: { List },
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
      form: { mesh_id: '', alias: '' },
    };
  },
  created() {
    this.$watch(() => this.$route.params, () => { this.loadData(); }, { immediate: true });
  },
  methods: {
    ...mapGetters({ getItems: 'channels/getItems', getHeaders: 'channels/getHeaders' }),
    ...mapActions({ fetchItems: 'channels/fetchItems', createItem: 'channels/createItem', deleteItems: 'channels/deleteItems' }),
    async create(bvModalEvt) {
      bvModalEvt.preventDefault();
      if (!this.form.mesh_id.trim()) return;
      const payload = {
        mesh_id: this.form.mesh_id.trim(),
        alias: this.form.alias.trim() || this.form.mesh_id.trim(),
      };
      const result = await this.createItem(payload);
      if (result.success) {
        this.form = { mesh_id: '', alias: '' };
        this.$bvModal.hide('create-channel-modal');
        this.loadData();
      } else {
        this.error = result.message || 'Failed to create mesh channel.';
      }
    },
    async deleteSelected() {
      const mesh_ids = this.selectedIds
        .map(id => this.items.find(item => item.id === id))
        .filter(Boolean)
        .map(item => item.mesh_id);
      if (!mesh_ids.length) return;
      const result = await this.deleteItems(mesh_ids);
      if (!result.success) {
        this.error = result.message || 'Failed to delete mesh channels.';
      } else if (result.refreshed === false) {
        // The delete was stored but the follow-up read failed: reload, so the page shows
        // the load error instead of the deleted rows (audit W2).
        await this.loadData();
      } else {
        // The store re-read the list after the delete; show it (PD-09).
        this.items = this.getItems();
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
    // A network failure throws out of channels/fetchItems (audit W2): show one load error and
    // no stale rows or selection, so nothing stale can be deleted. A refused reply resolves
    // with the current list, as before.
    async loadData() {
      this.loading = true;
      try {
        await this.fetchItems();
        this.items = this.getItems();
        this.headers = this.getHeaders();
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
