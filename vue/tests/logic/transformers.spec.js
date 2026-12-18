// Logic spec for the transformers store (STATE-01, STATE-02, TEST-02; 04-RESEARCH V2, V5, V8, V9).
// Transformers live inside the profile document, so most cases drive a stateful fake $profile
// through a stub $api: the POST payload and the post-await re-read can then be asserted.
// Fixtures are synthetic transformer code; nothing here logs a request body (bodies carry user
// code).
import { afterEach, describe, expect, it, vi } from 'vitest';
import Api from '../../src/core/api.js';
import { useTransformersStore } from '../../src/stores/transformers.js';
import { EditorState } from '@codemirror/state';
import { freshPinia } from './helpers/pinia.js';
import { isUserEditTransaction, hasUserEdit } from '../../src/components/CodeEditor/dirty.js';
import { reply, reject } from './helpers/fake-fetch.js';

const HOST = 'http://localhost';
const enc = (body) => btoa(unescape(encodeURIComponent(body)));
const T1 = { utid: 'u1', alias: 'one', body: enc('// one') };
const T2 = { utid: 'u2', alias: 'two', body: enc('// two') };

function storeOver(api) {
  freshPinia(api);
  return useTransformersStore();
}

// A stateful fake of the profile document: GET /profile replies with the current document and
// POST /profile replaces info.transformers, so the written payload and the re-read can be asserted.
function fakeProfile(initial) {
  const profile = { transformers: structuredClone(initial) };
  const api = {
    profile,
    $get: vi.fn(async (path) => {
      expect(path).toBe('/profile');
      return { success: true, response: { info: { transformers: structuredClone(profile.transformers) } } };
    }),
    $post: vi.fn(async (path, body) => {
      expect(path).toBe('/profile');
      profile.transformers = JSON.parse(body).info.transformers;
      return { success: true };
    }),
  };
  return api;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('transformers.fetchItems (throws on any failure)', () => {
  // V2: every failure shape throws the same error; none of them blanks the list silently.
  it('throws "Could not load transformers." on a 502 reply', async () => {
    vi.stubGlobal('fetch', reply(502, { success: false }));
    const store = storeOver(new Api(HOST));
    await expect(store.fetchItems()).rejects.toThrow('Could not load transformers.');
  });

  it('throws on a { success: false } envelope', async () => {
    vi.stubGlobal('fetch', reply(200, { success: false }));
    const store = storeOver(new Api(HOST));
    await expect(store.fetchItems()).rejects.toThrow('Could not load transformers.');
  });

  it('throws when fetch itself rejects', async () => {
    vi.stubGlobal('fetch', reject());
    const store = storeOver(new Api(HOST));
    await expect(store.fetchItems()).rejects.toThrow('Could not load transformers.');
  });

  it('throws on a success whose response.info is missing', async () => {
    vi.stubGlobal('fetch', reply(200, { success: true, response: { name: 'p' } }));
    const store = storeOver(new Api(HOST));
    await expect(store.fetchItems()).rejects.toThrow('Could not load transformers.');
  });

  it('throws on a success with no response at all', async () => {
    vi.stubGlobal('fetch', reply(200, { success: true }));
    const store = storeOver(new Api(HOST));
    await expect(store.fetchItems()).rejects.toThrow('Could not load transformers.');
  });

  // V9: row shape and the non-array fallback.
  it('maps the transformers array to { id: utid || String(index), ...t }', async () => {
    const rows = [T1, { alias: 'no-utid', body: enc('// x') }];
    vi.stubGlobal('fetch', reply(200, { success: true, response: { info: { transformers: rows } } }));
    const store = storeOver(new Api(HOST));
    const items = await store.fetchItems();
    expect(items).toEqual([{ id: 'u1', ...T1 }, { id: '1', alias: 'no-utid', body: enc('// x') }]);
    expect(store.getItems).toBe(store.items);
    expect(Object.keys(items[0])[0]).toBe('id');
  });

  it('yields [] when info.transformers is missing', async () => {
    vi.stubGlobal('fetch', reply(200, { success: true, response: { info: {} } }));
    const store = storeOver(new Api(HOST));
    store.items = [{ id: 'old', utid: 'old' }];
    await expect(store.fetchItems()).resolves.toEqual([]);
    expect(store.items).toEqual([]);
  });

  it('yields [] when info.transformers is not an array', async () => {
    vi.stubGlobal('fetch', reply(200, { success: true, response: { info: { transformers: { utid: 'u1' } } } }));
    const store = storeOver(new Api(HOST));
    await expect(store.fetchItems()).resolves.toEqual([]);
  });

  it('getByUtid returns a lookup function', async () => {
    vi.stubGlobal('fetch', reply(200, { success: true, response: { info: { transformers: [T1, T2] } } }));
    const store = storeOver(new Api(HOST));
    await store.fetchItems();
    expect(typeof store.getByUtid).toBe('function');
    expect(store.getByUtid('u2').alias).toBe('two');
    expect(store.getByUtid('nope')).toBeUndefined();
  });
});

describe('transformers.updateItem (refuse before any write)', () => {
  // V8: the three refusals never reach $post.
  it.each([
    ['empty alias', { utid: 'u1', alias: '', body: 'x' }],
    ['whitespace alias', { utid: 'u1', alias: '   ', body: 'x' }],
    ['non-string alias', { utid: 'u1', alias: undefined, body: 'x' }],
  ])('refuses a %s with "Transformer name is required." and no $post', async (_label, input) => {
    const api = fakeProfile([T1]);
    const store = storeOver(api);
    await expect(store.updateItem(input)).resolves.toEqual({ success: false, message: 'Transformer name is required.' });
    expect(api.$post).not.toHaveBeenCalled();
    expect(api.$get).not.toHaveBeenCalled();
  });

  it('refuses a non-string body with "Transformer body is missing." and no $post', async () => {
    const api = fakeProfile([T1]);
    const store = storeOver(api);
    await expect(store.updateItem({ utid: 'u1', alias: 'one', body: undefined })).resolves.toEqual({
      success: false,
      message: 'Transformer body is missing.',
    });
    await expect(store.updateItem({ utid: 'u1', alias: 'one', body: null })).resolves.toEqual({
      success: false,
      message: 'Transformer body is missing.',
    });
    expect(api.$post).not.toHaveBeenCalled();
    expect(api.profile.transformers).toEqual([T1]);
  });

  it('refuses an unknown utid after the re-read with "Transformer not found." and no write', async () => {
    const api = fakeProfile([T1]);
    const store = storeOver(api);
    await expect(store.updateItem({ utid: 'gone', alias: 'x', body: 'y' })).resolves.toEqual({
      success: false,
      message: 'Transformer not found.',
    });
    expect(api.$get).toHaveBeenCalledTimes(1);
    expect(api.$post).not.toHaveBeenCalled();
    expect(api.profile.transformers).toEqual([T1]);
  });

  it('writes the target with the encoded body and keeps the others as stored', async () => {
    const api = fakeProfile([T1, T2]);
    const store = storeOver(api);
    const body = '// ünïcode ✓';
    const out = await store.updateItem({ utid: 'u2', alias: 'two-b', body });
    expect(out).toEqual({ success: true });
    expect(api.$post).toHaveBeenCalledTimes(1);
    expect(api.profile.transformers).toEqual([T1, { utid: 'u2', alias: 'two-b', body: enc(body) }]);
    // the encoding round-trips through the documented decode
    expect(decodeURIComponent(escape(atob(api.profile.transformers[1].body)))).toBe(body);
  });
});

describe('transformers.createItem (re-read after the await)', () => {
  // V8: the written list is composed from the refreshed store, not a copy taken before the await.
  it('preserves a transformer added elsewhere between the store and the re-read', async () => {
    // The store holds only T1; by the time fetchItems reads, the profile also holds T2.
    const api = fakeProfile([T1, T2]);
    const store = storeOver(api);
    store.items = [{ id: 'u1', ...T1 }];
    const out = await store.createItem({ alias: 'x', body: 'code' });
    expect(api.$post).toHaveBeenCalledTimes(1);
    const written = api.profile.transformers;
    expect(written.map((t) => t.utid).slice(0, 2)).toEqual(['u1', 'u2']);
    expect(written).toHaveLength(3);
    expect(written[2]).toEqual({ utid: out.utid, alias: 'x', body: enc('code') });
    expect(written[2].body).toBe(btoa(unescape(encodeURIComponent('code'))));
    expect(out.success).toBe(true);
    expect(typeof out.utid).toBe('string');
    expect(out.utid.length).toBeGreaterThan(0);
  });

  it('accepts a bare alias string and writes the verbatim default body', async () => {
    const api = fakeProfile([]);
    const store = storeOver(api);
    const out = await store.createItem('just-alias');
    const created = api.profile.transformers.find((t) => t.utid === out.utid);
    expect(created.alias).toBe('just-alias');
    expect(created.body).toBe(btoa('// Minimal no-op Transformer\n\nvar transformer = function(status, device) {\n    return status;\n};'));
  });

  it('returns a failed write with the generated utid and no follow-up read', async () => {
    const api = fakeProfile([T1]);
    api.$post = vi.fn(async () => ({ success: false, status: 400 }));
    const store = storeOver(api);
    const out = await store.createItem({ alias: 'x', body: 'c' });
    expect(out.success).toBe(false);
    expect(typeof out.utid).toBe('string');
    // one read before the write, none after a failed write
    expect(api.$get).toHaveBeenCalledTimes(1);
  });
});

describe('transformers.deleteItems', () => {
  it('re-reads, then writes the kept set in ONE $post', async () => {
    const T3 = { utid: 'u3', alias: 'three', body: enc('// three') };
    // T3 only exists on the server: it must survive the delete of u1.
    const api = fakeProfile([T1, T2, T3]);
    const store = storeOver(api);
    store.items = [{ id: 'u1', ...T1 }, { id: 'u2', ...T2 }];
    const out = await store.deleteItems(['u1']);
    expect(out).toEqual({ success: true });
    expect(api.$post).toHaveBeenCalledTimes(1);
    expect(api.profile.transformers).toEqual([T2, T3]);
  });

  it('removes several utids in a single write', async () => {
    const api = fakeProfile([T1, T2]);
    const store = storeOver(api);
    await store.deleteItems(['u1', 'u2']);
    expect(api.$post).toHaveBeenCalledTimes(1);
    expect(api.profile.transformers).toEqual([]);
  });

  it('returns { success: true } and writes nothing when no utid exists any more', async () => {
    const api = fakeProfile([T1]);
    const store = storeOver(api);
    await expect(store.deleteItems(['missing'])).resolves.toEqual({ success: true });
    expect(api.$post).not.toHaveBeenCalled();
    expect(api.$get).toHaveBeenCalledTimes(1);
  });

  it('treats a non-array argument as no targets', async () => {
    const api = fakeProfile([T1]);
    const store = storeOver(api);
    await expect(store.deleteItems('u1')).resolves.toEqual({ success: true });
    expect(api.$post).not.toHaveBeenCalled();
  });
});

describe('transformers.saveTransformers (refresh-after-write)', () => {
  // V5: a stored write stays a success when only the follow-up read fails.
  it('resolves { ...result, refreshed: false } when the follow-up fetchItems fails', async () => {
    const written = { success: true, response: { ok: 1 } };
    const api = {
      $post: vi.fn(async () => written),
      $get: vi.fn(async () => ({ success: false, networkError: true })),
    };
    const store = storeOver(api);
    const out = await store.saveTransformers([T1]);
    expect(out).toEqual({ ...written, refreshed: false });
    expect(api.$post.mock.calls[0][0]).toBe('/profile');
    expect(api.$post.mock.calls[0][1]).toBe(JSON.stringify({ info: { transformers: [T1] } }));
    expect(api.$get).toHaveBeenCalledTimes(1);
  });

  it('returns the result as is when the follow-up read succeeds', async () => {
    const api = fakeProfile([T1]);
    const store = storeOver(api);
    const out = await store.saveTransformers([T1, T2]);
    expect(out).toEqual({ success: true });
    expect(out.refreshed).toBeUndefined();
    expect(store.items.map((t) => t.utid)).toEqual(['u1', 'u2']);
  });

  it('returns a refused write unchanged with no follow-up read', async () => {
    const refused = { success: false };
    const api = { $post: vi.fn(async () => refused), $get: vi.fn() };
    const store = storeOver(api);
    expect(await store.saveTransformers([T1])).toBe(refused);
    expect(api.$get).not.toHaveBeenCalled();
  });
});

describe('transformers state shape', () => {
  it('starts empty with the verbatim alias header', () => {
    const store = storeOver({});
    expect(store.items).toEqual([]);
    expect(store.getHeaders).toEqual([{ title: 'alias', prop: 'alias', pos: 0 }]);
  });

  it('gives each fresh pinia its own state (factory form)', () => {
    const first = storeOver({});
    first.items = [{ id: 'x' }];
    const second = storeOver({});
    expect(second.items).toEqual([]);
  });
});

// D-05: the CodeEditor dirty gate. EditorState is DOM-less, so real CM6 transactions are built here
// (an EditorView is not, and is covered by cypress/integration/transformer-editor.spec.js).
describe('CodeEditor dirty predicate (D-05)', () => {
  const state = EditorState.create({ doc: 'abc' });
  const change = { from: 0, to: 3, insert: 'xyz' };

  it('is false for a programmatic dispatch with no userEvent (the initial load)', () => {
    const tr = state.update({ changes: change });
    expect(tr.docChanged).toBe(true);
    expect(isUserEditTransaction(tr)).toBe(false);
    expect(hasUserEdit([tr])).toBe(false);
  });

  it.each(['input', 'input.type', 'input.paste', 'delete.backward', 'delete.cut', 'move.drop', 'undo', 'redo'])(
    'is true for the user event %s',
    (userEvent) => {
      const tr = state.update({ changes: change, userEvent });
      expect(isUserEditTransaction(tr)).toBe(true);
      expect(hasUserEdit([tr])).toBe(true);
    },
  );

  it('is false for an unrelated user event (select) and for non-transactions', () => {
    expect(isUserEditTransaction(state.update({ userEvent: 'select.pointer' }))).toBe(false);
    expect(isUserEditTransaction(undefined)).toBe(false);
    expect(isUserEditTransaction({})).toBe(false);
    expect(hasUserEdit(undefined)).toBe(false);
    expect(hasUserEdit([])).toBe(false);
  });

  it('is true when any transaction of an update is a user edit', () => {
    const load = state.update({ changes: change });
    const typed = state.update({ changes: change, userEvent: 'input.type' });
    expect(hasUserEdit([load, typed])).toBe(true);
  });
});

// XFORM-02: the body round-trips base64 UTF-8. The page decodes with decodeURIComponent(escape(atob()))
// and the store encodes with btoa(unescape(encodeURIComponent())); non-ASCII must survive both ways,
// and the stored form must stay plain base64 (what the API and the frozen Vue 2 editor read).
describe('transformer body base64 round-trip (XFORM-02)', () => {
  const decode = (stored) => decodeURIComponent(escape(atob(stored)));
  const BODIES = [
    '',
    'var transformer = function(status, device) {\n  return status;\n};',
    '// ünïcode ✓ — příliš žluťoučký kůň\nvar s = "日本語 🚀";',
    'a\tb\r\nc',
  ];

  it.each(BODIES.map((body) => [JSON.stringify(body).slice(0, 40), body]))('saves then loads %s unchanged', async (_label, body) => {
    const api = fakeProfile([T1]);
    const store = storeOver(api);
    const out = await store.updateItem({ utid: 'u1', alias: 'one', body });
    expect(out.success).toBe(true);
    const stored = api.profile.transformers[0].body;
    expect(stored).toMatch(/^[A-Za-z0-9+/]*={0,2}$/);
    expect(stored).toBe(enc(body));
    expect(decode(stored)).toBe(body);
    // and the store's own re-read hands the same stored text back to the page
    expect(decode(store.getByUtid('u1').body)).toBe(body);
  });
});
