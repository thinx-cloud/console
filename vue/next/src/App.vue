<template>
  <BApp>
    <router-view />
  </BApp>
</template>

<script>
import { mapActions } from 'pinia';
import { PUBLIC_PATHS } from './router.js';
import { useAuthStore } from './stores/auth.js';

// Public routes must NOT be force-redirected to /login on cold load. In
// particular /oauth-return is unauthenticated by definition (it is mid-flight
// exchanging the one-shot OAuth token for JWTs); bouncing it here aborted the
// exchange and dropped the user back on the login page. PUBLIC_PATHS has a single
// definition, in router.js.
export default {
  name: 'App',
  methods: {
    ...mapActions(useAuthStore, ['hydrateSession']),
    async pushIfNeeded(location) {
      // vue-router 4 resolves a duplicate push with a NavigationFailure instead of throwing
      // NavigationDuplicated, so the early return is all that is left of the Vue 2 try/catch.
      if (this.$route.fullPath === location) {
        return;
      }
      await this.$router.push(location);
    },
  },
  // The app mounts first; this hook is where the boot waits for the router (not
  // isReady().then(mount)): that keeps the request order the specs count. The default-route
  // decision reads the confirmed initial route (NOTIF-04, D-07). Before the initial navigation
  // confirms, the current route is the router's start route `/`, which is what sent every
  // reloaded deep link to the dashboard. For /app/* the router guard has already hydrated, so
  // the hydrate below returns from the in-memory token without a request.
  async created() {
    await this.$router.isReady();
    const currentPath = this.$router.currentRoute.value.path;
    // GET /api/oauth/* destroyed the API session before the provider redirect,
    // so the XSRF-TOKEN cookie on /oauth-return is stale: re-prime, don't trust it.
    const authenticated = await this.hydrateSession({ forcePrime: currentPath === '/oauth-return' });

    if (!authenticated) {
      if (!PUBLIC_PATHS.includes(currentPath)) {
        await this.pushIfNeeded('/login');
      }
      return;
    }

    // concat default paths
    if (currentPath === '/' || currentPath === '/app') {
      await this.pushIfNeeded('/app/dashboard');
    }
  },
};
</script>
