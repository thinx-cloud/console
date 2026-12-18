import { defineStore } from 'pinia';

// Mechanical Vuex -> Pinia options-store port of vue/src/store/transformers.js. `this.$api` is
// the Api instance injected by the Pinia plugin in main.js.
//
// Transformers are stored inside the user profile document. No dedicated GET /transformer
// endpoint exists on the backend: the only read path is GET /profile -> response.info.transformers
// and the write path is POST /profile with { info: { transformers: [...] } }.
export const useTransformersStore = defineStore('transformers', {
  state: () => ({
    items: [],
    headers: [
      {
        title: 'alias',
        prop: 'alias',
        pos: 0,
      },
    ],
  }),
  getters: {
    getItems: (state) => state.items,
    getHeaders: (state) => state.headers,
    getByUtid: (state) => (utid) => state.items.find((t) => t.utid === utid),
  },
  actions: {
    // Unlike the list stores, this one THROWS on any failure (incl. a missing response.info).
    async fetchItems() {
      const result = await this.$api.$get('/profile');
      if (!result || !result.success || !result.response || !result.response.info) {
        throw new Error('Could not load transformers.');
      }
      const transformers = result.response.info.transformers || [];
      // saveItems mutation, folded inline.
      if (!Array.isArray(transformers)) {
        this.items = [];
      } else {
        this.items = transformers.map((t, index) => ({ id: t.utid || String(index), ...t }));
      }
      return this.items;
    },
    async saveTransformers(transformers) {
      // The console reads info.transformers. A top-level write is invisible on reload. Use an
      // info patch; the users/edit handler merges info fields.
      const result = await this.$api.$post('/profile', JSON.stringify({ info: { transformers } }));
      if (result && result.success) {
        // Phase 35 IN-02: the write has succeeded, so a failed re-read must not turn it into a
        // reported failure (a retry would write again). Callers see refreshed: false and
        // refresh the page separately.
        try {
          await this.fetchItems();
        } catch (e) {
          return Object.assign({}, result, { refreshed: false });
        }
      }
      return result;
    },
    async createItem(payload) {
      await this.fetchItems();
      const alias = typeof payload === 'string' ? payload : payload.alias;
      const body = typeof payload === 'string' ? null : payload.body;
      const utid = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now());
      const defaultBody = btoa('// Minimal no-op Transformer\n\nvar transformer = function(status, device) {\n    return status;\n};');
      // this.items is read AFTER the await above (research Pitfall 5): never a cached copy.
      const transformers = [
        ...this.items.map((t) => ({ utid: t.utid, alias: t.alias, body: t.body })),
        { utid, alias, body: body == null ? defaultBody : btoa(unescape(encodeURIComponent(body))) },
      ];
      const result = await this.saveTransformers(transformers);
      return Object.assign({}, result, { utid });
    },
    async updateItem({ utid, alias, body }) {
      // Refuse writes that would blank a transformer: an empty alias, or a body that is not a
      // string (an editor that never loaded). These happen before any $post.
      if (typeof alias !== 'string' || !alias.trim()) {
        return { success: false, message: 'Transformer name is required.' };
      }
      if (typeof body !== 'string') {
        return { success: false, message: 'Transformer body is missing.' };
      }
      await this.fetchItems();
      if (!this.items.some((t) => t.utid === utid)) {
        // Deleted elsewhere since the editor loaded: report it, do not write.
        return { success: false, message: 'Transformer not found.' };
      }
      const transformers = this.items.map((t) =>
        t.utid === utid
          ? { utid, alias, body: btoa(unescape(encodeURIComponent(body))) }
          : { utid: t.utid, alias: t.alias, body: t.body }
      );
      return this.saveTransformers(transformers);
    },
    // Phase 46 D-08: one or several transformers in one write. The profile is read again first,
    // so transformers created elsewhere since the page loaded are kept, and only the given
    // utids are removed. When none of them exists any more there is nothing to write and the
    // delete has already happened.
    async deleteItems(utids) {
      const targets = Array.isArray(utids) ? utids : [];
      await this.fetchItems();
      const kept = this.items.filter((t) => !targets.includes(t.utid));
      if (kept.length === this.items.length) return { success: true };
      const transformers = kept.map((t) => ({ utid: t.utid, alias: t.alias, body: t.body }));
      return this.saveTransformers(transformers);
    },
  },
});
