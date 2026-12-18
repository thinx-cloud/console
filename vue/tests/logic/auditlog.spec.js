// Logic spec for the auditlog store (STATE-01, STATE-02; 04-RESEARCH V4). The real core/api.js
// runs over a stubbed global fetch. auditlog never throws: failures keep state or return
// { ok: false }. Fixtures are synthetic; nothing here logs a request body.
import { afterEach, describe, expect, it, vi } from 'vitest';
import Api from '../../src/core/api.js';
import { useAuditlogStore } from '../../src/stores/auditlog.js';
import { normPaging, PAGE_SIZE } from '../../src/stores/logPaging.js';
import { freshPinia } from './helpers/pinia.js';
import { reply, reject, replyTextThrows } from './helpers/fake-fetch.js';

const HOST = 'http://localhost';
const SEED_ITEMS = [{ date: '2022-04-12T01:42:31.087Z', message: 'seed entry', flags: ['info'] }];
const SEED_PAGING = { limit: 50, has_more: true, next_cursor: 'seed-cursor' };

function storeOver(api) {
  freshPinia(api);
  return useAuditlogStore();
}

function seeded(api) {
  const store = storeOver(api);
  store.items = structuredClone(SEED_ITEMS);
  store.paging = structuredClone(SEED_PAGING);
  return store;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('auditlog state factory', () => {
  it('starts empty with the default paging and the two headers', () => {
    const store = storeOver(new Api(HOST));
    expect(store.items).toEqual([]);
    expect(store.paging).toEqual({ limit: PAGE_SIZE, has_more: false, next_cursor: null });
    expect(store.getHeaders.map((h) => h.prop)).toEqual(['date', 'message']);
    expect(store.getItems).toBe(store.items);
    expect(store.getPaging).toBe(store.paging);
  });
});

describe('auditlog.fetchAuditlog', () => {
  // V4: never throws, state kept.
  it('resolves and keeps state when fetch rejects', async () => {
    vi.stubGlobal('fetch', reject());
    const store = seeded(new Api(HOST));
    await expect(store.fetchAuditlog()).resolves.toEqual(SEED_ITEMS);
    expect(store.items).toEqual(SEED_ITEMS);
    expect(store.paging).toEqual(SEED_PAGING);
  });

  it('resolves and keeps state when the body stream fails', async () => {
    vi.stubGlobal('fetch', replyTextThrows(200));
    const store = seeded(new Api(HOST));
    await expect(store.fetchAuditlog()).resolves.toEqual(SEED_ITEMS);
    expect(store.items).toEqual(SEED_ITEMS);
    expect(store.paging).toEqual(SEED_PAGING);
  });

  it('resolves and keeps state on a 502 JSON reply', async () => {
    vi.stubGlobal('fetch', reply(502, { success: false }));
    const store = seeded(new Api(HOST));
    await expect(store.fetchAuditlog()).resolves.toEqual(SEED_ITEMS);
    expect(store.items).toEqual(SEED_ITEMS);
    expect(store.paging).toEqual(SEED_PAGING);
  });

  it('sets items verbatim (no id flattening) and normalised paging on success', async () => {
    const response = [
      { date: '2022-04-12T01:42:31.087Z', message: 'one', flags: ['info'] },
      { date: '2022-04-12T01:43:00.000Z', message: 'two', flags: [] },
    ];
    const paging = { limit: 100, has_more: true, next_cursor: 'abc' };
    vi.stubGlobal('fetch', reply(200, { success: true, response, paging }));
    const store = storeOver(new Api(HOST));
    await expect(store.fetchAuditlog()).resolves.toEqual(response);
    expect(store.items).toEqual(response);
    expect(store.items.every((row) => !('id' in row))).toBe(true);
    expect(store.paging).toEqual(normPaging(paging));
    expect(store.paging).toEqual({ limit: 100, has_more: true, next_cursor: 'abc' });
  });

  it('normalises a missing or malformed paging block to the defaults', async () => {
    vi.stubGlobal('fetch', reply(200, { success: true, response: SEED_ITEMS, paging: { has_more: true } }));
    const store = storeOver(new Api(HOST));
    await store.fetchAuditlog();
    // has_more without a cursor collapses to false (normPaging contract)
    expect(store.paging).toEqual({ limit: PAGE_SIZE, has_more: false, next_cursor: null });
  });

  it('requests the first page of /logs/audit with the page-size limit and no cursor', async () => {
    const spy = reply(200, { success: true, response: [] });
    vi.stubGlobal('fetch', spy);
    const store = storeOver(new Api(HOST));
    await store.fetchAuditlog();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0]).toBe(`${HOST}/api/v2/logs/audit?limit=${PAGE_SIZE}`);
  });

  // Vuex called normPaging twice (action then mutation); one call must give the same result.
  it('normPaging is idempotent, so the single-call port matches the Vuex double-call', () => {
    const raw = { limit: 25, has_more: true, next_cursor: 'c1' };
    const once = normPaging(raw);
    expect(normPaging(once)).toEqual(once);
    expect(normPaging(undefined)).toEqual(normPaging(normPaging(undefined)));
  });
});

describe('auditlog.fetchAuditPage', () => {
  // V4: { ok:false } on every failure, state untouched.
  it('returns { ok:false } and leaves state untouched when fetch rejects', async () => {
    vi.stubGlobal('fetch', reject());
    const store = seeded(new Api(HOST));
    await expect(store.fetchAuditPage({ cursor: 'c' })).resolves.toEqual({ ok: false });
    expect(store.items).toEqual(SEED_ITEMS);
    expect(store.paging).toEqual(SEED_PAGING);
  });

  it('returns { ok:false } on a 502 reply', async () => {
    vi.stubGlobal('fetch', reply(502, { success: false }));
    const store = seeded(new Api(HOST));
    await expect(store.fetchAuditPage({ cursor: 'c' })).resolves.toEqual({ ok: false });
    expect(store.items).toEqual(SEED_ITEMS);
    expect(store.paging).toEqual(SEED_PAGING);
  });

  it('returns { ok:false } on a { success:false } envelope', async () => {
    vi.stubGlobal('fetch', reply(200, { success: false }));
    const store = seeded(new Api(HOST));
    await expect(store.fetchAuditPage()).resolves.toEqual({ ok: false });
    expect(store.items).toEqual(SEED_ITEMS);
    expect(store.paging).toEqual(SEED_PAGING);
  });

  it('returns { ok:false } when $api itself throws or resolves nothing', async () => {
    const throwing = seeded({ $get: vi.fn(async () => { throw new Error('boom'); }) });
    await expect(throwing.fetchAuditPage({ cursor: 'c' })).resolves.toEqual({ ok: false });
    const empty = seeded({ $get: vi.fn(async () => undefined) });
    await expect(empty.fetchAuditPage({ cursor: 'c' })).resolves.toEqual({ ok: false });
    expect(empty.items).toEqual(SEED_ITEMS);
  });

  it('returns { ok:true, items, paging } with normalised paging and does not write state', async () => {
    const response = [{ date: '2022-04-12T01:50:00.000Z', message: 'older', flags: [] }];
    const spy = reply(200, { success: true, response, paging: { limit: 100, has_more: true, next_cursor: 'next' } });
    vi.stubGlobal('fetch', spy);
    const store = seeded(new Api(HOST));
    const page = await store.fetchAuditPage({ cursor: 'c 1/2' });
    expect(page).toEqual({
      ok: true,
      items: response,
      paging: { limit: 100, has_more: true, next_cursor: 'next' },
    });
    expect(store.items).toEqual(SEED_ITEMS);
    expect(store.paging).toEqual(SEED_PAGING);
    // the opaque cursor is only URL-encoded
    expect(spy.mock.calls[0][0]).toBe(`${HOST}/api/v2/logs/audit?limit=${PAGE_SIZE}&cursor=${encodeURIComponent('c 1/2')}`);
  });

  it('returns an empty items array when the response is not an array', async () => {
    vi.stubGlobal('fetch', reply(200, { success: true, response: { not: 'a list' } }));
    const store = storeOver(new Api(HOST));
    const page = await store.fetchAuditPage({ cursor: 'c' });
    expect(page.ok).toBe(true);
    expect(page.items).toEqual([]);
  });
});
