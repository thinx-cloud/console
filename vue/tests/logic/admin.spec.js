// Logic spec for the admin store (STATE-01, STATE-02, TEST-02; 04-RESEARCH V1, V3).
// The real core/api.js runs over a stubbed global fetch for fetchUsers; the two pass-throughs use a
// stub $api. Fixtures are synthetic owner ids; nothing here logs a request body. The store adds no
// client-side authorization decision: the API enforces admin and the router guard is the UX gate.
import { afterEach, describe, expect, it, vi } from 'vitest';
import Api from '../../src/core/api.js';
import { useAdminStore } from '../../src/stores/admin.js';
import { freshPinia } from './helpers/pinia.js';
import { reply, reject } from './helpers/fake-fetch.js';

const HOST = 'http://localhost';
const SEED = [{ owner: 'seed-owner', username: 'seed' }];

function storeOver(api) {
  freshPinia(api);
  return useAdminStore();
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('admin.fetchUsers', () => {
  // V1: ONLY a request that never got a response throws, and the list is not blanked.
  it('throws "Could not reach the server." when fetch rejects, leaving users intact', async () => {
    vi.stubGlobal('fetch', reject());
    const store = storeOver(new Api(HOST));
    store.users = structuredClone(SEED);
    await expect(store.fetchUsers()).rejects.toThrow('Could not reach the server.');
    expect(store.users).toEqual(SEED);
  });

  // V3: a refused reply is not a network error: no throw, users kept, raw result returned.
  it('keeps users on a refused JSON reply and resolves to the raw result', async () => {
    vi.stubGlobal('fetch', reply(502, { success: false }));
    const store = storeOver(new Api(HOST));
    store.users = structuredClone(SEED);
    const out = await store.fetchUsers();
    expect(out.success).toBe(false);
    expect(out.networkError).toBeFalsy();
    expect(store.users).toEqual(SEED);
  });

  it('sets users from a success and returns the raw result, not the users array', async () => {
    const rows = [{ owner: 'o-1', username: 'u1' }, { owner: 'o-2', username: 'u2' }];
    vi.stubGlobal('fetch', reply(200, { success: true, response: rows }));
    const store = storeOver(new Api(HOST));
    const out = await store.fetchUsers();
    expect(out.success).toBe(true);
    expect(out.response).toEqual(rows);
    expect(out).not.toBe(store.users);
    expect(Array.isArray(out)).toBe(false);
    expect(store.users).toEqual(rows);
    expect(store.getUsers).toBe(store.users);
  });
});

describe('admin pass-throughs', () => {
  it('revokeSession calls $delete once with the owner path and returns its result', async () => {
    const done = { success: true };
    const api = { $delete: vi.fn(async () => done), $get: vi.fn(), $post: vi.fn() };
    const store = storeOver(api);
    const out = await store.revokeSession({ owner: 'o' });
    expect(out).toBe(done);
    expect(api.$delete).toHaveBeenCalledTimes(1);
    expect(api.$delete).toHaveBeenCalledWith('/admin/session/o');
    expect(api.$get).not.toHaveBeenCalled();
    expect(api.$post).not.toHaveBeenCalled();
  });

  it('impersonate calls $post once with the JSON owner body and returns its result', async () => {
    const done = { success: true, response: { token: 'synthetic' } };
    const api = { $post: vi.fn(async () => done), $get: vi.fn(), $delete: vi.fn() };
    const store = storeOver(api);
    const out = await store.impersonate({ owner: 'o' });
    expect(out).toBe(done);
    expect(api.$post).toHaveBeenCalledTimes(1);
    expect(api.$post).toHaveBeenCalledWith('/admin/impersonate', '{"owner":"o"}');
    expect(api.$get).not.toHaveBeenCalled();
    expect(api.$delete).not.toHaveBeenCalled();
  });
});

describe('admin state shape', () => {
  it('starts with no users and gives each fresh pinia its own state', () => {
    const first = storeOver({});
    expect(first.users).toEqual([]);
    first.users = structuredClone(SEED);
    const second = storeOver({});
    expect(second.users).toEqual([]);
  });
});
