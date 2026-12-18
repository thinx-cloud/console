// Pure filter / snippet / query helpers for the History page (06-02, D-02). Kept out of the SFC so
// the predicates are unit-testable without mounting a component. Every rule is ported unchanged
// from vue/src/pages/History/History.vue (strict parity, D-01): filtering runs over the rows
// already loaded and never asks the server for anything.

export const ALL_FLAGS = ['danger', 'warning', 'info'];
export const LOG_SNIPPET_MAX = 400;

const DAY_END_MS = 86399999;

// A row inside [from, to] (the "to" day runs to the end of that day, a missing bound is open).
// A row whose date is empty or unparsable is never excluded by the range (frozen finite guard).
export function inDateRange(date, from, to) {
  const t = new Date(date).getTime();
  if (!Number.isFinite(t)) return true;
  if (from && t < new Date(from).getTime()) return false;
  if (to && t > new Date(to).getTime() + DAY_END_MS) return false;
  return true;
}

// Audit flag filter: a row with no flags always stays; otherwise one selected flag keeps it.
export function matchesFlags(flags, selected) {
  const own = Array.isArray(flags) ? flags : [];
  if (!own.length) return true;
  const chosen = Array.isArray(selected) ? selected : [];
  return own.some((flag) => chosen.includes(flag));
}

function includesText(value, needle) {
  return (typeof value === 'string' ? value : '').toLowerCase().includes(needle);
}

export function filterAudit(items, { from, to, flags, search } = {}) {
  const q = search ? String(search).toLowerCase() : '';
  return (Array.isArray(items) ? items : []).filter((item) => {
    if (!inDateRange(item.date, from, to)) return false;
    if (!matchesFlags(item.flags, flags)) return false;
    if (q && !includesText(item.message, q)) return false;
    return true;
  });
}

export function filterBuilds(items, { from, to, search } = {}) {
  const q = search ? String(search).toLowerCase() : '';
  return (Array.isArray(items) ? items : []).filter((item) => {
    if (!inDateRange(item.date, from, to)) return false;
    if (q && !includesText(item.name, q)) return false;
    return true;
  });
}

// The full log text of a build row: an array log joins on newlines, a string passes through, and
// anything else (absent, 0, false, an object) is '' so the page never prints "0" or "undefined".
export function logFullText(log) {
  if (Array.isArray(log)) return log.join('\n');
  return typeof log === 'string' ? log : '';
}

// The collapsed view: the first 400 characters plus an ellipsis when the log is longer.
export function logSnippet(log) {
  const text = logFullText(log);
  return text.length > LOG_SNIPPET_MAX ? text.slice(0, LOG_SNIPPET_MAX) + '…' : text;
}

// $route.query { from, to, flags } -> filter state. Only strings count (vue-router 4 may hand back
// an array for a repeated key); flags split on a comma with empty segments dropped. An absent
// query keeps the defaults: an open range and all three flags selected.
export function hydrateFilters(query) {
  const q = query && typeof query === 'object' ? query : {};
  return {
    dateFrom: typeof q.from === 'string' ? q.from : '',
    dateTo: typeof q.to === 'string' ? q.to : '',
    auditFlagFilter: typeof q.flags === 'string' ? q.flags.split(',').filter(Boolean) : ALL_FLAGS.slice(),
  };
}

// Filter state -> the next $route.query. Unset bounds and the all-three flag set become undefined
// so they leave the URL; keys other than from/to/flags are carried over untouched.
export function buildFiltersQuery(current, { dateFrom, dateTo, auditFlagFilter }) {
  const flags = Array.isArray(auditFlagFilter) ? auditFlagFilter : [];
  return Object.assign({}, current, {
    from: dateFrom || undefined,
    to: dateTo || undefined,
    flags: flags.length === ALL_FLAGS.length ? undefined : flags.join(','),
  });
}
