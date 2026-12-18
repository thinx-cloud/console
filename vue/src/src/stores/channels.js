import { defineStore } from 'pinia';

// A write the server stored stays a success when only the follow-up list read fails (the
// Phase 35 IN-02 / 46-02 pattern): it resolves with refreshed: false and the page reloads,
// instead of telling the user the write failed.
async function refreshAfter(store, result) {
  if (!result || !result.success) return result;
  try {
    await store.fetchItems();
  } catch (e) {
    return Object.assign({}, result, { refreshed: false });
  }
  return result;
}

// Mechanical Vuex -> Pinia options-store port of vue/src/store/channels.js. `this.$api` is the
// Api instance injected by the Pinia plugin in main.js.
export const useChannelsStore = defineStore('channels', {
  state: () => ({
    // GET /mesh answers {"success":true,"response":[{"mesh_id":"asd","alias":"teasd"}]}.
    items: [],
    headers: [
      { title: 'alias', prop: 'alias', pos: 0 },
      { title: 'mesh_id', prop: 'mesh_id', pos: 1 },
    ],
  }),
  getters: {
    getItems: (state) => state.items,
    getHeaders: (state) => state.headers,
  },
  actions: {
    // A refused or empty reply keeps the current list. A request that never got a
    // response (result.networkError) throws, so Channels.vue shows its load error and no
    // stale rows instead of a silent empty list (audit W2, 48-REVIEW CR-01 pattern).
    // refreshAfter catches it for the follow-up read of a write.
    async fetchItems() {
      const result = await this.$api.$get('/mesh');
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
    async createItem({ mesh_id, alias }) {
      const result = await this.$api.$put('/mesh', JSON.stringify({ mesh_id, alias }));
      return refreshAfter(this, result);
    },
    async deleteItems(mesh_ids) {
      const result = await this.$api.$delete('/mesh', JSON.stringify({ mesh_ids }));
      return refreshAfter(this, result);
    },
  },
});
