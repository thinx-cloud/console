import { defineStore } from 'pinia';

// GET /rsakey answers an object/array of key records. Rows are {...item, id: filename || key},
// id forced after the spread, sorted newest-first by date (the Vuex saveItems mutation, kept
// inline).
function keyRows(items) {
  const flatItems = [];
  for (const id of Object.keys(items)) {
    flatItems.push({ ...items[id], id: items[id].filename || id });
  }
  return flatItems.sort((a, b) => new Date(b.date) - new Date(a.date));
}

// Mechanical Vuex -> Pinia options-store port of vue/src/store/rsakeys.js. `this.$api` is the
// Api instance injected by the Pinia plugin in main.js. Unlike the other list stores, the
// writes send ONE request and never read back (the page reloads the list itself).
export const useRsakeysStore = defineStore('rsakeys', {
  state: () => ({
    // Row shape: { name, fingerprint, date, pubkey, filename }.
    items: [],
    headers: [
      { title: 'name', prop: 'name', pos: 0 },
      { title: 'date', prop: 'date', pos: 1 },
    ],
  }),
  getters: {
    getItems: (state) => state.items,
    getHeaders: (state) => state.headers,
  },
  actions: {
    // api.js turns 401/5xx/non-JSON into { success: false } without throwing.
    // Throw here (like transformers/fetchItems) so the page reports the
    // failure instead of showing an empty "No deploy keys yet." (35 WR-05).
    async fetchItems() {
      const result = await this.$api.$get('/rsakey');
      if (!result || !result.success) throw new Error('Could not load deploy keys.');
      this.items = keyRows(result.response || []);
      return this.items;
    },
    // createItem / deleteItems send one request and return its result. The page reloads
    // the list itself (loadData: fetch, prune the selection, report a load error), so
    // fetching here as well cost a second GET per mutation (45-UI-REVIEW finding 7).
    async createItem(name) {
      return this.$api.$put('/rsakey', JSON.stringify({ name }));
    },
    // KEY-04: PATCH /rsakey { filename, name }. The result comes back unchanged
    // (the page reads `reason` from an invalid_key_name answer) and the page
    // reloads the list itself after a success.
    async renameItem({ filename, name }) {
      return this.$api.$patch('/rsakey', JSON.stringify({ filename, name }));
    },
    async deleteItems(filenames) {
      return this.$api.$delete('/rsakey', JSON.stringify({ filenames }));
    },
  },
});
