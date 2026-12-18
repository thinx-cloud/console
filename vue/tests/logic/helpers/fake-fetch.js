// Fetch stand-ins over the contract core/api.js consumes: `await fetch(url, options)` resolving
// an object with `ok`, `status` and `text()`. Install with `vi.stubGlobal('fetch', reply(...))`
// and undo with `vi.unstubAllGlobals()`.
import { vi } from 'vitest';

// A reply that arrived: JSON body, status decides `ok`.
export function reply(status, body) {
  return vi.fn(async () => ({
    ok: status < 400,
    status,
    text: async () => JSON.stringify(body),
  }));
}

// A request that never got a response (offline, aborted): fetch itself rejects.
export function reject(err = new TypeError('Failed to fetch')) {
  return vi.fn(async () => {
    throw err;
  });
}

// Headers arrived but the body stream failed mid-read (connection reset): text() rejects.
// core/api.js treats this the same as a request with no response (48-REVIEW WR-01).
export function replyTextThrows(status) {
  return vi.fn(async () => ({
    ok: status < 400,
    status,
    text: async () => {
      throw new TypeError('terminated');
    },
  }));
}
