// Node-only unit test for src/lib/jwt.js. Fixtures are built here; no real token appears.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { decode } from '../../src/lib/jwt.js';

const seg = (x) => Buffer.from(JSON.stringify(x)).toString('base64');

// Valid token: header + payload merged (payload wins on a clash).
const token = [seg({ alg: 'none', typ: 'JWT', x: 1 }), seg({ sub: 'u', exp: 123, x: 2 }), 'sig'].join('.');
assert.deepEqual(decode(token), { alg: 'none', typ: 'JWT', sub: 'u', exp: 123, x: 2 });

// Two segments only is enough (no signature part required).
assert.deepEqual(decode(seg({ a: 1 }) + '.' + seg({ b: 2 })), { a: 1, b: 2 });

// Non-string and one-segment input return null without throwing.
for (const bad of [undefined, null, 42, {}, [], true]) assert.equal(decode(bad), null);
assert.equal(decode(''), null);
assert.equal(decode('onlyonesegment'), null);

// A bad payload throws from JSON.parse (callers try/catch, as Vue 2 does).
assert.throws(() => decode(seg({ a: 1 }) + '.' + Buffer.from('not json').toString('base64')), SyntaxError);

// btoa-forged token (what cypress/support/session.js builds) decodes: plain atob, not base64url.
const forged = btoa(JSON.stringify({ alg: 'HS256' })) + '.' + btoa(JSON.stringify({ exp: 9999999999 })) + '.s';
assert.equal(decode(forged).exp, 9999999999);

// The helper never logs (the token is a credential).
const src = readFileSync(fileURLToPath(new URL('../../src/lib/jwt.js', import.meta.url)), 'utf8');
assert.ok(!/console\./i.test(src), 'jwt.js must not log');

console.log('jwt.mjs: ok');
