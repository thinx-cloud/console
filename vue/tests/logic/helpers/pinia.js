// Fresh Pinia for a logic spec, wired the way main.js wires the real one: a plugin puts the
// Api instance on every store as `store.$api`. Mirrors tests/unit/stores.mjs freshPinia and
// main.js (createPinia + pinia.use + app.use) so a spec exercises the real injection path.
import { createPinia, setActivePinia } from 'pinia';
import { createApp, markRaw } from 'vue';

export function freshPinia(api = {}) {
  const pinia = createPinia();
  pinia.use(({ store }) => {
    store.$api = markRaw(api);
  });
  // Plugins are queued until the pinia is installed in an app (as main.js does with app.use);
  // without this the store would have no $api (04-RESEARCH Pitfall 2).
  createApp({}).use(pinia);
  setActivePinia(pinia);
  return pinia;
}
