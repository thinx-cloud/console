// Node-only unit test for src/hostnames.js (pure; no env import, no browser).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { computeHostnames, fixUrlProtocol, installHostnames } from '../../src/hostnames.js';

const ORIGIN = 'https://origin.example';

// API is never protocol-fixed, gets the /api/v2 suffix and loses a trailing slash.
let h = computeHostnames({ api: 'https://x/', console: 'https://c', landing: 'https://l' }, ORIGIN);
assert.equal(h.API, 'https://x/api/v2');
assert.equal(h.CONSOLE, 'https://c');
assert.equal(h.LANDING, 'https://l');

// A bare API host is NOT protocol-fixed (Vue 2 production behaviour).
h = computeHostnames({ api: 'api.example', console: 'c.example', landing: 'l.example' }, ORIGIN);
assert.equal(h.API, 'api.example/api/v2');
// CONSOLE / LANDING are protocol-fixed.
assert.equal(h.CONSOLE, 'https://c.example');
assert.equal(h.LANDING, 'https://l.example');

// Missing values fall back to the origin (empty string is falsy, like Vue 2).
h = computeHostnames({ api: '', console: '', landing: '' }, ORIGIN);
assert.equal(h.API, ORIGIN + '/api/v2');
assert.equal(h.CONSOLE, ORIGIN);
assert.equal(h.LANDING, ORIGIN);
h = computeHostnames({}, ORIGIN);
assert.equal(h.API, ORIGIN + '/api/v2');

// Only one trailing slash is trimmed, exactly like /\/$/.
assert.equal(computeHostnames({ api: 'https://x//' }, ORIGIN).API, 'https://x//api/v2');

// fixUrlProtocol: scheme, root-relative path and bare host.
assert.equal(fixUrlProtocol('http://a'), 'http://a');
assert.equal(fixUrlProtocol('/rel'), '/rel');
assert.equal(fixUrlProtocol('a.b'), 'https://a.b');

// The result is frozen and installable as a global property.
assert.ok(Object.isFrozen(h));
const app = { config: { globalProperties: {} } };
assert.equal(installHostnames(app, h), h);
assert.equal(app.config.globalProperties.$hostnames, h);

// hostnames.js is pure: it imports nothing and never reads the env object.
const src = readFileSync(fileURLToPath(new URL('../../src/hostnames.js', import.meta.url)), 'utf8');
assert.ok(!/^\s*import\s/m.test(src), 'hostnames.js must have no import statements');
assert.ok(!src.includes('import.meta.env'), 'hostnames.js must not read the env object');

console.log('hostnames.mjs: ok');
