import { defineStore } from 'pinia';
import { useAuditlogStore } from './auditlog.js';
import { useBuildlogStore } from './buildlog.js';

// Mechanical Vuex -> Pinia options-store port of vue/src/store/stats.js (04-05). Never throws:
// fetchStats/fetchToday update state only on success. fetchDashboard is the phase's only
// cross-store fan-out; the two stores are imported at the top but RESOLVED INSIDE the action
// (active pinia, no boot-order cycle), and it stays Promise.allSettled with no return value so
// one failing endpoint cannot reject the dashboard.

export const useStatsStore = defineStore('stats', {
  state: () => ({
    stats: null,
    today: null,
  }),
  getters: {
    getStats: (state) => state.stats,
    getToday: (state) => state.today,
    getTimeline: (state) => (state.stats && state.stats.timeline ? state.stats.timeline : null),
  },
  actions: {
    async fetchStats() {
      const result = await this.$api.$get('/stats');
      if (result.success) {
        this.stats = result.response;
      }
      return this.stats;
    },
    async fetchToday() {
      const result = await this.$api.$get('/stats/today');
      if (result.success) {
        this.today = result.response;
      }
      return this.today;
    },
    async fetchDashboard() {
      await Promise.allSettled([
        this.fetchStats(),
        useAuditlogStore().fetchAuditlog(),
        useBuildlogStore().fetchBuildLog(),
      ]);
    },
  },
});
