<template>
  <div>
    <div class="page-top-line">
      <h1 data-cy="admin-users-title">Admin · Users</h1>
    </div>
    <AppAlert v-if="error" variant="danger" show dismissible @dismissed="error = ''">{{ error }}</AppAlert>
    <AppAlert v-if="message" variant="success" show dismissible @dismissed="message = ''">{{ message }}</AppAlert>

    <div v-if="loading">Loading users…</div>
    <div v-else>
      <table class="table table-striped" data-cy="users-table">
        <thead>
          <tr>
            <th>Username</th>
            <th>Email</th>
            <th>Admin</th>
            <th>Last login</th>
            <th>Devices</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="user in pagedUsers" :key="user.owner" data-cy="user-row">
            <td>{{ user.username }}</td>
            <td>{{ user.email }}</td>
            <td>
              <b-badge v-if="user.admin" variant="success">Yes</b-badge>
              <span v-else class="text-muted">—</span>
            </td>
            <td>{{ formatDate(user.last_login) }}</td>
            <td>{{ user.device_count }}</td>
            <td>
              <b-button size="sm" variant="danger" class="me-1" data-cy="session-revoke" @click="confirmRevoke(user)">Revoke</b-button>
              <b-button v-if="!user.admin" size="sm" variant="warning" data-cy="impersonate" @click="confirmImpersonate(user)">Impersonate</b-button>
            </td>
          </tr>
          <tr v-if="users.length === 0">
            <td colspan="6" class="text-center text-muted">No users.</td>
          </tr>
        </tbody>
      </table>

      <div class="d-flex align-items-center">
        <b-button size="sm" data-cy="page-prev" :disabled="page === 1" @click="page = page - 1">Prev</b-button>
        <span class="mx-2" data-cy="page-indicator">Page {{ page }} / {{ totalPages }}</span>
        <b-button size="sm" data-cy="page-next" :disabled="page >= totalPages" @click="page = page + 1">Next</b-button>
      </div>
    </div>
  </div>
</template>

<script>
import { mapState, mapActions } from 'pinia';
import AppAlert from '@/ui/AppAlert.vue';
import { confirm } from '@/ui/confirm.js';
import { useAdminStore } from '@/stores/admin.js';
import { useAuthStore } from '@/stores/auth.js';
import { useProfileStore } from '@/stores/profile.js';
import { useAuditlogStore } from '@/stores/auditlog.js';
import { useBuildlogStore } from '@/stores/buildlog.js';

// Options API; the store getter and actions are mapped inside methods:, as in History. Client-side
// pagination (pageSize 20), session revoke and impersonation at strict parity with the Vue 2 page.
export default {
  name: 'AdminUsers',
  components: { AppAlert },
  data() {
    return {
      loading: true,
      error: '',
      message: '',
      page: 1,
      pageSize: 20,
    };
  },
  computed: {
    // Phase-4 WR-02 guard: fetchUsers stores result.response as is, so an empty `{success: true}`
    // envelope leaves the store list undefined. `|| []` renders zero rows instead of crashing.
    users() { return this.getUsers() || []; },
    totalPages() { return Math.max(1, Math.ceil(this.users.length / this.pageSize)); },
    pagedUsers() {
      const start = (this.page - 1) * this.pageSize;
      return this.users.slice(start, start + this.pageSize);
    },
  },
  async created() {
    try {
      await this.fetchUsers();
    } catch (e) {
      this.error = 'Failed to load users.';
    } finally {
      this.loading = false;
    }
  },
  methods: {
    ...mapState(useAdminStore, { getUsers: 'getUsers' }),
    ...mapActions(useAdminStore, ['fetchUsers', 'revokeSession', 'impersonate']),
    ...mapActions(useAuthStore, ['persistSession']),
    ...mapActions(useProfileStore, ['saveProfile', 'fetchProfile']),
    formatDate(ts) {
      if (!ts) return '—';
      try { return new Date(ts).toLocaleString(); } catch (_e) { return String(ts); }
    },
    // Destructive: the frozen confirm is never auto-confirmed. Cancel, Esc and the backdrop all
    // resolve false from confirm(), so nothing is sent. The names go in as plain text.
    async confirmRevoke(user) {
      this.error = '';
      this.message = '';
      const ok = await confirm(
        'Force-logout ' + user.username + '? This invalidates all their access and refresh tokens.',
        { title: 'Revoke Sessions', okVariant: 'danger', okTitle: 'Force logout', size: 'sm' },
      );
      if (!ok) return;
      const result = await this.revokeSession({ owner: user.owner });
      if (result && result.success) {
        this.message = 'Sessions revoked for ' + user.username + '.';
      } else {
        this.error = (result && result.response && result.response.toString()) || 'Failed to revoke sessions.';
      }
    },
    async confirmImpersonate(user) {
      this.error = '';
      this.message = '';
      const ok = await confirm(
        'Impersonate ' + user.username + '? You will be logged in as them for 15 minutes; every action is audit-logged.',
        { title: 'Impersonate User', okVariant: 'warning', okTitle: 'Impersonate', size: 'sm' },
      );
      if (!ok) return;
      const result = await this.impersonate({ owner: user.owner });
      if (!result || !result.success) {
        this.error = (result && result.response && result.response.toString()) || 'Failed to impersonate.';
        return;
      }
      const accessToken = result.response && result.response.access_token;
      if (!accessToken) {
        // No identity change at all: the admin session is untouched.
        this.error = 'Impersonation token missing from server response.';
        return;
      }
      // D-04 identity swap, in this exact order (T-06-08). The minted token lives in memory only
      // (persistSession scrubs legacy storage); the already-mounted ImpersonationBanner decodes it.
      this.persistSession({ accessToken, refreshToken: null });
      // The store must not keep the admin's profile for the impersonated session: the router admin
      // guard and the Sidebar decide from a non-empty store without a request, and nothing under
      // /app remounts the Header to refetch (48.1-REVIEW WR-01). Reset BEFORE the impersonated
      // read; a failed read leaves {} and the guard/Sidebar fail closed until the Header retries.
      this.saveProfile({});
      // The admin's user directory (every account's username, email and owner id) is the admin's
      // alone: drop it so it cannot sit in memory through the impersonated session or past the Exit.
      useAdminStore().$patch({ users: [] });
      // WR-01 / T-06-08: the Dashboard reads the cached audit and build stores without refetching, so
      // the admin's own recent rows would show as the impersonated user's. Reset (not refetch): a
      // fresh identity that has not visited History shows empty recent-audit/builds anyway (parity).
      useAuditlogStore().$reset();
      useBuildlogStore().$reset();
      try {
        await this.fetchProfile();
      } catch (_e) {
        // Fails closed; see above.
      }
      this.$router.push('/app/dashboard');
    },
  },
};
</script>
