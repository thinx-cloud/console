// Logic spec for the devices store (STATE-01, STATE-02; 04-RESEARCH V1, V2, V3, V5, V9).
// The real core/api.js runs over a stubbed global fetch for the network envelope. Fixtures are
// synthetic (fake udids and aliases) and nothing here logs a request body.
import { afterEach, describe, expect, it, vi } from 'vitest';
import Api from '../../src/core/api.js';
import { useDevicesStore } from '../../src/stores/devices.js';
import { freshPinia } from './helpers/pinia.js';
import { reply, reject } from './helpers/fake-fetch.js';

const HOST = 'http://localhost';
const SEED = [{ udid: 'seed-1', alias: 'seed', id: 'seed-1' }];

function storeOver(api) {
  freshPinia(api);
  return useDevicesStore();
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('devices.fetchItems (networkError-only throw)', () => {
  // V1: ONLY a request that never got a response throws, and the list is not blanked.
  it('throws "Could not reach the server." when fetch rejects, leaving the list intact', async () => {
    vi.stubGlobal('fetch', reject());
    const store = storeOver(new Api(HOST));
    store.items = structuredClone(SEED);
    await expect(store.fetchItems()).rejects.toThrow('Could not reach the server.');
    expect(store.items).toEqual(SEED);
  });

  // V3: a refused reply is not a network error, so it neither throws nor drops the list.
  it('keeps the list on a refused JSON reply (502 with a success:false envelope)', async () => {
    vi.stubGlobal('fetch', reply(502, { success: false }));
    const store = storeOver(new Api(HOST));
    store.items = structuredClone(SEED);
    await expect(store.fetchItems()).resolves.toEqual(SEED);
    expect(store.items).toEqual(SEED);
  });

  it('sets an empty list on a { success: true } envelope with no array', async () => {
    vi.stubGlobal('fetch', reply(200, { success: true }));
    const store = storeOver(new Api(HOST));
    store.items = structuredClone(SEED);
    await expect(store.fetchItems()).resolves.toEqual([]);
    expect(store.items).toEqual([]);
  });

  // V9: id is forced after the spread, so it is the udid even when the backend sends an id.
  it('shapes rows as {...item, id: udid} with the id forced after the spread', async () => {
    vi.stubGlobal('fetch', reply(200, {
      success: true,
      response: [{ udid: 'u1', alias: 'a' }, { udid: 'u2', alias: 'b', id: 'backend-id' }],
    }));
    const store = storeOver(new Api(HOST));
    const items = await store.fetchItems();
    expect(items).toEqual([
      { alias: 'a', udid: 'u1', id: 'u1' },
      { alias: 'b', udid: 'u2', id: 'u2' },
    ]);
    expect(store.getItems).toBe(store.items);
  });

  it('getByUdid returns a function that finds a device by udid', async () => {
    vi.stubGlobal('fetch', reply(200, { success: true, response: [{ udid: 'u1', alias: 'a' }] }));
    const store = storeOver(new Api(HOST));
    await store.fetchItems();
    expect(typeof store.getByUdid).toBe('function');
    expect(store.getByUdid('u1')).toEqual({ alias: 'a', udid: 'u1', id: 'u1' });
    expect(store.getByUdid('missing')).toBeUndefined();
  });
});

describe('devices.loadDevices (strict throw)', () => {
  // V2: any non-success or non-array answer throws the load error.
  it('throws "Could not load devices." on a 502 JSON reply', async () => {
    vi.stubGlobal('fetch', reply(502, { success: false }));
    const store = storeOver(new Api(HOST));
    store.items = structuredClone(SEED);
    await expect(store.loadDevices()).rejects.toThrow('Could not load devices.');
    expect(store.items).toEqual(SEED);
  });

  it('throws on { success: false }', async () => {
    vi.stubGlobal('fetch', reply(200, { success: false }));
    const store = storeOver(new Api(HOST));
    await expect(store.loadDevices()).rejects.toThrow('Could not load devices.');
  });

  it('throws on a success whose response is not an array', async () => {
    vi.stubGlobal('fetch', reply(200, { success: true, response: { not: 'an array' } }));
    const store = storeOver(new Api(HOST));
    store.items = structuredClone(SEED);
    await expect(store.loadDevices()).rejects.toThrow('Could not load devices.');
    expect(store.items).toEqual(SEED);
  });

  it('throws the load error (not the network error) when fetch rejects', async () => {
    vi.stubGlobal('fetch', reject());
    const store = storeOver(new Api(HOST));
    await expect(store.loadDevices()).rejects.toThrow('Could not load devices.');
  });

  it('maps a valid array with id forced to udid, including an empty one', async () => {
    vi.stubGlobal('fetch', reply(200, { success: true, response: [{ udid: 'u1', id: 'x' }] }));
    const store = storeOver(new Api(HOST));
    await expect(store.loadDevices()).resolves.toEqual([{ udid: 'u1', id: 'u1' }]);
    vi.stubGlobal('fetch', reply(200, { success: true, response: [] }));
    await expect(store.loadDevices()).resolves.toEqual([]);
    expect(store.items).toEqual([]);
  });
});

describe('devices.revokeDevices (inline guarded refresh)', () => {
  // V5: a stored revoke stays a success when only the follow-up read fails.
  it('resolves { ...result, refreshed: false } after exactly one follow-up $get', async () => {
    const revoked = { success: true };
    const api = {
      $delete: vi.fn(async () => revoked),
      $get: vi.fn(async () => ({ success: false, networkError: true })),
    };
    const store = storeOver(api);
    const out = await store.revokeDevices(['u1']);
    expect(out).toEqual({ ...revoked, refreshed: false });
    expect(api.$delete).toHaveBeenCalledTimes(1);
    expect(api.$delete.mock.calls[0][0]).toBe('/device');
    expect(api.$delete.mock.calls[0][1]).toBe(JSON.stringify({ udids: ['u1'] }));
    expect(api.$get).toHaveBeenCalledTimes(1);
    expect(api.$get.mock.calls[0][0]).toBe('/device');
  });

  it('returns the raw result and refreshes the list when the follow-up read works', async () => {
    const revoked = { success: true };
    const api = {
      $delete: vi.fn(async () => revoked),
      $get: vi.fn(async () => ({ success: true, response: [{ udid: 'u2' }] })),
    };
    const store = storeOver(api);
    const out = await store.revokeDevices(['u1']);
    expect(out).toBe(revoked);
    expect(store.items).toEqual([{ udid: 'u2', id: 'u2' }]);
    expect(api.$get).toHaveBeenCalledTimes(1);
  });

  it('returns a failed revoke unchanged with ZERO follow-up $get', async () => {
    const refused = { success: false, status: 400 };
    const api = { $delete: vi.fn(async () => refused), $get: vi.fn() };
    const store = storeOver(api);
    const out = await store.revokeDevices(['u1']);
    expect(out).toBe(refused);
    expect(api.$get).not.toHaveBeenCalled();
  });
});

describe('devices pass-through actions', () => {
  it('buildFirmware and pushConfiguration return the raw result and never read', async () => {
    const built = { success: true, build_id: 'b1' };
    const pushed = { success: true };
    const api = {
      $post: vi.fn(async (path) => (path === '/build' ? built : pushed)),
      $get: vi.fn(),
    };
    const store = storeOver(api);
    expect(await store.buildFirmware({ udid: 'u1', source_id: 's1' })).toBe(built);
    expect(await store.pushConfiguration({ udids: ['u1'], enviros: ['E'], reset_devices: false })).toBe(pushed);
    expect(api.$post.mock.calls[0]).toEqual([
      '/build',
      JSON.stringify({ build: { udid: 'u1', source_id: 's1', dryrun: false } }),
    ]);
    expect(api.$post.mock.calls[1]).toEqual([
      '/device/configuration',
      JSON.stringify({ udids: ['u1'], enviros: ['E'], reset_devices: false }),
    ]);
    expect(api.$get).not.toHaveBeenCalled();
  });

  it('transferDevices, fetchDeviceDetail and updateDevice send one request each', async () => {
    const out = { success: true };
    const api = {
      $post: vi.fn(async () => out),
      $put: vi.fn(async () => out),
      $get: vi.fn(),
    };
    const store = storeOver(api);
    expect(await store.transferDevices({ udids: ['u1'], to: 'x@example.invalid', mig_sources: true, mig_apikeys: false })).toBe(out);
    expect(api.$post.mock.calls[0]).toEqual([
      '/transfer/request',
      JSON.stringify({ udids: ['u1'], to: 'x@example.invalid', mig_sources: true, mig_apikeys: false }),
    ]);
    expect(await store.fetchDeviceDetail({ udid: 'u1' })).toBe(out);
    expect(api.$post.mock.calls[1]).toEqual(['/device', JSON.stringify({ udid: 'u1' })]);
    expect(await store.updateDevice({ udid: 'u1', changes: { alias: 'z' } })).toBe(out);
    expect(api.$put.mock.calls[0]).toEqual([
      '/device',
      JSON.stringify({ changes: { udid: 'u1', alias: 'z' } }),
    ]);
    expect(api.$get).not.toHaveBeenCalled();
  });

  it('attach/detach source and mesh hit their routes with the verbatim bodies', async () => {
    const out = { success: true };
    const api = { $put: vi.fn(async () => out), $get: vi.fn() };
    const store = storeOver(api);
    await store.attachSource({ udid: 'u1', source_id: 's1' });
    await store.detachSource({ udid: 'u1' });
    await store.attachMesh({ udid: 'u1', mesh_id: 'm1' });
    await store.detachMesh({ udid: 'u1', mesh_id: 'm1' });
    expect(api.$put.mock.calls).toEqual([
      ['/source/attach', JSON.stringify({ udid: 'u1', source_id: 's1' })],
      ['/source/detach', JSON.stringify({ udid: 'u1' })],
      ['/mesh/attach', JSON.stringify({ udid: 'u1', mesh_id: 'm1' })],
      ['/mesh/detach', JSON.stringify({ udid: 'u1', mesh_id: 'm1' })],
    ]);
    expect(api.$get).not.toHaveBeenCalled();
  });
});

describe('devices state shape', () => {
  it('starts empty with the four verbatim headers', () => {
    const store = storeOver({});
    expect(store.items).toEqual([]);
    expect(store.getHeaders).toEqual([
      { title: 'alias', prop: 'alias', pos: 0 },
      { title: 'platform', prop: 'platform', pos: 1 },
      { title: 'firmware', prop: 'firmware', pos: 2 },
      { title: 'status', prop: 'status', pos: 3 },
    ]);
  });

  it('gives each fresh pinia its own state (factory form)', () => {
    const first = storeOver({});
    first.items = structuredClone(SEED);
    const second = storeOver({});
    expect(second.items).toEqual([]);
  });
});
