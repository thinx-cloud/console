import { defineStore } from 'pinia';

// Mechanical Vuex -> Pinia options-store port of vue/src/store/admin.js. `this.$api` is the Api
// instance injected by the Pinia plugin in main.js. This store is a UX pass-through only: the
// API enforces admin on every /admin route and the router guard is the client gate.
export const useAdminStore = defineStore('admin', {
  state: () => ({ users: [] }),
  getters: {
    getUsers: (state) => state.users,
  },
  actions: {
    // A network failure throws, so AdminUsers.vue shows 'Failed to load users.' instead of an
    // empty list (48-REVIEW CR-01). Returns the RAW result, not the list.
    async fetchUsers() {
      const result = await this.$api.$get('/admin/users');
      if (result.success) this.users = result.response;
      else if (result.networkError) throw new Error('Could not reach the server.');
      return result;
    },
    async revokeSession({ owner }) {
      return await this.$api.$delete('/admin/session/' + owner);
    },
    async impersonate({ owner }) {
      return await this.$api.$post('/admin/impersonate', JSON.stringify({ owner }));
    },
  },
});
