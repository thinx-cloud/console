// Logic spec for the rsakeys store (STATE-01, STATE-02; 04-RESEARCH V2, V7, V9).
// The real core/api.js runs over a stubbed global fetch for the failure envelopes. Fixtures are
// synthetic key names and filenames (no key material) and nothing here logs a request body.
import { afterEach, describe, expect, it, vi } from 'vitest';
import Api from '../../src/core/api.js';
import { useRsakeysStore } from '../../src/stores/rsakeys.js';
import { freshPinia } from './helpers/pinia.js';
import { reply, reject } from './helpers/fake-fetch.js';

const HOST = 'http://localhost';
const SEED = [{ id: 'seed-file', filename: 'seed-file', name: 'seed', date: '2020-01-01T00:00:00Z' }];

function storeOver(api) {
  freshPinia(api);
  return useRsakeysStore();
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('rsakeys.fetchItems (throws on any failure)', () => {
  // V2: one message for every failure, including a request that never got a response.
  it('throws "Could not load deploy keys." when fetch rejects, leaving the list intact', async () => {
    vi.stubGlobal('fetch', reject());
    const store = storeOver(new Api(HOST));
    store.items = structuredClone(SEED);
    await expect(store.fetchItems()).rejects.toThrow('Could not load deploy keys.');
    expect(store.items).toEqual(SEED);
  });

  it('throws the same message on a 502 JSON reply', async () => {
    vi.stubGlobal('fetch', reply(502, { success: false }));
    const store = storeOver(new Api(HOST));
    store.items = structuredClone(SEED);
    await expect(store.fetchItems()).rejects.toThrow('Could not load deploy keys.');
    expect(store.items).toEqual(SEED);
  });

  it('throws the same message on { success: false }', async () => {
    vi.stubGlobal('fetch', reply(200, { success: false }));
    const store = storeOver(new Api(HOST));
    await expect(store.fetchItems()).rejects.toThrow('Could not load deploy keys.');
  });

  it('never uses the "Could not reach the server." message', async () => {
    vi.stubGlobal('fetch', reject());
    const store = storeOver(new Api(HOST));
    const err = await store.fetchItems().catch((e) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err.message).not.toBe('Could not reach the server.');
    expect(err.message).toBe('Could not load deploy keys.');
  });

  it('sets an empty list on a { success: true } envelope with no response', async () => {
    vi.stubGlobal('fetch', reply(200, { success: true }));
    const store = storeOver(new Api(HOST));
    store.items = structuredClone(SEED);
    await expect(store.fetchItems()).resolves.toEqual([]);
    expect(store.items).toEqual([]);
  });

  // V9: id is filename || key, forced after the spread; newest first by date.
  it('shapes rows as {...item, id: filename} sorted newest-first by date', async () => {
    vi.stubGlobal('fetch', reply(200, {
      success: true,
      response: [
        { name: 'old', filename: 'f-old', date: '2020-01-01T00:00:00Z' },
        { name: 'new', filename: 'f-new', date: '2024-06-01T00:00:00Z', id: 'backend-id' },
        { name: 'mid', filename: 'f-mid', date: '2022-03-01T00:00:00Z' },
      ],
    }));
    const store = storeOver(new Api(HOST));
    const items = await store.fetchItems();
    expect(items.map((i) => i.id)).toEqual(['f-new', 'f-mid', 'f-old']);
    expect(items[0]).toEqual({ name: 'new', filename: 'f-new', date: '2024-06-01T00:00:00Z', id: 'f-new' });
    expect(store.getItems).toBe(store.items);
  });

  it('falls back to the object key as id when an item has no filename', async () => {
    vi.stubGlobal('fetch', reply(200, {
      success: true,
      response: { k1: { name: 'one', date: '2021-01-01T00:00:00Z' } },
    }));
    const store = storeOver(new Api(HOST));
    const items = await store.fetchItems();
    expect(items).toEqual([{ name: 'one', date: '2021-01-01T00:00:00Z', id: 'k1' }]);
  });
});

describe('rsakeys write actions (one request, no follow-up read)', () => {
  // V7: the page reloads the list itself, so a write must never read.
  function stubApi(extra) {
    return {
      $get: vi.fn(() => {
        throw new Error('rsakeys writes must not read');
      }),
      ...extra,
    };
  }

  it('createItem sends exactly one $put and returns its result unchanged', async () => {
    const result = { success: true };
    const api = stubApi({ $put: vi.fn(async () => result) });
    const store = storeOver(api);
    expect(await store.createItem('k')).toBe(result);
    expect(api.$put).toHaveBeenCalledTimes(1);
    expect(api.$put.mock.calls[0]).toEqual(['/rsakey', '{"name":"k"}']);
    expect(api.$get).not.toHaveBeenCalled();
  });

  it('renameItem sends exactly one $patch and returns its result unchanged', async () => {
    const result = { success: false, reason: 'invalid_key_name' };
    const api = stubApi({ $patch: vi.fn(async () => result) });
    const store = storeOver(api);
    expect(await store.renameItem({ filename: 'f', name: 'n' })).toBe(result);
    expect(api.$patch).toHaveBeenCalledTimes(1);
    expect(api.$patch.mock.calls[0]).toEqual(['/rsakey', '{"filename":"f","name":"n"}']);
    expect(api.$get).not.toHaveBeenCalled();
  });

  it('deleteItems sends exactly one $delete and returns its result unchanged', async () => {
    const result = { success: true };
    const api = stubApi({ $delete: vi.fn(async () => result) });
    const store = storeOver(api);
    expect(await store.deleteItems(['f'])).toBe(result);
    expect(api.$delete).toHaveBeenCalledTimes(1);
    expect(api.$delete.mock.calls[0]).toEqual(['/rsakey', '{"filenames":["f"]}']);
    expect(api.$get).not.toHaveBeenCalled();
  });
});

describe('rsakeys state shape', () => {
  it('starts empty with the two verbatim headers', () => {
    const store = storeOver({});
    expect(store.items).toEqual([]);
    expect(store.getHeaders).toEqual([
      { title: 'name', prop: 'name', pos: 0 },
      { title: 'date', prop: 'date', pos: 1 },
    ]);
  });

  it('gives each fresh pinia its own state (factory form)', () => {
    const first = storeOver({});
    first.items = structuredClone(SEED);
    const second = storeOver({});
    expect(second.items).toEqual([]);
  });
});
