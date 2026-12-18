// Logic spec for the stats store (STATE-01, STATE-02; 04-RESEARCH V3, V9, V10). stats never
// throws, and fetchDashboard is the phase's only cross-store call: it must resolve the auditlog
// and buildlog stores lazily inside the action and stay Promise.allSettled. Fixtures are
// synthetic; nothing here logs a request body.
import { afterEach, describe, expect, it, vi } from 'vitest';
import Api from '../../src/core/api.js';
import { useStatsStore } from '../../src/stores/stats.js';
import { useAuditlogStore } from '../../src/stores/auditlog.js';
import { useBuildlogStore } from '../../src/stores/buildlog.js';
import { freshPinia } from './helpers/pinia.js';
import { reply, reject } from './helpers/fake-fetch.js';

const HOST = 'http://localhost';
const SEED_STATS = { timeline: [{ day: 'mon', count: 1 }], total: 1 };
const SEED_TODAY = { builds: 2 };

function storeOver(api) {
  freshPinia(api);
  return useStatsStore();
}

function seeded(api) {
  const store = storeOver(api);
  store.stats = structuredClone(SEED_STATS);
  store.today = structuredClone(SEED_TODAY);
  return store;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('stats state factory and getters', () => {
  it('starts with null stats and today', () => {
    const store = storeOver(new Api(HOST));
    expect(store.stats).toBeNull();
    expect(store.today).toBeNull();
    expect(store.getStats).toBeNull();
    expect(store.getToday).toBeNull();
  });

  // V9
  it('getTimeline returns stats.timeline when present', () => {
    const store = seeded(new Api(HOST));
    expect(store.getTimeline).toEqual(SEED_STATS.timeline);
  });

  it('getTimeline is null when stats is null or has no timeline', () => {
    const store = storeOver(new Api(HOST));
    expect(store.getTimeline).toBeNull();
    store.stats = { total: 3 };
    expect(store.getTimeline).toBeNull();
    store.stats = { timeline: null };
    expect(store.getTimeline).toBeNull();
  });
});

describe('stats.fetchStats / fetchToday', () => {
  // V3: never throws, state kept on failure.
  it('keep state when fetch rejects (never throw)', async () => {
    vi.stubGlobal('fetch', reject());
    const store = seeded(new Api(HOST));
    await expect(store.fetchStats()).resolves.toEqual(SEED_STATS);
    await expect(store.fetchToday()).resolves.toEqual(SEED_TODAY);
    expect(store.stats).toEqual(SEED_STATS);
    expect(store.today).toEqual(SEED_TODAY);
  });

  it('keep state on a 502 reply', async () => {
    vi.stubGlobal('fetch', reply(502, { success: false }));
    const store = seeded(new Api(HOST));
    await expect(store.fetchStats()).resolves.toEqual(SEED_STATS);
    await expect(store.fetchToday()).resolves.toEqual(SEED_TODAY);
    expect(store.stats).toEqual(SEED_STATS);
    expect(store.today).toEqual(SEED_TODAY);
  });

  it('keep state on a { success:false } envelope', async () => {
    vi.stubGlobal('fetch', reply(200, { success: false }));
    const store = seeded(new Api(HOST));
    await store.fetchStats();
    await store.fetchToday();
    expect(store.stats).toEqual(SEED_STATS);
    expect(store.today).toEqual(SEED_TODAY);
  });

  it('set state from result.response on success, requesting /stats and /stats/today', async () => {
    const stats = { timeline: [{ day: 'tue', count: 4 }], total: 4 };
    const today = { builds: 9 };
    const spy = vi.fn(async (url) => ({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ success: true, response: url.endsWith('/stats/today') ? today : stats }),
    }));
    vi.stubGlobal('fetch', spy);
    const store = storeOver(new Api(HOST));
    await expect(store.fetchStats()).resolves.toEqual(stats);
    await expect(store.fetchToday()).resolves.toEqual(today);
    expect(store.stats).toEqual(stats);
    expect(store.today).toEqual(today);
    expect(spy.mock.calls.map((c) => c[0])).toEqual([`${HOST}/api/v2/stats`, `${HOST}/api/v2/stats/today`]);
  });
});

describe('stats.fetchDashboard (the only cross-store call)', () => {
  // A stub $api keyed by path prefix: each value is a function returning the $get result (or throwing).
  function routedApi(routes) {
    const calls = [];
    const api = {
      $get: vi.fn(async (path) => {
        calls.push(path);
        const key = Object.keys(routes).find((prefix) => path.startsWith(prefix));
        if (!key) throw new Error('unrouted path in spec: ' + path);
        return routes[key]();
      }),
    };
    return { api, calls };
  }

  const ok = (response) => async () => ({ success: true, response });

  // V10
  it('resolves undefined and requests /stats, /logs/audit and /logs/build once each', async () => {
    const { api, calls } = routedApi({
      '/stats': ok({ timeline: [], total: 0 }),
      '/logs/audit': ok([{ date: 'd', message: 'm', flags: [] }]),
      '/logs/build': ok([]),
    });
    const store = storeOver(api);
    await expect(store.fetchDashboard()).resolves.toBeUndefined();
    expect(calls.filter((p) => p === '/stats')).toHaveLength(1);
    expect(calls.filter((p) => p.startsWith('/logs/audit'))).toHaveLength(1);
    expect(calls.filter((p) => p.startsWith('/logs/build'))).toHaveLength(1);
    expect(calls).toHaveLength(3);
    // the cross-store results landed in their own stores
    expect(store.stats).toEqual({ timeline: [], total: 0 });
    expect(useAuditlogStore().items).toEqual([{ date: 'd', message: 'm', flags: [] }]);
  });

  it('still resolves when /logs/audit REJECTS (Promise.allSettled), other widgets keep their data', async () => {
    const { api, calls } = routedApi({
      '/stats': ok({ timeline: [], total: 7 }),
      '/logs/audit': async () => { throw new Error('audit down'); },
      '/logs/build': ok([]),
    });
    const store = storeOver(api);
    await expect(store.fetchDashboard()).resolves.toBeUndefined();
    expect(store.stats).toEqual({ timeline: [], total: 7 });
    expect(calls.filter((p) => p.startsWith('/logs/audit'))).toHaveLength(1);
    expect(calls.filter((p) => p.startsWith('/logs/build'))).toHaveLength(1);
    expect(useAuditlogStore().items).toEqual([]);
  });

  it('still resolves when /stats and /logs/build reject too', async () => {
    const { api } = routedApi({
      '/stats': async () => { throw new Error('stats down'); },
      '/logs/audit': async () => ({ success: false }),
      '/logs/build': async () => { throw new Error('build down'); },
    });
    const store = storeOver(api);
    await expect(store.fetchDashboard()).resolves.toBeUndefined();
    expect(store.stats).toBeNull();
  });

  it('resolves through the real Api when every endpoint answers 502', async () => {
    const spy = reply(502, { success: false });
    vi.stubGlobal('fetch', spy);
    const store = storeOver(new Api(HOST));
    await expect(store.fetchDashboard()).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalledTimes(3);
    expect(useBuildlogStore().items).toEqual([]);
  });

  // V10 lazy: importing stats.js (done at the top of this file) ran no store call; the
  // cross-store stores are only created by fetchDashboard, against the active pinia.
  it('resolves the cross-store stores lazily, only when fetchDashboard runs', async () => {
    const pinia = freshPinia({ $get: vi.fn(async () => ({ success: true, response: [] })) });
    expect(Object.keys(pinia.state.value)).toEqual([]);
    const store = useStatsStore();
    expect(Object.keys(pinia.state.value)).toEqual(['stats']);
    await store.fetchDashboard();
    expect(Object.keys(pinia.state.value).sort()).toEqual(['auditlog', 'buildlog', 'stats']);
  });
});
