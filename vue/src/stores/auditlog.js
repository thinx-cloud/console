import { defineStore } from 'pinia';
import { PAGE_SIZE, normPaging, pagedPath } from './logPaging.js';

// Mechanical Vuex -> Pinia options-store port of vue/src/store/auditlog.js (04-05). Never throws:
// the dashboard and History rely on these loaders keeping state on a failure, so no networkError
// branch exists here (unlike apikeys). The Vuex `saveItems` mutation was never committed and is
// dropped; `saveAuditItems` (direct assignment, no normalisation) and `savePaging` are folded
// into fetchAuditlog, with ONE normPaging call (the Vuex double-call was idempotent).

const AUDIT_PATH = '/logs/audit';

export const useAuditlogStore = defineStore('auditlog', {
  state: () => ({
    // Paging of the first page in `items` (phase 26). Further pages are fetched with
    // fetchAuditPage and kept by the caller (History.vue).
    paging: { limit: PAGE_SIZE, has_more: false, next_cursor: null },
    items: [],
    headers: [
      { title: 'date', prop: 'date', pos: 0 },
      { title: 'message', prop: 'message', pos: 1 },
    ],
  }),
  getters: {
    getPaging: (state) => state.paging,
    getItems: (state) => state.items,
    getHeaders: (state) => state.headers,
  },
  actions: {
    // First page (newest 100) for every consumer: dashboard, History (D-02, D-04).
    async fetchAuditlog() {
      const result = await this.$api.$get(pagedPath(AUDIT_PATH, null));
      if (result.success) {
        this.items = result.response;
        this.paging = normPaging(result.paging);
      }
      return this.items;
    },
    // One further page. Never mutates state and never throws: the caller owns the appended list,
    // so a background first-page refresh cannot reset it.
    async fetchAuditPage({ cursor } = {}) {
      try {
        const result = await this.$api.$get(pagedPath(AUDIT_PATH, cursor));
        if (!result || !result.success) return { ok: false };
        return {
          ok: true,
          items: Array.isArray(result.response) ? result.response : [],
          paging: normPaging(result.paging),
        };
      } catch (e) {
        return { ok: false };
      }
    },
  },
});
