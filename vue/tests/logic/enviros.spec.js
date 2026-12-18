// Logic spec for the enviros store (STATE-01, STATE-02; 04-RESEARCH V1, V2, V3, V5, V9).
// The real core/api.js runs over a stubbed global fetch for the network envelope. Fixtures are
// synthetic placeholder names and values (never real credentials) and nothing here logs a
// request body.
import { afterEach, describe, expect, it, vi } from 'vitest';
import Api from '../../src/core/api.js';
import { useEnvirosStore } from '../../src/stores/enviros.js';
import { freshPinia } from './helpers/pinia.js';
import { reply, reject } from './helpers/fake-fetch.js';

const HOST = 'http://localhost';
const SEED = [{ id: 0, label: 'SEED_VAR' }];

function storeOver(api) {
  freshPinia(api);
  return useEnvirosStore();
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('enviros.fetchItems (networkError-only throw)', () => {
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

  it('does not throw on a refused reply that is not a network error', async () => {
    vi.stubGlobal('fetch', reply(502, { error: 'bad gateway' }));
    const store = storeOver(new Api(HOST));
    await expect(store.fetchItems()).resolves.toEqual([]);
  });

  it('sets an empty list on a { success: true } envelope with no array', async () => {
    vi.stubGlobal('fetch', reply(200, { success: true }));
    const store = storeOver(new Api(HOST));
    store.items = structuredClone(SEED);
    await expect(store.fetchItems()).resolves.toEqual([]);
    expect(store.items).toEqual([]);
  });

  // V9: a string[] maps to {id: index, label}.
  it('maps a string array to {id: index, label} rows', async () => {
    vi.stubGlobal('fetch', reply(200, { success: true, response: ['a', 'b'] }));
    const store = storeOver(new Api(HOST));
    const items = await store.fetchItems();
    expect(items).toEqual([{ id: 0, label: 'a' }, { id: 1, label: 'b' }]);
    expect(typeof items[0].id).toBe('number');
    expect(store.getItems).toBe(store.items);
  });
});

describe('enviros.loadItems (strict throw)', () => {
  // V2: any non-success or non-array answer throws the load error.
  it('throws "Could not load environment variables." on a 502 JSON reply', async () => {
    vi.stubGlobal('fetch', reply(502, { success: false }));
    const store = storeOver(new Api(HOST));
    store.items = structuredClone(SEED);
    await expect(store.loadItems()).rejects.toThrow('Could not load environment variables.');
    expect(store.items).toEqual(SEED);
  });

  it('throws on { success: false }', async () => {
    vi.stubGlobal('fetch', reply(200, { success: false }));
    const store = storeOver(new Api(HOST));
    await expect(store.loadItems()).rejects.toThrow('Could not load environment variables.');
  });

  it('throws on a success whose response is not an array', async () => {
    vi.stubGlobal('fetch', reply(200, { success: true, response: { not: 'an array' } }));
    const store = storeOver(new Api(HOST));
    store.items = structuredClone(SEED);
    await expect(store.loadItems()).rejects.toThrow('Could not load environment variables.');
    expect(store.items).toEqual(SEED);
  });

  it('throws on a success with no response at all', async () => {
    vi.stubGlobal('fetch', reply(200, { success: true }));
    const store = storeOver(new Api(HOST));
    await expect(store.loadItems()).rejects.toThrow('Could not load environment variables.');
  });

  it('throws the load error (not the network error) when fetch rejects', async () => {
    vi.stubGlobal('fetch', reject());
    const store = storeOver(new Api(HOST));
    await expect(store.loadItems()).rejects.toThrow('Could not load environment variables.');
  });

  it('maps a valid string array, including an empty one', async () => {
    vi.stubGlobal('fetch', reply(200, { success: true, response: ['a', 'b'] }));
    const store = storeOver(new Api(HOST));
    await expect(store.loadItems()).resolves.toEqual([{ id: 0, label: 'a' }, { id: 1, label: 'b' }]);
    vi.stubGlobal('fetch', reply(200, { success: true, response: [] }));
    await expect(store.loadItems()).resolves.toEqual([]);
    expect(store.items).toEqual([]);
  });
});

describe('enviros write actions (refresh-after-write)', () => {
  // V5: a stored write stays a success when only the follow-up read fails.
  it('createItem resolves { ...result, refreshed: false } after exactly one follow-up $get', async () => {
    const written = { success: true };
    const api = {
      $put: vi.fn(async () => written),
      $get: vi.fn(async () => ({ success: false, networkError: true })),
    };
    const store = storeOver(api);
    const out = await store.createItem({ key: 'SPEC_KEY', value: 'spec-value' });
    expect(out).toEqual({ ...written, refreshed: false });
    expect(api.$put).toHaveBeenCalledTimes(1);
    expect(api.$put.mock.calls[0][0]).toBe('/env');
    expect(api.$put.mock.calls[0][1]).toBe(JSON.stringify({ key: 'SPEC_KEY', value: 'spec-value' }));
    expect(api.$get).toHaveBeenCalledTimes(1);
    expect(api.$get.mock.calls[0][0]).toBe('/env');
  });

  it('the follow-up read is fetchItems (lenient), not loadItems (strict)', async () => {
    // A refused follow-up read does not throw under fetchItems, so refreshed stays unset;
    // loadItems would have thrown and produced refreshed: false.
    const written = { success: true };
    const api = {
      $put: vi.fn(async () => written),
      $get: vi.fn(async () => ({ success: false, status: 502 })),
    };
    const store = storeOver(api);
    const out = await store.createItem({ key: 'SPEC_KEY', value: 'spec-value' });
    expect(out).toBe(written);
    expect(out.refreshed).toBeUndefined();
    expect(api.$get).toHaveBeenCalledTimes(1);
  });

  it('createItem returns a failed write unchanged with no follow-up $get', async () => {
    const refused = { success: false, status: 400 };
    const api = { $put: vi.fn(async () => refused), $get: vi.fn() };
    const store = storeOver(api);
    const out = await store.createItem({ key: 'SPEC_KEY', value: 'spec-value' });
    expect(out).toBe(refused);
    expect(api.$get).not.toHaveBeenCalled();
  });

  it('deleteItems sends the names and applies the same refresh rule', async () => {
    const api = {
      $delete: vi.fn(async () => ({ success: true })),
      $get: vi.fn(async () => ({ success: false, networkError: true })),
    };
    const store = storeOver(api);
    const out = await store.deleteItems(['SPEC_KEY']);
    expect(out).toEqual({ success: true, refreshed: false });
    expect(api.$delete.mock.calls[0][0]).toBe('/env');
    expect(api.$delete.mock.calls[0][1]).toBe(JSON.stringify({ names: ['SPEC_KEY'] }));
    expect(api.$get).toHaveBeenCalledTimes(1);
  });

  it('deleteItems returns a failed write unchanged with no follow-up $get', async () => {
    const refused = { success: false };
    const api = { $delete: vi.fn(async () => refused), $get: vi.fn() };
    const store = storeOver(api);
    expect(await store.deleteItems(['SPEC_KEY'])).toBe(refused);
    expect(api.$get).not.toHaveBeenCalled();
  });
});

describe('enviros state shape', () => {
  it('starts empty with the two verbatim headers and no saveItems action', () => {
    const store = storeOver({});
    expect(store.items).toEqual([]);
    expect(store.getHeaders).toEqual([
      { title: 'id', prop: 'id', pos: 0 },
      { title: 'label', prop: 'label', pos: 1 },
    ]);
    expect(store.saveItems).toBeUndefined();
  });

  it('gives each fresh pinia its own state (factory form)', () => {
    const first = storeOver({});
    first.items = structuredClone(SEED);
    const second = storeOver({});
    expect(second.items).toEqual([]);
  });
});
