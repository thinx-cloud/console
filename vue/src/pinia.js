import { createPinia } from 'pinia';

// The one Pinia instance. It lives in its own module so that main.js (which installs plugins
// and the app) and router.js (whose guard calls useAuthStore(pinia)) share it without a
// circular import. No store is created here; stores are only ever called inside actions,
// guards and lifecycle hooks, never at module top level.
export const pinia = createPinia();
