// Logic spec for the History filter helpers (06-02, D-02): the date-range + flag predicates, the
// 400-char log snippet (dash-safe, never a literal 0 / "undefined"), and the $route.query
// hydration / write-back mapping. Pure functions only: no network, no component mount.
import { describe, expect, it } from 'vitest';
import {
  ALL_FLAGS,
  LOG_SNIPPET_MAX,
  buildFiltersQuery,
  filterAudit,
  filterBuilds,
  hydrateFilters,
  inDateRange,
  logFullText,
  logSnippet,
  matchesFlags,
} from '../../src/pages/History/historyFilters.js';

describe('inDateRange', () => {
  it('accepts a date inside the range and treats both bounds as inclusive', () => {
    expect(inDateRange('2026-09-16T12:00:00Z', '2026-09-15', '2026-09-18')).toBe(true);
    // The "to" day runs to the end of that day (+86399999 ms), as in the frozen page.
    const from = new Date('2026-09-15').getTime();
    expect(inDateRange(new Date(from).toISOString(), '2026-09-15', '')).toBe(true);
    const lastMs = new Date('2026-09-18').getTime() + 86399999;
    expect(inDateRange(new Date(lastMs).toISOString(), '', '2026-09-18')).toBe(true);
    expect(inDateRange(new Date(lastMs + 1).toISOString(), '', '2026-09-18')).toBe(false);
  });

  it('rejects a date before from or after to', () => {
    expect(inDateRange('2026-09-10T00:00:00Z', '2026-09-15', '2026-09-18')).toBe(false);
    expect(inDateRange('2026-09-20T00:00:00Z', '2026-09-15', '2026-09-18')).toBe(false);
  });

  it('treats a missing bound as open', () => {
    expect(inDateRange('2020-01-01T00:00:00Z', '', '2026-09-18')).toBe(true);
    expect(inDateRange('2030-01-01T00:00:00Z', '2026-09-15', '')).toBe(true);
    expect(inDateRange('2030-01-01T00:00:00Z', '', '')).toBe(true);
  });

  it('lets a row with an empty or invalid date through (frozen guard)', () => {
    expect(inDateRange('', '2026-09-15', '2026-09-18')).toBe(true);
    expect(inDateRange(undefined, '2026-09-15', '2026-09-18')).toBe(true);
    expect(inDateRange('not-a-date', '2026-09-15', '2026-09-18')).toBe(true);
  });
});

describe('matchesFlags', () => {
  it('accepts a row when one of its flags is selected', () => {
    expect(matchesFlags(['danger'], ['danger', 'info'])).toBe(true);
    expect(matchesFlags(['warning', 'info'], ['info'])).toBe(true);
  });

  it('rejects a row whose flags are all unselected', () => {
    expect(matchesFlags(['danger'], ['warning', 'info'])).toBe(false);
    expect(matchesFlags(['danger'], [])).toBe(false);
  });

  it('keeps a row without flags regardless of the selection', () => {
    expect(matchesFlags([], [])).toBe(true);
    expect(matchesFlags(undefined, ['info'])).toBe(true);
  });
});

describe('filterAudit / filterBuilds', () => {
  const audit = [
    { date: '2026-09-10T10:00:00Z', message: 'API key created', flags: ['info'] },
    { date: '2026-09-16T10:00:00Z', message: 'Device revoked by owner', flags: ['danger'] },
    { date: '2026-09-17T10:00:00Z', message: 'Login from new IP', flags: ['warning'] },
    { date: '2026-09-18T10:00:00Z', message: 'Plain entry' },
  ];

  it('keeps every row for the default filters', () => {
    expect(filterAudit(audit, { from: '', to: '', flags: ALL_FLAGS, search: '' })).toHaveLength(4);
  });

  it('applies the date range, flags and search together', () => {
    const rows = filterAudit(audit, { from: '2026-09-15', to: '2026-09-18', flags: ['danger', 'warning', 'info'], search: '' });
    expect(rows.map((r) => r.message)).not.toContain('API key created');
    expect(rows).toHaveLength(3);
    const noDanger = filterAudit(audit, { from: '', to: '', flags: ['warning', 'info'], search: '' });
    expect(noDanger.map((r) => r.message)).not.toContain('Device revoked by owner');
    const searched = filterAudit(audit, { from: '', to: '', flags: ALL_FLAGS, search: 'LOGIN' });
    expect(searched).toHaveLength(1);
  });

  it('never throws on a row without a message', () => {
    expect(filterAudit([{ date: '' }], { from: '', to: '', flags: ALL_FLAGS, search: 'x' })).toEqual([]);
  });

  it('filters builds by date range and name, ignoring flags', () => {
    const builds = [
      { date: '2026-09-17T10:00:00Z', name: 'zephyr-01' },
      { date: '2026-09-18T10:00:00Z', name: 'Mu-03' },
    ];
    expect(filterBuilds(builds, { from: '2026-09-18', to: '', search: '' })).toHaveLength(1);
    expect(filterBuilds(builds, { from: '', to: '', search: 'ZEPH' })).toHaveLength(1);
    expect(filterBuilds(builds, { from: '', to: '', search: '' })).toHaveLength(2);
  });
});

describe('logSnippet / logFullText', () => {
  it('returns short text unchanged', () => {
    expect(logSnippet('hello')).toBe('hello');
  });

  it('caps at 400 characters plus an ellipsis', () => {
    expect(LOG_SNIPPET_MAX).toBe(400);
    const long = 'a'.repeat(450);
    const snippet = logSnippet(long);
    expect(snippet).toBe('a'.repeat(400) + '…');
    expect(logSnippet('b'.repeat(400))).toBe('b'.repeat(400));
  });

  it('joins an array log with newlines before capping', () => {
    expect(logSnippet(['one', 'two'])).toBe('one\ntwo');
    expect(logFullText(['one', 'two'])).toBe('one\ntwo');
  });

  it('yields an empty string, never 0 or "undefined", for an absent log', () => {
    for (const absent of [undefined, null, '', 0, false, [], {}, NaN]) {
      expect(logSnippet(absent)).toBe('');
      expect(logFullText(absent)).toBe('');
    }
  });
});

describe('hydrateFilters / buildFiltersQuery', () => {
  it('hydrates from, to and flags from the query (flags split on a comma)', () => {
    const state = hydrateFilters({ from: '2026-09-15', to: '2026-09-18', flags: 'danger,warning' });
    expect(state).toEqual({ dateFrom: '2026-09-15', dateTo: '2026-09-18', auditFlagFilter: ['danger', 'warning'] });
  });

  it('keeps the defaults (all three flags, open range) for an empty query', () => {
    expect(hydrateFilters({})).toEqual({ dateFrom: '', dateTo: '', auditFlagFilter: ['danger', 'warning', 'info'] });
    expect(hydrateFilters(undefined)).toEqual({ dateFrom: '', dateTo: '', auditFlagFilter: ['danger', 'warning', 'info'] });
  });

  it('drops empty flag segments and ignores non-string values', () => {
    expect(hydrateFilters({ flags: 'danger,,info,' }).auditFlagFilter).toEqual(['danger', 'info']);
    expect(hydrateFilters({ from: ['a', 'b'], to: 5 })).toMatchObject({ dateFrom: '', dateTo: '' });
  });

  it('writes the query back: unset bounds and the all-three flag set are omitted', () => {
    const query = buildFiltersQuery({ x: '1' }, { dateFrom: '', dateTo: '2026-09-18', auditFlagFilter: ['danger', 'warning', 'info'] });
    expect(query).toEqual({ x: '1', from: undefined, to: '2026-09-18', flags: undefined });
    const partial = buildFiltersQuery({}, { dateFrom: '2026-09-15', dateTo: '', auditFlagFilter: ['danger', 'warning'] });
    expect(partial).toEqual({ from: '2026-09-15', to: undefined, flags: 'danger,warning' });
  });
});
