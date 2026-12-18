// Resolved-config gate for vue/next/vite.config.js (TOOL-02).
//
// Resolves the REAL config the way `vite build` does and asserts the knobs that are
// load-bearing for the dark-delivery build:
//   envPrefix has VUE_APP_ and never '' (an empty prefix inlines every env var, including
//   the Rollbar token), assetsInlineLimit 0 (no data: URIs under the CSP), base '/',
//   the /api and /device dev proxies, no legacy plugin (ESM only), and vite:vue present.
//   Phase 3: the unplugin-vue-components plugin is registered with BootstrapVueNextResolver
//   so kebab <b-*> tags resolve, and it writes no components.d.ts and scans no directory.
//
// Exit 0 on a full pass, non-zero (thrown assertion) otherwise.

import assert from 'node:assert/strict';
import fs from 'node:fs';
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

// unplugin-vue-components registers as a plugin named 'unplugin-vue-components'. The resolver
// is closed over, so assert its behaviour: the component resolver (the first entry of the
// [component, directive] pair) must map BButton and BApp to bootstrap-vue-next and must leave
// a local component name alone.
const componentsPlugins = cfg.plugins.filter((p) => p.name === 'unplugin-vue-components');
assert.strictEqual(componentsPlugins.length, 1, 'exactly one unplugin-vue-components plugin must be present');
const { BootstrapVueNextResolver } = await import('bootstrap-vue-next/resolvers');
const componentResolver = BootstrapVueNextResolver().find((r) => r.type === 'component');
assert.ok(componentResolver, 'BootstrapVueNextResolver must provide a component resolver');
['BButton', 'BApp'].forEach((name) => {
  const hit = componentResolver.resolve(name);
  assert.ok(hit && hit.name === name && /^bootstrap-vue-next\//.test(hit.from),
    `${name} must resolve from bootstrap-vue-next, got ${JSON.stringify(hit)}`);
});
assert.strictEqual(componentResolver.resolve('AppHeader'), undefined, 'a local component name must not resolve');
const viteSource = fs.readFileSync(path.join(root, 'vite.config.js'), 'utf8');
assert.ok(/BootstrapVueNextResolver\(\)/.test(viteSource), 'vite.config.js must register BootstrapVueNextResolver()');
assert.ok(/dts:\s*false/.test(viteSource), 'Components must set dts: false (no generated components.d.ts)');
assert.ok(/dirs:\s*\[\s*\]/.test(viteSource), 'Components must set dirs: [] (no auto-scan of src/components)');

// Phase 3 (UI-04): Bootstrap 5.3.8's SCSS triggers exactly five Sass deprecation categories and Vite
// would print them on every build. The silence list is exactly those five (DEFER-04 owns migrating off
// them): a narrower list is noisy, a wider one would hide real warnings. theme-compile.mjs asserts the
// theme compiles with zero warnings beyond the same five.
const SILENCE = ['import', 'global-builtin', 'color-functions', 'if-function', 'slash-div'];
const scssOptions = cfg.css && cfg.css.preprocessorOptions && cfg.css.preprocessorOptions.scss;
assert.ok(scssOptions, 'css.preprocessorOptions.scss must be configured');
assert.deepStrictEqual(
  [...(scssOptions.silenceDeprecations || [])].sort(),
  [...SILENCE].sort(),
  `scss.silenceDeprecations must be exactly the five Bootstrap 5.3 categories, got ${JSON.stringify(scssOptions.silenceDeprecations)}`,
);

console.log(`vite-config OK: envPrefix=${JSON.stringify(prefixes)} proxy=${Object.keys(cfg.server.proxy).join(',')}`);
