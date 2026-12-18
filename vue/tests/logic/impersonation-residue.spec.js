// Impersonation enter -> Exit residue round-trip at the store level (D-04, threat T-06-08, Phase 6
// plan 06-05). The REAL AdminUsers confirmImpersonate method and the REAL ImpersonationBanner exit
// method run against the real auth and profile Pinia stores; only the confirm dialog, the router and
// the API transport are stubbed. A reorder, a skipped reset or a token left behind on either side
// of the boundary reddens a case here. The page-level twin is cypress/integration/admin-impersonation.spec.js.
//
// Every token and owner id is synthetic, and nothing here logs a token.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { freshPinia } from './helpers/pinia.js';
import { useAuthStore } from '../../src/stores/auth.js';
import { useProfileStore } from '../../src/stores/profile.js';
import { useAdminStore } from '../../src/stores/admin.js';
import { useAuditlogStore } from '../../src/stores/auditlog.js';
import { useBuildlogStore } from '../../src/stores/buildlog.js';

vi.mock('../../src/ui/confirm.js', () => ({ confirm: vi.fn() }));

import { confirm } from '../../src/ui/confirm.js';
import AdminUsers from '../../src/pages/AdminUsers/AdminUsers.vue';
import ImpersonationBanner from '../../src/components/ImpersonationBanner/ImpersonationBanner.vue';

const NOW = Math.floor(Date.now() / 1000);

// The lib/jwt decoder is JSON.parse(atob(segment)): plain btoa, not base64url.
function forge(claims) {
  const seg = (o) => Buffer.from(JSON.stringify(o)).toString('base64');
  return [seg({ alg: 'HS256', typ: 'JWT' }), seg({ iat: NOW, exp: NOW + 900, ...claims }), 'sig'].join('.');
}

const ADMIN_TOKEN = forge({ owner: 'admin-owner-0', username: 'admin-user', exp: NOW + 3600 });
const IMPERSONATION_TOKEN = forge({ owner: 'victim-owner-1', username: 'victim-user', impersonator_owner: 'admin-owner-0' });
const ADMIN_PROFILE = { owner: 'admin-owner-0', username: 'admin-user', admin: true, info: { email: 'admin@example.test' } };
const VICTIM_PROFILE = { owner: 'victim-owner-1', username: 'victim-user', admin: false, info: { email: 'victim@example.test' } };
const VICTIM_ROW = { owner: 'victim-owner-1', username: 'victim-user', admin: false };

// A recording API double. `token` mirrors the real Api client's held access token, and
// `profileAtRead` captures the profile store at the instant GET /profile is issued (the moment the
// pre-read reset must already have happened).
function makeApi({ impersonation = { success: true, response: { access_token: IMPERSONATION_TOKEN } }, profileReply } = {}) {
  const api = {
    token: null,
    refresh: null,
    calls: [],
    profileAtRead: undefined,
    setAccessToken(t) { api.token = t; },
    setRefreshToken(t) { api.refresh = t; },
    async $post(path) {
      api.calls.push(['POST', path]);
      if (path === '/admin/impersonate') return impersonation;
      return { success: false };
    },
    async $get(path) {
      api.calls.push(['GET', path]);
      if (path === '/profile') {
        // JSON round-trip, not structuredClone: the store value is a reactive Proxy.
        api.profileAtRead = JSON.parse(JSON.stringify(useProfileStore().profile));
        return profileReply || { success: true, response: VICTIM_PROFILE };
      }
      return { success: false };
    },
  };
  return api;
}

// Drive the page's own methods with `this` bound to a plain context (no DOM, no mount).
function pageContext(router) {
  const ctx = { ...AdminUsers.data(), $router: router };
  Object.entries(AdminUsers.methods).forEach(([name, fn]) => { ctx[name] = fn.bind(ctx); });
  return ctx;
}

function bannerContext(router) {
  const ctx = { ...ImpersonationBanner.data(), $router: router };
  Object.entries(ImpersonationBanner.methods).forEach(([name, fn]) => { ctx[name] = fn.bind(ctx); });
  return ctx;
}

// Boot the admin session: admin token held by the stores and the client, admin profile loaded.
function bootAdmin(api) {
  freshPinia(api);
  const auth = useAuthStore();
  const profile = useProfileStore();
  auth.persistSession({ accessToken: ADMIN_TOKEN, refreshToken: null });
  profile.saveProfile(structuredClone(ADMIN_PROFILE));
  // The admin's loaded user directory, as AdminUsers leaves it in the admin store.
  useAdminStore().users = [{ ...VICTIM_ROW, email: 'directory@example.test' }, { owner: 'admin-owner-0', username: 'admin-user', admin: true }];
  // The admin's cached recent activity, as History/the Header leave it in the log stores (WR-01).
  seedAdminActivity();
  return { auth, profile };
}

const ADMIN_AUDIT_ROW = { date: '2026-12-01T10:00:00.000Z', message: 'admin-audit-secret' };
const ADMIN_BUILD_ROW = { id: 'b-admin', build_id: 'b-admin', name: 'admin-build-secret', status: 'OK', date: '2026-12-01T10:05:00.000Z' };

function seedAdminActivity() {
  useAuditlogStore().items = [{ ...ADMIN_AUDIT_ROW }];
  useBuildlogStore().items = [{ ...ADMIN_BUILD_ROW }];
}

// Every string the stores and the client hold, flattened, so a leaked token cannot hide in a
// field this spec did not think to name.
function everythingHeld(api) {
  return JSON.stringify([useAuthStore().$state, useProfileStore().$state, useAdminStore().$state, api.token, api.refresh]);
}

let storage;
beforeEach(() => {
  vi.useFakeTimers();
  storage = { setItem: vi.fn(), removeItem: vi.fn(), getItem: vi.fn(() => null) };
  vi.stubGlobal('window', { localStorage: storage, sessionStorage: storage });
  confirm.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('impersonation ENTER flow (D-04)', () => {
  it('swaps the identity, resets the profile to {} BEFORE the impersonated read, then lands on the dashboard', async () => {
    const api = makeApi();
    const { auth, profile } = bootAdmin(api);
    expect(auth.accessToken).toBe(ADMIN_TOKEN);
    confirm.mockResolvedValue(true);
    const router = { push: vi.fn() };
    await pageContext(router).confirmImpersonate(VICTIM_ROW);

    // The pre-read reset: the admin profile is gone by the time /profile is requested.
    expect(api.profileAtRead).toEqual({});
    // The strict order: mint, then read the profile (no extra request in between).
    expect(api.calls).toEqual([['POST', '/admin/impersonate'], ['GET', '/profile']]);
    // The identity is fully the impersonated one, in the store and on the client.
    expect(auth.accessToken).toBe(IMPERSONATION_TOKEN);
    expect(api.token).toBe(IMPERSONATION_TOKEN);
    expect(auth.refreshToken).toBeNull();
    expect(api.refresh).toBeNull();
    expect(profile.profile).toEqual(VICTIM_PROFILE);
    // The admin's user directory does not ride along into the impersonated session.
    expect(useAdminStore().users).toEqual([]);
    expect(everythingHeld(api)).not.toContain('directory@example.test');
    expect(router.push).toHaveBeenCalledExactlyOnceWith('/app/dashboard');
    // The admin token is gone from everything held.
    expect(everythingHeld(api)).not.toContain(ADMIN_TOKEN);
  });

  it('never writes the minted token to localStorage or sessionStorage', async () => {
    const api = makeApi();
    bootAdmin(api);
    confirm.mockResolvedValue(true);
    await pageContext({ push: vi.fn() }).confirmImpersonate(VICTIM_ROW);
    expect(storage.setItem).not.toHaveBeenCalled();
    // persistSession scrubs the legacy keys (removeItem), nothing else touches storage.
    expect(storage.removeItem).toHaveBeenCalled();
  });

  it('fails closed when the impersonated profile read fails: the profile stays {}', async () => {
    const api = makeApi({ profileReply: { success: false, networkError: true } });
    const { profile } = bootAdmin(api);
    confirm.mockResolvedValue(true);
    const router = { push: vi.fn() };
    await pageContext(router).confirmImpersonate(VICTIM_ROW);
    expect(profile.profile).toEqual({});
    expect(JSON.stringify(profile.profile)).not.toContain('admin');
    expect(router.push).toHaveBeenCalledWith('/app/dashboard');
  });

  it('changes NO identity when the server reply has no access_token', async () => {
    const api = makeApi({ impersonation: { success: true, response: {} } });
    const { auth, profile } = bootAdmin(api);
    confirm.mockResolvedValue(true);
    const router = { push: vi.fn() };
    const ctx = pageContext(router);
    await ctx.confirmImpersonate(VICTIM_ROW);
    expect(ctx.error).toBe('Impersonation token missing from server response.');
    expect(auth.accessToken).toBe(ADMIN_TOKEN);
    expect(api.token).toBe(ADMIN_TOKEN);
    expect(profile.profile).toEqual(ADMIN_PROFILE);
    expect(api.calls).toEqual([['POST', '/admin/impersonate']]);
    expect(router.push).not.toHaveBeenCalled();
  });

  it('changes NO identity when the server refuses the impersonation', async () => {
    const api = makeApi({ impersonation: { success: false, response: 'forbidden' } });
    const { auth, profile } = bootAdmin(api);
    confirm.mockResolvedValue(true);
    const router = { push: vi.fn() };
    const ctx = pageContext(router);
    await ctx.confirmImpersonate(VICTIM_ROW);
    expect(ctx.error).toBe('forbidden');
    expect(auth.accessToken).toBe(ADMIN_TOKEN);
    expect(profile.profile).toEqual(ADMIN_PROFILE);
    expect(router.push).not.toHaveBeenCalled();
  });

  it('sends nothing when the confirm is declined', async () => {
    const api = makeApi();
    const { auth, profile } = bootAdmin(api);
    confirm.mockResolvedValue(false);
    const router = { push: vi.fn() };
    await pageContext(router).confirmImpersonate(VICTIM_ROW);
    expect(api.calls).toEqual([]);
    expect(auth.accessToken).toBe(ADMIN_TOKEN);
    expect(profile.profile).toEqual(ADMIN_PROFILE);
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe('impersonation resets the cached audit/build stores (WR-01, T-06-08)', () => {
  it('ENTER drops the admin audit and build rows so the impersonated Dashboard cannot show them', async () => {
    const api = makeApi();
    bootAdmin(api);
    // Precondition: the admin really holds rows before the swap.
    expect(useAuditlogStore().items).toHaveLength(1);
    expect(useBuildlogStore().items).toHaveLength(1);
    confirm.mockResolvedValue(true);
    await pageContext({ push: vi.fn() }).confirmImpersonate(VICTIM_ROW);
    expect(useAuditlogStore().items).toEqual([]);
    expect(useBuildlogStore().items).toEqual([]);
    const held = JSON.stringify([useAuditlogStore().$state, useBuildlogStore().$state]);
    expect(held).not.toContain('admin-audit-secret');
    expect(held).not.toContain('admin-build-secret');
  });

  it('ENTER keeps the admin rows when the identity swap never happens (no token, refused, declined)', async () => {
    const cases = [
      [{ impersonation: { success: true, response: {} } }, true],
      [{ impersonation: { success: false, response: 'forbidden' } }, true],
      [{}, false],
    ];
    for (const [opts, confirmed] of cases) {
      const api = makeApi(opts);
      bootAdmin(api);
      confirm.mockResolvedValue(confirmed);
      await pageContext({ push: vi.fn() }).confirmImpersonate(VICTIM_ROW);
      expect(useAuditlogStore().items).toEqual([ADMIN_AUDIT_ROW]);
      expect(useBuildlogStore().items).toEqual([ADMIN_BUILD_ROW]);
    }
  });

  it('EXIT drops the impersonated user rows (and the directory) again, on the single guarded exit', async () => {
    const api = makeApi();
    bootAdmin(api);
    confirm.mockResolvedValue(true);
    await pageContext({ push: vi.fn() }).confirmImpersonate(VICTIM_ROW);
    // While impersonating, the impersonated user's own activity is loaded (e.g. by the History page).
    useAuditlogStore().items = [{ date: '2026-12-02T10:00:00.000Z', message: 'victim-audit-secret' }];
    useBuildlogStore().items = [{ id: 'b-victim', name: 'victim-build-secret' }];
    useAdminStore().users = [{ owner: 'late-directory-owner' }];

    const router = { push: vi.fn() };
    const banner = bannerContext(router);
    await Promise.all([banner.exit(), banner.exit()]);

    expect(useAuditlogStore().items).toEqual([]);
    expect(useBuildlogStore().items).toEqual([]);
    expect(useAdminStore().users).toEqual([]);
    const held = JSON.stringify([useAuditlogStore().$state, useBuildlogStore().$state, useAdminStore().$state]);
    expect(held).not.toContain('victim-audit-secret');
    expect(held).not.toContain('victim-build-secret');
    expect(router.push).toHaveBeenCalledTimes(1);
  });
});

describe('impersonation enter -> Exit round-trip leaves no residue (D-04, T-06-08)', () => {
  async function enter(api) {
    const stores = bootAdmin(api);
    confirm.mockResolvedValue(true);
    await pageContext({ push: vi.fn() }).confirmImpersonate(VICTIM_ROW);
    return stores;
  }

  it('Exit clears both tokens, the client token, the profile and the expiry timer', async () => {
    const api = makeApi();
    const { auth, profile } = await enter(api);
    // Enter armed exactly the impersonation expiry timer (the admin one was replaced).
    expect(vi.getTimerCount()).toBe(1);

    const router = { push: vi.fn() };
    await bannerContext(router).exit();

    expect(auth.accessToken).toBeNull();
    expect(auth.refreshToken).toBeNull();
    expect(auth.user).toBeNull();
    expect(api.token).toBeNull();
    expect(api.refresh).toBeNull();
    expect(profile.profile).toEqual({});
    expect(vi.getTimerCount()).toBe(0);
    expect(router.push).toHaveBeenCalledExactlyOnceWith('/login');
    const held = everythingHeld(api);
    expect(held).not.toContain(IMPERSONATION_TOKEN);
    expect(held).not.toContain(ADMIN_TOKEN);
    expect(held).not.toContain('victim');
    expect(held).not.toContain('admin-owner-0');
    expect(held).not.toContain('directory@example.test');
    expect(useAdminStore().users).toEqual([]);
  });

  it('the countdown-expiry and a manual click resolve to a single exit', async () => {
    const api = makeApi();
    await enter(api);
    const router = { push: vi.fn() };
    const banner = bannerContext(router);
    await Promise.all([banner.exit(), banner.exit()]);
    await banner.exit();
    expect(router.push).toHaveBeenCalledTimes(1);
  });

  it('stays clean when the impersonated profile read had failed before Exit', async () => {
    const api = makeApi({ profileReply: { success: false, networkError: true } });
    const { auth, profile } = await enter(api);
    expect(profile.profile).toEqual({});
    await bannerContext({ push: vi.fn() }).exit();
    expect(auth.accessToken).toBeNull();
    expect(profile.profile).toEqual({});
    expect(everythingHeld(api)).not.toContain(IMPERSONATION_TOKEN);
  });

  it('persistSession with no token clears the session instead of keeping the previous one', () => {
    const api = makeApi();
    const { auth } = bootAdmin(api);
    expect(auth.persistSession({ accessToken: null })).toBe(false);
    expect(auth.accessToken).toBeNull();
    expect(api.token).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });
});
