// Resolved-config gate for vue/next/vite.config.js (TOOL-02).
//
// Resolves the REAL config the way `vite build` does and asserts the knobs that are
// load-bearing for the dark-delivery build:
//   envPrefix has VUE_APP_ and never '' (an empty prefix inlines every env var, including
//   the Rollbar token), assetsInlineLimit 0 (no data: URIs under the CSP), base '/',
//   the /api and /device dev proxies, no legacy plugin (ESM only), and vite:vue present.
//
// Exit 0 on a full pass, non-zero (thrown assertion) otherwise.

import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveConfig } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

// Same process.env the build would see; vite.config.js derives VUE_APP_* from it itself.
const cfg = await resolveConfig(
  { root, configFile: path.join(root, 'vite.config.js') },
  'build',
  'production',
);

const prefixes = [].concat(cfg.envPrefix);
assert.ok(prefixes.includes('VUE_APP_'), `envPrefix must include VUE_APP_, got ${JSON.stringify(prefixes)}`);
assert.ok(!prefixes.includes(''), "envPrefix must never include '' (inlines every env var)");
assert.strictEqual(cfg.build.assetsInlineLimit, 0, 'assetsInlineLimit must be 0');
assert.strictEqual(cfg.base, '/', "base must be '/'");
assert.ok(cfg.server.proxy && cfg.server.proxy['/api'], 'server.proxy must define /api');
assert.ok(cfg.server.proxy['/device'], 'server.proxy must define /device');
const legacy = cfg.plugins.filter((p) => /legacy/i.test(p.name || '')).map((p) => p.name);
assert.deepStrictEqual(legacy, [], `no legacy plugin allowed, found ${legacy.join(', ')}`);
assert.ok(cfg.plugins.some((p) => p.name === 'vite:vue'), 'vite:vue plugin must be present');

console.log(`vite-config OK: envPrefix=${JSON.stringify(prefixes)} proxy=${Object.keys(cfg.server.proxy).join(',')}`);
