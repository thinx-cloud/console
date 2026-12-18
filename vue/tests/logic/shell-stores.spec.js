// Logic spec for the converted shell stores (D3-04, STATE-01 first slice): profile and layout.
// Folded from the former plain-Node tests/unit/stores.mjs into Vitest (04-06). A stub $api is
// installed the way main.js installs the real one (a Pinia plugin, see helpers/pinia.js).
// Rendering parity stays in Cypress.
import { describe, expect, it } from 'vitest';
import { useProfileStore } from '../../src/stores/profile.js';
import { useLayoutStore } from '../../src/stores/layout.js';
import { freshPinia } from './helpers/pinia.js';

describe('profile: the {} sentinel', () => {
  it('starts as the {} sentinel', () => {
    freshPinia();
    const profile = useProfileStore();
    expect(profile.profile).toEqual({});
    expect(profile.getProfile).toBe(profile.profile);
  });
});

describe('profile.fetchProfile', () => {
  it('success stores the response', async () => {
    freshPinia({ $get: async (path) => (path === '/profile' ? { success: true, response: { owner: 'o', admin: true } } : null) });
    const profile = useProfileStore();
    const out = await profile.fetchProfile();
    expect(out.owner).toBe('o');
    expect(profile.profile.admin).toBe(true);
  });

  it('success with an empty response stores {} (never undefined)', async () => {
    freshPinia({ $get: async () => ({ success: true }) });
    const profile = useProfileStore();
    profile.saveProfile({ owner: 'old' });
    await profile.fetchProfile();
    expect(profile.profile).toEqual({});
  });

  it('a refused reply (not a network error) keeps the existing profile and does not throw', async () => {
    freshPinia({ $get: async () => ({ success: false }) });
    const profile = useProfileStore();
    profile.saveProfile({ owner: 'kept' });
    const out = await profile.fetchProfile();
    expect(out.owner).toBe('kept');
    expect(profile.profile.owner).toBe('kept');
  });

  it('ONLY a networkError throws, with the verbatim message, and the profile is not blanked', async () => {
    freshPinia({ $get: async () => ({ success: false, networkError: true }) });
    const profile = useProfileStore();
    profile.saveProfile({ owner: 'kept' });
    await expect(profile.fetchProfile()).rejects.toThrow('Could not reach the server.');
    expect(profile.profile.owner).toBe('kept');
  });
});

describe('profile.updateProfile', () => {
  it('a write that stored but whose follow-up read fails resolves with refreshed:false', async () => {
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
    expect(result.success).toBe(true);
    expect(result.refreshed).toBe(false);
    expect(reads).toBe(1);
  });
});

describe('layout', () => {
  it('initial state; sidebarStatic is deliberately never defined', () => {
    freshPinia();
    const layout = useLayoutStore();
    expect(layout.sidebarClose).toBe(true);
    expect(layout.sidebarActiveElement).toBeNull();
    // Vue 2 never defined sidebarStatic: it must stay undefined.
    expect(layout.sidebarStatic).toBeUndefined();
    expect('sidebarStatic' in layout.$state).toBe(false);
  });

  it('switchSidebar: a truthy value sets it, a falsy value toggles', () => {
    freshPinia();
    const layout = useLayoutStore();
    layout.switchSidebar(false);
    expect(layout.sidebarClose).toBe(false); // falsy toggles true -> false
    layout.switchSidebar();
    expect(layout.sidebarClose).toBe(true); // no value toggles false -> true
    layout.switchSidebar(true);
    expect(layout.sidebarClose).toBe(true); // truthy sets
    layout.switchSidebar(0);
    expect(layout.sidebarClose).toBe(false); // 0 is falsy: toggles
    layout.switchSidebar('x');
    expect(layout.sidebarClose).toBe('x'); // a truthy value is stored as given (verbatim Vuex behaviour)
  });

  it('changeSidebarActive sets the active element', () => {
    freshPinia();
    const layout = useLayoutStore();
    layout.changeSidebarActive(3);
    expect(layout.sidebarActiveElement).toBe(3);
  });
});
