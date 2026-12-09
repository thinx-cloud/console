'use strict';
// Pin gate for vue/next/package.json and yarn.lock (TOOL-01 enforcement, T-02-03, T-02-SC).
//
// Fails on the first violation of:
//   - every dependencies/devDependencies spec is an exact x.y.z (no range, tag or URL)
//   - the ten D-01 names carry the D-01 versions
//   - @vitejs/plugin-legacy is absent (ESM only; its inline scripts violate the prod CSP)
//   - "type" is "module" and engines.node is ">=22.13"
//   - no prepare / postinstall script (a prepare script runs on every yarn install)
//   - yarn.lock resolves each of the ten to exactly its pin
//
// Node built-ins only. Exit 0 on a full pass, 1 on the first failure.

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');

const D01 = {
  vue: '3.5.45',
  vite: '8.3.7',
  '@vitejs/plugin-vue': '6.0.10',
  'bootstrap-vue-next': '1.2.4',
  bootstrap: '5.3.8',
  'vue-router': '4.6.4',
  pinia: '4.1.0',
  '@vue/devtools-api': '8.2.1',
  rollbar: '4.2.1',
  cypress: '16.3.0',
};

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const lock = fs.readFileSync(path.join(ROOT, 'yarn.lock'), 'utf8');
const specs = Object.assign({}, pkg.dependencies, pkg.devDependencies);

let count = 0;
function check(label, fn) {
  try {
    fn();
  } catch (e) {
    process.stderr.write(`not ok - ${label}\n${e.message}\n`);
    process.exit(1);
  }
  count += 1;
  process.stdout.write(`ok - ${label}\n`);
}

check('every dependency spec is an exact x.y.z', () => {
  const bad = Object.keys(specs).filter((name) => !/^\d+\.\d+\.\d+$/.test(specs[name]));
  assert.deepStrictEqual(bad, [], `non-exact specs: ${bad.map((n) => `${n}@${specs[n]}`).join(', ')}`);
});

check('the ten D-01 names are declared at the D-01 versions', () => {
  Object.keys(D01).forEach((name) => {
    assert.strictEqual(specs[name], D01[name], `${name}: expected ${D01[name]}, found ${specs[name]}`);
  });
});

check('@vitejs/plugin-legacy is absent', () => {
  assert.ok(!('@vitejs/plugin-legacy' in specs), '@vitejs/plugin-legacy must not be a dependency');
  assert.ok(!/@vitejs\/plugin-legacy@/.test(lock), '@vitejs/plugin-legacy must not be in yarn.lock');
});

check('"type" is "module"', () => {
  assert.strictEqual(pkg.type, 'module');
});

check('engines.node is ">=22.13"', () => {
  assert.strictEqual(pkg.engines && pkg.engines.node, '>=22.13');
});

check('no prepare or postinstall script', () => {
  const scripts = pkg.scripts || {};
  ['prepare', 'postinstall'].forEach((name) => {
    assert.ok(!(name in scripts), `scripts.${name} must not exist (install-time execution)`);
  });
});

// A yarn.lock block is `<header>:` then `  version "<v>"`. The header lists every spec the
// block satisfies, e.g. `"@vue/devtools-api@8.2.1", "@vue/devtools-api@^6.6.4":`.
function lockBlocks(text) {
  const blocks = [];
  let current = null;
  text.split('\n').forEach((line) => {
    if (line && !/^\s/.test(line) && !line.startsWith('#') && line.endsWith(':')) {
      current = { header: line.slice(0, -1).split(',').map((s) => s.trim().replace(/^"|"$/g, '')), version: null };
      blocks.push(current);
    } else if (current) {
      const m = line.match(/^ {2}version "([^"]+)"$/);
      if (m) current.version = m[1];
    }
  });
  return blocks;
}

check('yarn.lock resolves each of the ten to exactly its pin', () => {
  const blocks = lockBlocks(lock);
  Object.keys(D01).forEach((name) => {
    const spec = `${name}@${D01[name]}`;
    const block = blocks.find((b) => b.header.includes(spec));
    assert.ok(block, `yarn.lock has no entry for ${spec}`);
    assert.strictEqual(block.version, D01[name], `${spec} resolves to ${block.version}`);
  });
});

process.stdout.write(`pins OK: ${count} checks, ${Object.keys(D01).length} pinned\n`);
