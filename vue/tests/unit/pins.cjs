'use strict';
// Pin gate for vue/next/package.json and yarn.lock (TOOL-01 enforcement, T-02-03, T-02-SC).
//
// Fails on the first violation of:
//   - every dependencies/devDependencies spec is an exact x.y.z (no range, tag or URL)
//   - the ten D-01 names carry the D-01 versions
//   - the seven Phase-3 names carry their research pins (03-RESEARCH.md "New in Phase 3")
//   - vitest carries its Phase-4 pin (04-RESEARCH.md "Package Legitimacy Audit", T-04-SC)
//   - the four Phase-5 names carry their research pins (05-03, T-05-SC): dayjs, d3-color and the
//     two amCharts packages (geodata is 4.1.32, never the too-new 4.1.33)
//   - the five Phase-6 CodeMirror 6 names carry their research pins (06-06, T-06-SC), and
//     @codemirror/state + @codemirror/view resolve to a SINGLE version each in yarn.lock (T-06-10:
//     a split copy throws "multiple instances of @codemirror/state" only at runtime)
//   - the two Phase-6 chart names (chart.js 4, vue-chartjs 5) carry their research pins (06-09,
//     T-06-SC, D-07), as runtime dependencies; both join the same P6 group
//   - the two Phase-7 screenshot-diff names (pixelmatch 8, pngjs 7) carry their research pins (07-03,
//     T-07-SC, D-04), as devDependencies (build/test tooling, not runtime). pixelmatch is ISC and
//     ESM-only, so the 07-07 diff harness must be ESM; pngjs is MIT and CommonJS
//   - moment is absent (D-04: dayjs replaces it)
//   - glyphicons-halflings and vue-jwt-decode are absent (D3-13, F9; both SUS no-repository)
//   - @vitejs/plugin-legacy is absent (ESM only; its inline scripts violate the prod CSP)
//   - "type" is "module" and engines.node is ">=22.13"
//   - no prepare / postinstall script (a prepare script runs on every yarn install)
//   - yarn.lock resolves each of the thirty-one to exactly its pin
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

// Phase 3 (03-01, T-03-SC): exact pins behind the blocking legitimacy checkpoint.
const P3 = {
  sass: '1.108.2',
  'unplugin-vue-components': '32.1.0',
  'awesome-bootstrap-checkbox': '1.0.1',
  'animate.css': '4.1.1',
  'font-awesome': '4.7.0',
  'line-awesome': '1.3.0',
  '@cypress/grep': '7.0.0',
};

// Phase 4 (04-01, T-04-SC): the logic-spec runner, behind the blocking legitimacy checkpoint.
const P4 = {
  vitest: '5.1.2',
};

// Phase 5 (05-03, T-05-SC): relative time + the device map, behind the blocking legitimacy
// checkpoint. geodata is 4.1.32 on purpose: 4.1.33 (2026-12-07) was flagged too-new.
const P5 = {
  dayjs: '1.11.23',
  'd3-color': '3.1.0',
  '@amcharts/amcharts4': '4.10.40',
  '@amcharts/amcharts4-geodata': '4.1.32',
};

// Phase 6 (06-06, T-06-SC): the CodeMirror 6 editor surface (hand-rolled, no wrapper), behind the
// blocking legitimacy checkpoint. Installed --ignore-scripts; runtime dependencies, exact pins.
// 06-09 (T-06-SC, D-07) extends this same group with chart.js 4 + vue-chartjs 5 (the Dashboard
// charts); the Chart.register(...) set lands in 06-10, never chart.js/auto (D-06).
const P6 = {
  '@codemirror/state': '6.7.6',
  '@codemirror/view': '6.44.3',
  '@codemirror/commands': '6.11.2',
  '@codemirror/language': '6.13.1',
  '@codemirror/lang-javascript': '6.2.5',
  'chart.js': '4.6.3',
  'vue-chartjs': '5.3.7',
};

// Phase 7 (07-03, T-07-SC, D-04): the per-route screenshot diff, behind the blocking legitimacy
// checkpoint (operator-approved 2026-12-13). Installed --ignore-scripts; devDependencies, exact pins.
// pixelmatch 8 is ISC and ESM-only ('type': 'module'), so the 07-07 harness must be ESM; pngjs 7 is
// MIT and CommonJS. Neither declares a preinstall/install/postinstall hook.
const P7 = {
  pixelmatch: '8.0.0',
  pngjs: '7.0.0',
};

// Every pin that must resolve exactly in package.json and yarn.lock.
const PINNED = Object.assign({}, D01, P3, P4, P5, P6, P7);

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

check('the seven Phase-3 names are declared at their research pins', () => {
  Object.keys(P3).forEach((name) => {
    assert.strictEqual(specs[name], P3[name], `${name}: expected ${P3[name]}, found ${specs[name]}`);
  });
});

check('vitest is declared at its Phase-4 pin', () => {
  Object.keys(P4).forEach((name) => {
    assert.strictEqual(specs[name], P4[name], `${name}: expected ${P4[name]}, found ${specs[name]}`);
  });
});

check('the four Phase-5 names are declared at their research pins', () => {
  Object.keys(P5).forEach((name) => {
    assert.strictEqual(specs[name], P5[name], `${name}: expected ${P5[name]}, found ${specs[name]}`);
  });
});

check('the seven Phase-6 names (five CodeMirror 6 + chart.js + vue-chartjs) are declared at their research pins, as runtime dependencies', () => {
  Object.keys(P6).forEach((name) => {
    assert.strictEqual(specs[name], P6[name], `${name}: expected ${P6[name]}, found ${specs[name]}`);
    assert.strictEqual((pkg.dependencies || {})[name], P6[name], `${name} must be under dependencies, not devDependencies`);
  });
});

check('the two Phase-7 names (pixelmatch + pngjs) are declared at their research pins, as devDependencies', () => {
  Object.keys(P7).forEach((name) => {
    assert.strictEqual(specs[name], P7[name], `${name}: expected ${P7[name]}, found ${specs[name]}`);
    assert.strictEqual((pkg.devDependencies || {})[name], P7[name], `${name} must be under devDependencies`);
    assert.ok(!(name in (pkg.dependencies || {})), `${name} must not be under dependencies (build/test tooling)`);
  });
});

check('moment is absent (D-04: dayjs replaces it)', () => {
  assert.ok(!('moment' in specs), 'moment must not be a dependency');
  assert.ok(!/^"?moment@/m.test(lock), 'moment must not be in yarn.lock');
});

check('glyphicons-halflings and vue-jwt-decode are absent (D3-13, F9)', () => {
  ['glyphicons-halflings', 'vue-jwt-decode'].forEach((name) => {
    assert.ok(!(name in specs), `${name} must not be a dependency`);
    assert.ok(!new RegExp(`^"?${name}@`, 'm').test(lock), `${name} must not be in yarn.lock`);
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

check('yarn.lock resolves each of the thirty-one to exactly its pin', () => {
  const blocks = lockBlocks(lock);
  Object.keys(PINNED).forEach((name) => {
    const spec = `${name}@${PINNED[name]}`;
    const block = blocks.find((b) => b.header.includes(spec));
    assert.ok(block, `yarn.lock has no entry for ${spec}`);
    assert.strictEqual(block.version, PINNED[name], `${spec} resolves to ${block.version}`);
  });
});

// T-06-10: every @codemirror/* package depends on @codemirror/state and @codemirror/view by caret
// range. If yarn.lock resolves either to two versions, two physical copies load and CodeMirror throws
// "multiple instances of @codemirror/state" at editor mount (invisible to unit tests). The
// vite.config.js resolve.dedupe guards the bundle; this guards the lockfile.
function lockVersionsOf(blocks, name) {
  const versions = new Set();
  blocks.forEach((b) => {
    if (b.header.some((spec) => spec.startsWith(`${name}@`))) versions.add(b.version);
  });
  return [...versions];
}

check('@codemirror/state and @codemirror/view each resolve to exactly one version in yarn.lock (single copy)', () => {
  const blocks = lockBlocks(lock);
  ['@codemirror/state', '@codemirror/view'].forEach((name) => {
    const versions = lockVersionsOf(blocks, name);
    assert.deepStrictEqual(versions, [P6[name]], `${name} must resolve to the single version ${P6[name]}, found ${JSON.stringify(versions)}`);
  });
});

process.stdout.write(`pins OK: ${count} checks, ${Object.keys(PINNED).length} pinned\n`);
