// Source-scan gate for the observable boot contract (AUTH-02, D3-05). Plain Node, no imports of
// app code: it reads the sources as text, so it needs no browser and no build.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const SRC = fileURLToPath(new URL('../../src', import.meta.url));
const read = (rel) => readFileSync(join(SRC, rel), 'utf8');

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(js|mjs|vue)$/.test(name)) out.push(full);
  }
  return out;
}

// Comments are not code: strip them before matching so prose about the contract cannot trip it.
const stripComments = (text) =>
  text.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');

const files = walk(SRC);

// 1. Exactly one PUBLIC_PATHS definition under src/, and it is the router's export.
const definitions = files.filter((f) => /\bPUBLIC_PATHS\s*=/.test(stripComments(readFileSync(f, 'utf8'))));
assert.equal(definitions.length, 1, 'exactly one PUBLIC_PATHS definition under src/, found ' + definitions.length);
assert.ok(definitions[0].endsWith('router.js'), 'PUBLIC_PATHS must be defined in router.js');
const router = stripComments(read('router.js'));
assert.match(router, /export\s+const\s+PUBLIC_PATHS\s*=/, 'router.js must export PUBLIC_PATHS');
assert.match(
  router,
  /PUBLIC_PATHS\s*=\s*\[\s*'\/login'\s*,\s*'\/password-reset'\s*,\s*'\/error'\s*,\s*'\/oauth-return'\s*\]/,
  'PUBLIC_PATHS must be the verbatim four paths',
);

// 2. App.vue imports it (single source) and awaits router.isReady() in created().
const app = stripComments(read('App.vue'));
assert.match(app, /import\s*\{\s*PUBLIC_PATHS\s*\}\s*from\s*'\.\/router\.js'/, 'App.vue imports PUBLIC_PATHS from router.js');
assert.match(app, /await\s+this\.\$router\.isReady\(\)/, 'App.created awaits router.isReady()');
assert.match(app, /created\s*\(\s*\)/, 'App.vue has a created() hook');

// 3. Hash history, the catch-all, and the guard shape.
assert.equal((router.match(/createWebHashHistory\s*\(/g) || []).length, 1, 'createWebHashHistory() used exactly once');
assert.ok(router.includes("'/:pathMatch(.*)*'"), 'the /:pathMatch(.*)* catch-all is present');
assert.match(router, /router\.beforeEach\(/, 'the global beforeEach guard is present');
assert.match(router, /ADMIN_PATHS\s*=\s*\['\/app\/admin'\]/, 'ADMIN_PATHS is the verbatim /app/admin');

// 4. Stores are only ever called inside functions, never at module top level, in the router.
for (const line of router.split('\n')) {
  if (/\buse(Auth|Profile|Layout)Store\s*\(/.test(line) && !/^\s+\S/.test(line)) {
    assert.fail('a store is called at module top level in router.js: ' + line.trim());
  }
  if (/\buse(Auth|Profile|Layout)Store\s*\(/.test(line)) {
    assert.match(line, /useAuthStore\(pinia\)|useProfileStore\(pinia\)/, 'router.js passes the pinia instance: ' + line.trim());
  }
}

// 5. main.js: mount first. No isReady() gate on the mount, router installed last, mount after it.
const main = stripComments(read('main.js'));
assert.ok(!/isReady\s*\(\s*\)\s*\.\s*then/.test(main), 'main.js must not gate the mount on isReady().then');
assert.ok(!/isReady/.test(main), 'main.js must not reference isReady at all (App.created owns it)');
const uses = [...main.matchAll(/app\.use\(([^)]*)\)/g)].map((m) => m[1]);
assert.ok(uses.length >= 3, 'main.js installs pinia, bootstrap and the router');
assert.equal(uses[uses.length - 1], 'router', 'app.use(router) is the LAST app.use');
assert.ok(uses.indexOf('pinia') !== -1 && uses.indexOf('pinia') < uses.indexOf('router'), 'pinia is installed before the router');
assert.ok(main.indexOf("app.mount('#app')") > main.lastIndexOf('app.use(router)'), 'mount comes after app.use(router)');
assert.ok(main.indexOf('pinia.use(') !== -1 && main.indexOf('pinia.use(') < main.indexOf('app.use(pinia)'), 'the $api plugin is added before app.use(pinia)');
assert.match(main, /new Api\(apiHostname\)/, 'the frozen Api gets the RAW apiHostname (it appends /api/v2 itself)');

// 6. No token ever reaches web storage from the source.
const authSrc = stripComments(read('stores/auth.js'));
assert.ok(!/(localStorage|sessionStorage)\s*\.\s*setItem/.test(authSrc), 'auth store never writes a token to web storage');
assert.match(authSrc, /useProfileStore\(\)\.saveProfile\(\{\}\)/, 'logout resets the profile to {}');
const clearSession = authSrc.slice(authSrc.indexOf('clearSession() {'), authSrc.indexOf('async logout()'));
assert.ok(clearSession.length > 0 && !/saveProfile/.test(clearSession), 'clearSession must NOT reset the profile (logout does)');

console.log('OK: boot contract (1 PUBLIC_PATHS, hash history, catch-all, mount-first, router last)');
