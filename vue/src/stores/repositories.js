import { defineStore } from 'pinia';

// A write the server stored stays a success when only the follow-up list read fails (the
// Phase 35 IN-02 / 46-02 pattern): it resolves with refreshed: false and the page reloads,
// instead of telling the user the write failed. The follow-up read is fetchRepositories.
async function refreshAfter(store, result) {
  if (!result || !result.success) return result;
  try {
    await store.fetchRepositories();
  } catch (e) {
    return Object.assign({}, result, { refreshed: false });
  }
  return result;
}

// Mechanical Vuex -> Pinia options-store port of vue/src/store/repositories.js. `this.$api` is
// the Api instance injected by the Pinia plugin in main.js.
export const useRepositoriesStore = defineStore('repositories', {
  state: () => ({
    // Items from GET /source: {id, alias, url, branch, platform}.
    items: [],
    // REPO-05: GET /source does not return a device count. Backend change required before this column can be added.
    headers: [
      { title: 'id', prop: 'id', pos: null },
      { title: 'alias', prop: 'alias', pos: 0 },
      { title: 'url', prop: 'url', pos: null },
      { title: 'branch', prop: 'branch', pos: 1 },
      { title: 'platform', prop: 'platform', pos: 2 },
    ],
  }),
  getters: {
    getItems: (state) => state.items,
    getHeaders: (state) => state.headers,
  },
  actions: {
    // A refused or empty reply keeps the current list. A request that never got a
    // response (result.networkError) throws, so Repositories.vue shows its load error and
    // no stale rows instead of a silent empty list (audit W2, 48-REVIEW CR-01 pattern);
    // DeviceDetail reads it through allSettled. refreshAfter catches it for the follow-up
    // read of a write.
    async fetchRepositories() {
      const result = await this.$api.$get('/source');
      if (result.success) {
        const data = result.response || [];
        const flatItems = [];
        for (const id of Object.keys(data)) {
          flatItems.push({ id: id, ...data[id] });
        }
        this.items = flatItems;
      } else if (result.networkError) {
        throw new Error('Could not reach the server.');
      }
      return this.items;
    },
    // Delegates, so it rejects with fetchRepositories.
    async fetchItems() {
      return this.fetchRepositories();
    },
    async createItem(payload) {
      const result = await this.$api.$put('/source', JSON.stringify(payload));
      return refreshAfter(this, result);
    },
    async deleteItems(source_ids) {
      const result = await this.$api.$delete('/source', JSON.stringify({ source_ids }));
      return refreshAfter(this, result);
    },
  },
});
