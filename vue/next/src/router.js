import { createRouter, createWebHashHistory, RouterView } from 'vue-router';
import { pinia } from './pinia.js';
import { useAuthStore } from './stores/auth.js';
import { useProfileStore } from './stores/profile.js';
import PagePlaceholder from './pages/_placeholder/PagePlaceholder.vue';
import Layout from './components/Layout/Layout.vue';
import Login from './pages/Login/Login.vue';
import ErrorPage from './pages/Error/Error.vue';
import OAuthReturn from './pages/OAuthReturn/OAuthReturn.vue';
import PasswordReset from './pages/PasswordReset/PasswordReset.vue';

// Hash history: nginx only ever sees GET / plus assets and the API paths.
// Every route points at PagePlaceholder until its real page lands. The parent /app now renders
// the Layout shell (Header kept mounted across /app/*, Sidebar, footer, route transition); the
// nested /app/history still renders a bare <router-view>.

// AUTH-03 G5 — global auth guard so a torn-down session (clearSession ran but
// the one-shot hash redirect was missed) can't navigate freely under /app/*.
// Reads the in-memory store first; on a cold reload (tokens are never persisted
// in browser storage) it re-mints one from the httpOnly session cookie.
//
// NOTIF-04 (audit W1): on a cold reload the profile store is still its initial
// empty object (nothing loads the profile before the first navigation), so the
// admin check loads the profile first and decides from the server's answer. The
// guard is a UX gate only — the API enforces admin on every /api/v2/admin route.
// A profile that cannot be loaded fails closed to the dashboard.
//
// The single definition: App.vue imports it from here (Vue 2 kept two copies in sync by hand).
export const PUBLIC_PATHS = ['/login', '/password-reset', '/error', '/oauth-return'];
const ADMIN_PATHS = ['/app/admin'];

const routes = [
  { path: '/login', name: 'Login', component: Login },
  { path: '/password-reset', name: 'PasswordReset', component: PasswordReset },
  { path: '/error', name: 'Error', component: ErrorPage },
  { path: '/oauth-return', name: 'OAuthReturn', component: OAuthReturn },
  {
    path: '/app',
    name: 'Layout',
    component: Layout,
    children: [
      { path: 'dashboard', name: 'Dashboard', component: PagePlaceholder },
      { path: 'devices', name: 'Devices', component: PagePlaceholder },
      { path: 'device/:udid', name: 'DeviceDetail', component: PagePlaceholder },
      { path: 'apikeys', name: 'API Keys', component: PagePlaceholder },
      { path: 'repositories', name: 'Repositories', component: PagePlaceholder },
      {
        path: 'history',
        component: RouterView,
        children: [
          // Absolute: vue-router 4 resolves a relative redirect against the CURRENT route.
          { path: '', redirect: '/app/history/audit' },
          { path: 'audit', name: 'HistoryAudit', component: PagePlaceholder },
          { path: 'builds', name: 'HistoryBuilds', component: PagePlaceholder },
        ],
      },
      { path: 'rsakeys', name: 'Deploy Keys', component: PagePlaceholder },
      { path: 'transformers', name: 'Transformers', component: PagePlaceholder },
      { path: 'transformer/:utid', name: 'TransformerEditor', component: PagePlaceholder },
      { path: 'enviros', name: 'Environment Globals', component: PagePlaceholder },
      { path: 'channels', name: 'Mesh Channels', component: PagePlaceholder },
      { path: 'profile', name: 'Profile', component: PagePlaceholder },
      { path: 'admin/users', name: 'AdminUsers', component: PagePlaceholder },
    ],
  },
  // Vue 2's `*` is `/:pathMatch(.*)*` in vue-router 4. `/` lands here too, as it did under `*`,
  // until App.created pushes an authenticated user on to the dashboard. The catch-all renders the
  // real 404 Error page (closes TOOL-06's deferred catch-all check).
  { path: '/:pathMatch(.*)*', name: 'RootError', component: ErrorPage },
];

const router = createRouter({
  history: createWebHashHistory(),
  routes,
});

// Resolves true only when the loaded profile carries admin === true; never rejects.
// Fetches the profile only while the store still holds the initial empty object, so
// a loaded admin or a loaded non-admin is decided without a request. That shortcut
// relies on the store never holding a previous account, so every in-tab identity switch
// resets the profile to {}: auth/logout after sign-out, Login/OAuthReturn before their
// read, AdminUsers.confirmImpersonate before it reads the impersonated user's profile, and
// ImpersonationBanner.exit before the admin's session is re-hydrated (48.1-REVIEW WR-01).
async function isAdminSession() {
  const profileStore = useProfileStore(pinia);
  let profile = profileStore.profile;
  if (!profile || Object.keys(profile).length === 0) {
    try {
      await profileStore.fetchProfile();
    } catch (_error) {
      // A failed read leaves the store as it was; the check below fails closed.
    }
    profile = profileStore.profile;
  }
  return !!profile && profile.admin === true;
}

router.beforeEach(async (to, from, next) => {
  if (PUBLIC_PATHS.includes(to.path)) return next();
  if (!to.path.startsWith('/app')) return next();
  // Called here, never at module top level: the stores need the Api plugin installed in main.js.
  const auth = useAuthStore(pinia);
  const authed = !!auth.accessToken || !!(await auth.hydrateSession());
  if (!authed) return next('/login');
  if (ADMIN_PATHS.some(p => to.path.startsWith(p))) {
    if (!(await isAdminSession())) return next('/app/dashboard');
  }
  next();
});

export default router;
