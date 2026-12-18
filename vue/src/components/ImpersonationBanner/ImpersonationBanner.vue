<template>
  <div v-if="impersonatorOwner" class="impersonation-banner bg-warning text-dark py-2 px-3 d-flex align-items-center">
    <span class="me-3">🎭 Impersonating <strong>{{ targetUsername || targetOwner }}</strong> — expires in {{ countdown }}</span>
    <b-button size="sm" variant="dark" @click="exit">Exit impersonation</b-button>
  </div>
</template>

<script>
import { mapActions } from 'pinia';
import { decode } from '@/lib/jwt.js';
import { useAuthStore } from '@/stores/auth.js';
import { useProfileStore } from '@/stores/profile.js';
import { useAdminStore } from '@/stores/admin.js';
import { useAuditlogStore } from '@/stores/auditlog.js';
import { useBuildlogStore } from '@/stores/buildlog.js';

// Mechanical Vue 2 -> Vue 3 port of vue/src/components/ImpersonationBanner/ImpersonationBanner.vue
// (D3-06, SC3), replacing the 03-08 render-nothing stub. vue-jwt-decode becomes the Vue-3
// decode() helper (lib/jwt.js, 03-02; it never logs the token), the Vuex action/mutation become
// Pinia actions, and the Vue 2 teardown hook becomes `beforeUnmount` so the 1 s interval is cleared
// on unmount (no leaked timer — the fake-timer spec asserts it). exit() is guarded so the 00:00
// auto-exit fires exactly once.
export default {
  name: 'ImpersonationBanner',
  data() {
    return {
      impersonatorOwner: null,
      targetOwner: null,
      targetUsername: null,
      expSeconds: null,
      countdown: '--:--',
      tickerId: null,
      exited: false,
    };
  },
  created() {
    this.decode();
    this.tickerId = setInterval(() => this.updateCountdown(), 1000);
  },
  beforeUnmount() {
    if (this.tickerId) clearInterval(this.tickerId);
  },
  watch: {
    $route() { this.decode(); },
  },
  methods: {
    ...mapActions(useAuthStore, ['clearSession']),
    ...mapActions(useProfileStore, ['saveProfile']),
    decode() {
      try {
        const token = useAuthStore().getAccessToken;
        if (!token) { this.impersonatorOwner = null; return; }
        const decoded = decode(token);
        if (decoded && decoded.impersonator_owner) {
          this.impersonatorOwner = decoded.impersonator_owner;
          this.targetOwner = decoded.username;
          this.expSeconds = decoded.exp;
          this.updateCountdown();
        } else {
          this.impersonatorOwner = null;
        }
      } catch (_e) {
        this.impersonatorOwner = null;
      }
    },
    updateCountdown() {
      if (!this.expSeconds) return;
      const secondsLeft = this.expSeconds - Math.floor(Date.now() / 1000);
      if (secondsLeft <= 0) {
        this.countdown = '00:00';
        this.exit();
        return;
      }
      const m = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
      const s = String(secondsLeft % 60).padStart(2, '0');
      this.countdown = m + ':' + s;
    },
    async exit() {
      // Guard the double-fire: the 00:00 tick and a manual click must each resolve to a single exit.
      if (this.exited) return;
      this.exited = true;
      await this.clearSession();
      // The admin's own session is re-hydrated from the cookie on /login without login(), so
      // Login's reset does not run: drop the impersonated profile here so the admin guard and the
      // Sidebar fetch the admin's instead of deciding from it (48.1-REVIEW WR-01).
      this.saveProfile({});
      // WR-01 / T-06-08: symmetric to the enter reset. The impersonated user's cached recent audit and
      // build rows (and any directory) must not show on the returning admin's next Dashboard view.
      useAdminStore().$patch({ users: [] });
      useAuditlogStore().$reset();
      useBuildlogStore().$reset();
      this.$router.push('/login');
    },
  },
};
</script>

<style scoped>
.impersonation-banner { position: sticky; top: 0; z-index: 1050; border-bottom: 2px solid #856404; }
</style>
