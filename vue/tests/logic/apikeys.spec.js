// Logic spec for the apikeys store (STATE-01, STATE-02, TEST-02; 04-RESEARCH V1, V3, V5, V9).
// The real core/api.js runs over a stubbed global fetch, so the networkError envelope the store
// branches on comes from the same code the browser runs. Fixtures are synthetic: no real
// fingerprints, keys or owner ids, and nothing here logs a request body.
import { afterEach, describe, expect, it, vi } from 'vitest';
import Api from '../../src/core/api.js';
import { useApikeysStore } from '../../src/stores/apikeys.js';
import { freshPinia } from './helpers/pinia.js';
import { reply, reject, replyTextThrows } from './helpers/fake-fetch.js';

const HOST = 'http://localhost';
const SEED = [{ id: '0', display: 'seed-alias', alias: 'seed-alias', name: 'seed-alias', hash: 'h0' }];

function storeOver(api) {
  freshPinia(api);
  return useApikeysStore();
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('apikeys.fetchItems', () => {
  // V1: ONLY a request that never got a response throws, and the list is not blanked.
  it('throws "Could not reach the server." when fetch rejects, leaving the list intact', async () => {
    vi.stubGlobal('fetch', reject());
    const store = storeOver(new Api(HOST));
    store.items = structuredClone(SEED);
    await expect(store.fetchItems()).rejects.toThrow('Could not reach the server.');
    expect(store.items).toEqual(SEED);
  });

  it('throws the same error when the body stream fails after the headers arrived', async () => {
    vi.stubGlobal('fetch', replyTextThrows(200));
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

  it('keeps the list on a refused reply whose body has no success flag', async () => {
    vi.stubGlobal('fetch', reply(502, { error: 'bad gateway' }));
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

  // V9: the masked key display and the {id, display, ...item} key order.
  it('masks a name longer than 10 chars to an ellipsis plus its last 10', async () => {
    const name = 'masked-fingerprint-0123456789';
    vi.stubGlobal('fetch', reply(200, { success: true, response: [{ name, alias: 'a1', hash: 'h1' }] }));
    const store = storeOver(new Api(HOST));
    const items = await store.fetchItems();
    expect(items).toHaveLength(1);
    expect(items[0].display).toBe('…' + name.slice(-10));
    expect(items[0].display).toBe('…0123456789');
    expect(store.getItems).toBe(store.items);
  });

  it('shows a short name in full', async () => {
    vi.stubGlobal('fetch', reply(200, { success: true, response: [{ name: 'short', alias: 'a2', hash: 'h2' }] }));
    const store = storeOver(new Api(HOST));
    const items = await store.fetchItems();
    expect(items[0].display).toBe('short');
  });

  it('shows a name of exactly 10 chars in full (boundary)', async () => {
    vi.stubGlobal('fetch', reply(200, { success: true, response: [{ name: '0123456789', alias: 'a3', hash: 'h3' }] }));
    const store = storeOver(new Api(HOST));
    const items = await store.fetchItems();
    expect(items[0].display).toBe('0123456789');
  });

  it('lets backend-supplied id and display override the computed ones', async () => {
    vi.stubGlobal('fetch', reply(200, {
      success: true,
      response: [{ id: 'backend-id', display: 'backend-display', name: 'masked-fingerprint-0123456789', alias: 'a4', hash: 'h4' }],
    }));
    const store = storeOver(new Api(HOST));
    const items = await store.fetchItems();
    expect(items[0].id).toBe('backend-id');
    expect(items[0].display).toBe('backend-display');
  });

  it('keys rows by position and keeps id, display first in the row key order', async () => {
    vi.stubGlobal('fetch', reply(200, {
      success: true,
      response: [{ name: 'n-0', alias: 'a5', hash: 'h5' }, { name: 'n-1', alias: 'a6', hash: 'h6' }],
    }));
    const store = storeOver(new Api(HOST));
    const items = await store.fetchItems();
    expect(items.map((row) => row.id)).toEqual(['0', '1']);
    expect(Object.keys(items[0]).slice(0, 2)).toEqual(['id', 'display']);
  });

  it('treats a missing name as an empty display', async () => {
    vi.stubGlobal('fetch', reply(200, { success: true, response: [{ alias: 'a7', hash: 'h7' }] }));
    const store = storeOver(new Api(HOST));
    const items = await store.fetchItems();
    expect(items[0].display).toBe('');
  });
});

describe('apikeys write actions (refresh-after-write)', () => {
  // V5: a stored write stays a success when only the follow-up read fails.
  it('createItem resolves { ...result, refreshed: false } after exactly one follow-up $get', async () => {
    const written = { success: true, response: { alias: 'a8' } };
    const api = {
      $post: vi.fn(async () => written),
      $get: vi.fn(async () => ({ success: false, networkError: true })),
    };
    const store = storeOver(api);
    const out = await store.createItem('a8');
    expect(out).toEqual({ ...written, refreshed: false });
    expect(api.$post).toHaveBeenCalledTimes(1);
    expect(api.$post.mock.calls[0][0]).toBe('/apikey');
    expect(api.$post.mock.calls[0][1]).toBe(JSON.stringify({ alias: 'a8' }));
    expect(api.$get).toHaveBeenCalledTimes(1);
  });

  it('createItem returns the result as is when the follow-up read succeeds', async () => {
    const written = { success: true, response: { alias: 'a9' } };
    const api = {
      $post: vi.fn(async () => written),
      $get: vi.fn(async () => ({ success: true, response: [{ name: 'n', alias: 'a9', hash: 'h9' }] })),
    };
    const store = storeOver(api);
    const out = await store.createItem('a9');
    expect(out).toBe(written);
    expect(out.refreshed).toBeUndefined();
    expect(api.$get).toHaveBeenCalledTimes(1);
    expect(store.items).toHaveLength(1);
  });

  it('createItem returns a failed write unchanged with no follow-up $get', async () => {
    const refused = { success: false, status: 400, response: null };
    const api = { $post: vi.fn(async () => refused), $get: vi.fn() };
    const store = storeOver(api);
    const out = await store.createItem('a10');
    expect(out).toBe(refused);
    expect(api.$get).not.toHaveBeenCalled();
  });

  it('deleteItems sends the fingerprints and applies the same refresh rule', async () => {
    const done = { success: true };
    const api = {
      $delete: vi.fn(async () => done),
      $get: vi.fn(async () => ({ success: false, networkError: true })),
    };
    const store = storeOver(api);
    const out = await store.deleteItems(['fp-1']);
    expect(out).toEqual({ success: true, refreshed: false });
    expect(api.$delete.mock.calls[0][0]).toBe('/apikey');
    expect(api.$delete.mock.calls[0][1]).toBe(JSON.stringify({ fingerprints: ['fp-1'] }));
    expect(api.$get).toHaveBeenCalledTimes(1);
  });

  it('deleteItems returns a failed write unchanged with no follow-up $get', async () => {
    const refused = { success: false };
    const api = { $delete: vi.fn(async () => refused), $get: vi.fn() };
    const store = storeOver(api);
    expect(await store.deleteItems(['fp-2'])).toBe(refused);
    expect(api.$get).not.toHaveBeenCalled();
  });
});

describe('apikeys state shape', () => {
  it('starts empty with the four verbatim headers (hash and name hidden by pos: null)', () => {
    const store = storeOver({});
    expect(store.items).toEqual([]);
    expect(store.getHeaders).toEqual([
      { title: 'Alias', prop: 'alias', pos: 0 },
      { title: 'Key', prop: 'display', pos: 1 },
      { title: 'hash', prop: 'hash', pos: null },
      { title: 'name', prop: 'name', pos: null },
    ]);
  });

  it('gives each fresh pinia its own state (factory form)', () => {
    const first = storeOver({});
    first.items = structuredClone(SEED);
    const second = storeOver({});
    expect(second.items).toEqual([]);
  });
});
