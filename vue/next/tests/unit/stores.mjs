// Logic spec for the converted shell stores (D3-04, STATE-01 first slice): profile and layout.
// Plain Node with a stub $api installed the way main.js installs the real one (a Pinia plugin).
// Rendering parity stays in Cypress.
import assert from 'node:assert/strict';
import { createPinia, setActivePinia } from 'pinia';
import { createApp, markRaw } from 'vue';
import { useProfileStore } from '../../src/stores/profile.js';
import { useLayoutStore } from '../../src/stores/layout.js';

function freshPinia(api) {
  const pinia = createPinia();
  pinia.use(({ store }) => {
    store.$api = markRaw(api || {});
  });
  // Plugins are queued until the pinia is installed in an app (as main.js does with app.use).
  createApp({}).use(pinia);
  setActivePinia(pinia);
  return pinia;
}

// profile: the "{} until fetched" sentinel
{
  freshPinia();
  const profile = useProfileStore();
  assert.deepEqual(profile.profile, {}, 'initial profile is the {} sentinel');
  assert.equal(profile.getProfile, profile.profile);
}

// profile.fetchProfile: success stores the response
{
  freshPinia({ $get: async (path) => (path === '/profile' ? { success: true, response: { owner: 'o', admin: true } } : null) });
  const profile = useProfileStore();
  const out = await profile.fetchProfile();
  assert.equal(out.owner, 'o');
  assert.equal(profile.profile.admin, true);
}

// success with an empty response stores {} (never undefined)
{
  freshPinia({ $get: async () => ({ success: true }) });
  const profile = useProfileStore();
  profile.saveProfile({ owner: 'old' });
  await profile.fetchProfile();
  assert.deepEqual(profile.profile, {});
}

// a refused reply (not a network error) keeps the existing profile and does not throw
{
  freshPinia({ $get: async () => ({ success: false }) });
  const profile = useProfileStore();
  profile.saveProfile({ owner: 'kept' });
  const out = await profile.fetchProfile();
  assert.equal(out.owner, 'kept');
  assert.equal(profile.profile.owner, 'kept');
}

// ONLY a networkError throws, with the verbatim message, and the profile is not blanked
{
  freshPinia({ $get: async () => ({ success: false, networkError: true }) });
  const profile = useProfileStore();
  profile.saveProfile({ owner: 'kept' });
  await assert.rejects(profile.fetchProfile(), { message: 'Could not reach the server.' });
  assert.equal(profile.profile.owner, 'kept');
}

// a write that stored but whose follow-up read fails resolves with refreshed:false
{
  let reads = 0;
  freshPinia({
    $post: async () => ({ success: true }),
    $get: async () => {
      reads += 1;
      return { success: false, networkError: true };
    },
  });
  const profile = useProfileStore();
  const result = await profile.updateProfile({ first_name: 'A' });
  assert.equal(result.success, true);
  assert.equal(result.refreshed, false);
  assert.equal(reads, 1);
}

// layout: initial state; sidebarStatic is deliberately never defined
{
  freshPinia();
  const layout = useLayoutStore();
  assert.equal(layout.sidebarClose, true);
  assert.equal(layout.sidebarActiveElement, null);
  assert.equal(layout.sidebarStatic, undefined, 'sidebarStatic must stay undefined (Vue 2 never defined it)');
  assert.ok(!('sidebarStatic' in layout.$state));
}

// layout.switchSidebar: a truthy value sets it, a falsy value toggles
{
  freshPinia();
  const layout = useLayoutStore();
  layout.switchSidebar(false);
  assert.equal(layout.sidebarClose, false, 'falsy toggles true -> false');
  layout.switchSidebar();
  assert.equal(layout.sidebarClose, true, 'no value toggles false -> true');
  layout.switchSidebar(true);
  assert.equal(layout.sidebarClose, true, 'truthy sets');
  layout.switchSidebar(0);
  assert.equal(layout.sidebarClose, false, '0 is falsy: toggles');
  layout.switchSidebar('x');
  assert.equal(layout.sidebarClose, 'x', 'a truthy value is stored as given (verbatim Vuex behaviour)');
}

// layout.changeSidebarActive
{
  freshPinia();
  const layout = useLayoutStore();
  layout.changeSidebarActive(3);
  assert.equal(layout.sidebarActiveElement, 3);
}

console.log('OK: profile and layout store logic');
