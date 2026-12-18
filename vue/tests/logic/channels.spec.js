// Logic spec for the channels store (STATE-01, STATE-02; 04-RESEARCH V1, V3, V5, V9).
// The real core/api.js runs over a stubbed global fetch for the network envelope. Fixtures are
// synthetic and nothing here logs a request body.
import { afterEach, describe, expect, it, vi } from 'vitest';
import Api from '../../src/core/api.js';
import { useChannelsStore } from '../../src/stores/channels.js';
import { freshPinia } from './helpers/pinia.js';
import { reply, reject } from './helpers/fake-fetch.js';

const HOST = 'http://localhost';
const SEED = [{ id: '0', mesh_id: 'seed-mesh', alias: 'seed-alias' }];

function storeOver(api) {
  freshPinia(api);
  return useChannelsStore();
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('channels.fetchItems', () => {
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

  it('sets an empty list on a { success: true } envelope with no data', async () => {
    vi.stubGlobal('fetch', reply(200, { success: true }));
    const store = storeOver(new Api(HOST));
    store.items = structuredClone(SEED);
    await expect(store.fetchItems()).resolves.toEqual([]);
    expect(store.items).toEqual([]);
  });

  // V9: {id, ...item}, the item wins over the positional id.
  it('keys rows by position as {id, ...item}', async () => {
    vi.stubGlobal('fetch', reply(200, {
      success: true,
      response: [{ mesh_id: 'm-0', alias: 'a-0' }, { mesh_id: 'm-1', alias: 'a-1' }],
    }));
    const store = storeOver(new Api(HOST));
    const items = await store.fetchItems();
    expect(items).toEqual([
      { id: '0', mesh_id: 'm-0', alias: 'a-0' },
      { id: '1', mesh_id: 'm-1', alias: 'a-1' },
    ]);
    expect(Object.keys(items[0])[0]).toBe('id');
    expect(store.getItems).toBe(store.items);
  });

  it('lets a backend-supplied id override the positional id', async () => {
    vi.stubGlobal('fetch', reply(200, {
      success: true,
      response: [{ id: 'backend-id', mesh_id: 'm-2', alias: 'a-2' }],
    }));
    const store = storeOver(new Api(HOST));
    const items = await store.fetchItems();
    expect(items[0].id).toBe('backend-id');
  });
});

describe('channels write actions (refresh-after-write)', () => {
  // V5: a stored write stays a success when only the follow-up read fails.
  it('createItem resolves { ...result, refreshed: false } after exactly one follow-up $get', async () => {
    const written = { success: true };
    const api = {
      $put: vi.fn(async () => written),
      $get: vi.fn(async () => ({ success: false, networkError: true })),
    };
    const store = storeOver(api);
    const out = await store.createItem({ mesh_id: 'm-3', alias: 'a-3' });
    expect(out).toEqual({ ...written, refreshed: false });
    expect(api.$put).toHaveBeenCalledTimes(1);
    expect(api.$put.mock.calls[0][0]).toBe('/mesh');
    expect(api.$put.mock.calls[0][1]).toBe(JSON.stringify({ mesh_id: 'm-3', alias: 'a-3' }));
    expect(api.$get).toHaveBeenCalledTimes(1);
    expect(api.$get.mock.calls[0][0]).toBe('/mesh');
  });

  it('createItem returns the result as is when the follow-up read succeeds', async () => {
    const written = { success: true };
    const api = {
      $put: vi.fn(async () => written),
      $get: vi.fn(async () => ({ success: true, response: [{ mesh_id: 'm-4', alias: 'a-4' }] })),
    };
    const store = storeOver(api);
    const out = await store.createItem({ mesh_id: 'm-4', alias: 'a-4' });
    expect(out).toBe(written);
    expect(out.refreshed).toBeUndefined();
    expect(api.$get).toHaveBeenCalledTimes(1);
    expect(store.items).toHaveLength(1);
  });

  it('createItem returns a failed write unchanged with no follow-up $get', async () => {
    const refused = { success: false, status: 400 };
    const api = { $put: vi.fn(async () => refused), $get: vi.fn() };
    const store = storeOver(api);
    const out = await store.createItem({ mesh_id: 'm-5', alias: 'a-5' });
    expect(out).toBe(refused);
    expect(api.$get).not.toHaveBeenCalled();
  });

  it('deleteItems sends the mesh_ids and applies the same refresh rule', async () => {
    const api = {
      $delete: vi.fn(async () => ({ success: true })),
      $get: vi.fn(async () => ({ success: false, networkError: true })),
    };
    const store = storeOver(api);
    const out = await store.deleteItems(['m-6']);
    expect(out).toEqual({ success: true, refreshed: false });
    expect(api.$delete.mock.calls[0][0]).toBe('/mesh');
    expect(api.$delete.mock.calls[0][1]).toBe(JSON.stringify({ mesh_ids: ['m-6'] }));
    expect(api.$get).toHaveBeenCalledTimes(1);
  });

  it('deleteItems returns a failed write unchanged with no follow-up $get', async () => {
    const refused = { success: false };
    const api = { $delete: vi.fn(async () => refused), $get: vi.fn() };
    const store = storeOver(api);
    expect(await store.deleteItems(['m-7'])).toBe(refused);
    expect(api.$get).not.toHaveBeenCalled();
  });
});

describe('channels state shape', () => {
  it('starts empty with the two verbatim headers', () => {
    const store = storeOver({});
    expect(store.items).toEqual([]);
    expect(store.getHeaders).toEqual([
      { title: 'alias', prop: 'alias', pos: 0 },
      { title: 'mesh_id', prop: 'mesh_id', pos: 1 },
    ]);
  });

  it('gives each fresh pinia its own state (factory form)', () => {
    const first = storeOver({});
    first.items = structuredClone(SEED);
    const second = storeOver({});
    expect(second.items).toEqual([]);
  });
});
