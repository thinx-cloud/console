#!/usr/bin/env node
// BS4-vs-BS5 variable-diff recorder (UI-04, D3-12). Run it, copy the three lists into the plan
// SUMMARY: every Bootstrap variable whose RESOLVED value (under our _variables.scss) differs
// between Bootstrap 4.6.2 (what Vue 2 rendered) and 5.3.8 is either
//   PINNED    differs at BS5 defaults, equal to BS4 once _bs5-pins.scss is applied;
//   ACCEPTED  still differs after the pins (a permitted P2 delta, or a var(--bs-*) indirection
//             that resolves to the same visible value because the theme sets the base variable);
//   (silent)  identical at BS5 defaults, nothing to record.
//
// Method: extract the `$name:` declarations of both _variables.scss files, build three
// stylesheets (BS4; BS5 defaults; BS5 + pins) that emit `--v-<name>: #{inspect($name)}` for every
// common name, compile them with the project's sass and diff the resolved values.
//
// Needs the Vue 2 tree's bootstrap@4.6.2 (../node_modules/bootstrap). Without it the script exits
// 2 with a message: it is a recorder run at execute time, not a CI gate (the CI gate is
// tests/unit/theme-compile.mjs, which asserts on the compiled CSS).
//
//   node scripts/bs-var-diff.cjs            # summary + the PINNED / ACCEPTED lists
//   node scripts/bs-var-diff.cjs --all      # also list every name that differs at BS5 defaults

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const sass = require('sass');

const next = path.resolve(__dirname, '..');
const bs4Dir = path.resolve(next, '..', 'node_modules', 'bootstrap', 'scss');
const bs5Dir = path.resolve(next, 'node_modules', 'bootstrap', 'scss');
const styles = path.resolve(next, 'src', 'styles');

for (const [label, dir] of [['4.6.2', bs4Dir], ['5.3.8', bs5Dir]]) {
  if (!fs.existsSync(path.join(dir, '_variables.scss'))) {
    console.error(`bs-var-diff: bootstrap ${label} scss not found at ${dir}`);
    process.exit(2);
  }
}

const names = (dir) => {
  const found = new Set();
  for (const line of fs.readFileSync(path.join(dir, '_variables.scss'), 'utf8').split('\n')) {
    const m = /^\$([a-z0-9-]+):/.exec(line);
    if (m) found.add(m[1]);
  }
  return found;
};
const n4 = names(bs4Dir);
const n5 = names(bs5Dir);
const common = [...n4].filter((n) => n5.has(n)).sort();

// Imports are written relative to the virtual entry in src/styles so no absolute-path URL is needed.
const imp = (p) => `@import "${path.relative(styles, p).split(path.sep).join('/')}";`;
const emit = (list) => `:root {\n${list.map((n) => `  --v-${n}: #{inspect($${n})};`).join('\n')}\n}\n`;

const sheets = {
  bs4: [imp(`${bs4Dir}/functions`), imp(`${styles}/_variables`), imp(`${bs4Dir}/variables`), emit(common)].join('\n'),
  bs5: [
    imp(`${bs5Dir}/functions`), imp(`${styles}/_variables`),
    imp(`${bs5Dir}/variables`), imp(`${bs5Dir}/variables-dark`), imp(`${bs5Dir}/maps`), emit(common),
  ].join('\n'),
  bs5pinned: [
    imp(`${bs5Dir}/functions`), imp(`${styles}/_variables`), imp(`${styles}/_bs5-pins`),
    imp(`${bs5Dir}/variables`), imp(`${bs5Dir}/variables-dark`), imp(`${bs5Dir}/maps`), emit(common),
  ].join('\n'),
};

const resolved = {};
for (const [key, source] of Object.entries(sheets)) {
  const css = sass.compileString(source, {
    url: pathToFileURL(path.join(styles, '__bs-var-diff.scss')),
    silenceDeprecations: ['import', 'global-builtin', 'color-functions', 'if-function', 'slash-div'],
    logger: sass.Logger.silent,
  }).css;
  const values = {};
  for (const m of css.matchAll(/--v-([a-z0-9-]+):\s*([^;]*);/g)) values[m[1]] = m[2].trim();
  resolved[key] = values;
}

const differs = common.filter((n) => resolved.bs4[n] !== resolved.bs5[n]);
const pinned = differs.filter((n) => resolved.bs5pinned[n] === resolved.bs4[n]);
const accepted = differs.filter((n) => resolved.bs5pinned[n] !== resolved.bs4[n]);

console.log(`bootstrap 4.6.2 declares ${n4.size} variables, 5.3.8 declares ${n5.size}, ${common.length} in common.`);
console.log(`${differs.length} of ${common.length} resolved values differ at BS5 defaults:`);
console.log(`  PINNED   (equal to BS4 after _bs5-pins.scss): ${pinned.length}`);
console.log(`  ACCEPTED (still differ after the pins):       ${accepted.length}`);

const row = (n) => `  $${n}\n      BS4 ${resolved.bs4[n]}\n      BS5 ${resolved.bs5[n]}\n      pin ${resolved.bs5pinned[n]}`;
console.log('\nPINNED');
pinned.forEach((n) => console.log(row(n)));
console.log('\nACCEPTED (P2 delta or equivalent var(--bs-*) indirection; names only, add --all for values)');
if (process.argv.includes('--all')) accepted.forEach((n) => console.log(row(n)));
else console.log('  ' + accepted.map((n) => `$${n}`).join(' '));
