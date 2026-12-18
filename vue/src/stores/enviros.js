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

// GET /env answers a plain string[] of variable names; rows are {id: index, label: name}
// (the Vuex saveSimpleArray mutation, kept inline). The Vuex saveItems mutation was never
// committed, so it is dropped (as buildlog.saveItems was).
function simpleRows(names) {
  return names.map((item, index) => ({ id: index, label: item }));
}

// Mechanical Vuex -> Pinia options-store port of vue/src/store/enviros.js. `this.$api` is the
// Api instance injected by the Pinia plugin in main.js.
export const useEnvirosStore = defineStore('enviros', {
  state: () => ({
    // GET /env answers {"success":true,"response":["envvar1","envvar2"]}.
    items: [],
    headers: [
      { title: 'id', prop: 'id', pos: 0 },
      { title: 'label', prop: 'label', pos: 1 },
    ],
  }),
  getters: {
    getItems: (state) => state.items,
    getHeaders: (state) => state.headers,
  },
  actions: {
    // A refused or empty reply keeps the current list; a network failure throws, so
    // Devices.vue shows its load error (48-REVIEW CR-01). refreshAfter catches it.
    async fetchItems() {
      const result = await this.$api.$get('/env');
      if (result.success) {
        this.items = simpleRows(result.response || []);
      } else if (result.networkError) {
        throw new Error('Could not reach the server.');
      }
      return this.items;
    },
    // The Environment Globals page load (UI-T25): like fetchItems, but a rejected request
    // or any failed answer throws, so the page can show its load error instead of a stuck
    // Loading line. fetchItems throws only on a network failure.
    async loadItems() {
      const result = await this.$api.$get('/env');
      if (!result || !result.success || !Array.isArray(result.response)) {
        throw new Error('Could not load environment variables.');
      }
      this.items = simpleRows(result.response);
      return this.items;
    },
    async createItem({ key, value }) {
      const result = await this.$api.$put('/env', JSON.stringify({ key, value }));
      return refreshAfter(this, result);
    },
    async deleteItems(names) {
      const result = await this.$api.$delete('/env', JSON.stringify({ names }));
      return refreshAfter(this, result);
    },
  },
});
