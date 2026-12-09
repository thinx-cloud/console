#!/usr/bin/env node
'use strict';

/*
 * Vue 2 construct gate (TEST-03 groundwork): scans *.vue and *.js files for constructs that
 * Vue 3 removed or renamed, so the Vue 3 port cannot quietly keep them.
 *
 * Usage:
 *   node scripts/check-vue2-constructs.cjs                       enforce on next/src (the Vue 3 tree)
 *   node scripts/check-vue2-constructs.cjs --root src            report mode (never fails)
 *   node scripts/check-vue2-constructs.cjs --root <dir> --enforce
 *   node scripts/check-vue2-constructs.cjs --selftest
 *
 * Modes: the default root next/src is ENFORCED; an explicit --root is REPORT-ONLY unless --enforce
 * is added. Report mode exists because the frozen Vue 2 tree legitimately uses beforeDestroy
 * (DeviceMap.vue is pinned by tests/unit/device-geo.cjs); it must never fail that tree.
 * Until Phase 2 creates next/src the default run prints a notice and exits 0.
 *
 * Exit codes: 0 clean, report mode, or no Vue 3 tree yet; 1 enforce mode found a construct;
 * 2 usage error or an explicit --root that does not exist.
 * Output: per-pattern counts and file:line locations. Never source text.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

const USAGE = 'usage: check-vue2-constructs [--root <dir>] [--enforce] | --selftest';
const DEFAULT_ROOT = 'next/src';
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git']);

// Anchored, applied line by line to comment-stripped text. `this.$api.$delete(...)` is the app's
// own API method: the Vue-instance helpers are anchored to `this.$delete(` / `Vue.delete(`.
const PATTERNS = [
  { id: 'filters', re: /(^|\s)filters\s*:/ },
  { id: 'mustache-pipe', re: /\{\{[^}]*[^|\s}]\s*\|\s*[A-Za-z_$]/ },
  { id: 'destroy-lifecycle', re: /\bbeforeDestroy\b|\bdestroyed\s*\(/ },
  { id: 'dollar-listeners-scopedslots', re: /\$listeners|\$scopedSlots/ },
  { id: 'v-bind-sync', re: /\.sync\s*=/ },
  { id: 'slot-attrs', re: /(^|\s)slot\s*=\s*["']|slot-scope/ },
  { id: 'vue-set-delete', re: /\bVue\.(set|delete)\(|this\.\$(set|delete)\(/ },
  // Vue 2 b-alert / b-modal emitted `dismissed`; bootstrap-vue-next has no such event, so a page that
  // still listens to it on the library tag is a leftover. The Vue 3 wrappers (<app-alert>,
  // <app-modal>) DO emit `dismissed`, so the pattern is scoped to the library tags (kebab or Pascal
  // case) and scanned across the whole opening tag, which may span lines (03-06, D3-11).
  { id: 'dismissed-event', re: /@dismissed|v-on:dismissed/, tags: /<(?:b-alert|b-modal|BAlert|BModal)(?=[\s/>])(?:"[^"]*"|'[^']*'|[^>"'])*/g },
  { id: 'events-api', re: /this\.\$(on|off|once)\(/ },
  { id: 'native-modifier', re: /(?:@|v-on:)[\w:-]+(?:\.\w+)*\.native\b/ },
];

function blankKeepingNewlines(match) {
  return match.replace(/[^\n]/g, ' ');
}

function stripComments(text) {
  return text
    .replace(/<!--[\s\S]*?-->/g, blankKeepingNewlines)
    .replace(/\/\*[\s\S]*?\*\//g, blankKeepingNewlines)
    .replace(/(^|\s)\/\/.*$/gm, (m, lead) => lead + ' '.repeat(m.length - lead.length));
}

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (SKIP_DIRS.has(entry.name)) return [];
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return /\.(vue|js)$/i.test(entry.name) ? [full] : [];
  });
}

function scanText(text, name) {
  const hits = [];
  const stripped = stripComments(text);
  stripped.split('\n').forEach((line, index) => {
    PATTERNS.forEach(({ id, re, tags }) => {
      if (!tags && re.test(line)) hits.push({ id, file: name, line: index + 1 });
    });
  });
  // Tag-scoped patterns: look for the attribute inside the matching opening tags only, and report
  // the line of the attribute (one hit per line, like the line patterns).
  PATTERNS.forEach(({ id, re, tags }) => {
    if (!tags) return;
    const seen = new Set();
    const attr = new RegExp(re.source, 'g');
    let tag;
    tags.lastIndex = 0;
    while ((tag = tags.exec(stripped)) !== null) {
      let hit;
      attr.lastIndex = 0;
      while ((hit = attr.exec(tag[0])) !== null) {
        const before = stripped.slice(0, tag.index + hit.index);
        const line = before.split('\n').length;
        if (!seen.has(line)) {
          seen.add(line);
          hits.push({ id, file: name, line });
        }
      }
    }
  });
  hits.sort((a, b) => a.line - b.line);
  return hits;
}

function scanRoot(root) {
  return walk(root).flatMap((file) => scanText(fs.readFileSync(file, 'utf8'), path.relative(root, file)));
}

function parseArgs(argv) {
  const opts = { root: null, enforce: null };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === '--enforce') {
      opts.enforce = true;
    } else if (flag === '--root') {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith('--')) return { error: '--root needs a value' };
      opts.root = value;
      i += 1;
    } else {
      return { error: `unknown argument ${flag}` };
    }
  }
  return opts;
}

function run(argv, emit, cwd) {
  const opts = parseArgs(argv);
  if (opts.error) {
    emit(`usage error: ${opts.error}`);
    emit(USAGE);
    return 2;
  }
  const explicit = opts.root !== null;
  const root = path.resolve(cwd, explicit ? opts.root : DEFAULT_ROOT);
  const enforce = explicit ? opts.enforce === true : true;

  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    if (!explicit) {
      emit(`NOTICE: no Vue 3 tree yet (${DEFAULT_ROOT} does not exist); nothing to enforce until Phase 2`);
      return 0;
    }
    emit('error: --root is not a directory');
    return 2;
  }

  const hits = scanRoot(root);
  PATTERNS.forEach(({ id }) => emit(`${id}=${hits.filter((h) => h.id === id).length}`));
  hits.forEach((h) => emit(`  ${h.id} ${h.file}:${h.line}`));
  if (enforce && hits.length > 0) {
    emit(`FAIL: ${hits.length} Vue 2 construct(s) found in ${path.relative(cwd, root) || '.'}`);
    return 1;
  }
  emit(`${enforce ? 'OK' : 'REPORT'}: ${hits.length} Vue 2 construct(s), ${enforce ? 'enforcing' : 'report only, exit 0'}`);
  return 0;
}

// ---------------------------------------------------------------------------
// selftest
// ---------------------------------------------------------------------------

// Hits the seed fixture must produce, per pattern (lines matching, comments excluded).
const SEED_EXPECTED = {
  filters: 1,
  'mustache-pipe': 1,
  'destroy-lifecycle': 1,
  'dollar-listeners-scopedslots': 2,
  'v-bind-sync': 1,
  'slot-attrs': 2,
  'vue-set-delete': 2,
  'dismissed-event': 2,
  'events-api': 3,
  'native-modifier': 1,
};

const CLEAN_FIXTURE = [
  '<template><div><p>{{ left || right }}</p><button @click="go">go</button>',
  '<app-alert show dismissible @dismissed="go"><b>x</b></app-alert>',
  '<AppModal id="m" v-on:dismissed="go" />',
  '<b-alert show>plain library alert, no dismissed listener</b-alert></div></template>',
  '<script>',
  'export default {',
  '  // comment mentioning beforeDestroy and Vue.set( must not count',
  '  /* this.$listeners and @dismissed in a block comment */',
  '  methods: { go() { return this.$api.$delete("/x"); } },',
  '  unmounted() {},',
  '};',
  '</script>',
].join('\n');

function selftest() {
  let passed = 0;
  const failures = [];
  const check = (name, condition, detail) => {
    if (condition) passed += 1;
    else failures.push(detail ? `${name} (${detail})` : name);
  };
  const exec = (argv, cwd) => {
    const lines = [];
    const code = run(argv, (line) => lines.push(String(line)), cwd);
    return { code, lines };
  };

  const fixtureDir = path.join(__dirname, 'fixtures');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vue2-constructs-selftest-'));
  try {
    // RED: the seeded violation fixture makes the enforcing gate fail and names every pattern.
    let r = exec(['--root', fixtureDir, '--enforce'], process.cwd());
    check('seed fixture fails the enforcing gate', r.code === 1, `code=${r.code}`);
    PATTERNS.forEach(({ id }) => {
      check(`seed fixture trips ${id}`, r.lines.includes(`${id}=${SEED_EXPECTED[id]}`), r.lines.filter((l) => l.startsWith(`${id}=`)).join('|'));
    });
    check('seed fixture $api.$delete / $api.$set are not counted', r.lines.includes('vue-set-delete=2'), r.lines.join('|'));

    // the same fixture in report mode is non-fatal
    r = exec(['--root', fixtureDir], process.cwd());
    check('seed fixture in report mode exits 0', r.code === 0, `code=${r.code}`);
    check('report mode still prints the hits', r.lines.some((l) => l.startsWith('REPORT:')) && r.lines.includes('events-api=3'), r.lines.join('|'));

    // clean: a fixture with none of the constructs (and commented-out ones) passes enforcement
    const clean = path.join(tmp, 'clean');
    fs.mkdirSync(clean);
    fs.writeFileSync(path.join(clean, 'Clean.vue'), CLEAN_FIXTURE);
    r = exec(['--root', clean, '--enforce'], tmp);
    check('clean fixture exits 0 when enforcing', r.code === 0, `code=${r.code} ${r.lines.join('|')}`);

    // D3-11: @dismissed is allowed on the Vue 3 wrappers and still banned on the library tags
    const tags = path.join(tmp, 'tags');
    fs.mkdirSync(tags);
    const tagCase = (name, template) => {
      fs.writeFileSync(path.join(tags, 'T.vue'), `<template>\n${template}\n</template>\n`);
      return exec(['--root', tags, '--enforce'], tmp);
    };
    r = tagCase('app-alert', '<app-alert dismissible @dismissed="go" />');
    check('@dismissed on <app-alert> is allowed', r.code === 0, `code=${r.code} ${r.lines.join('|')}`);
    r = tagCase('app-modal', '<app-modal\n  id="m"\n  @dismissed="go"\n/>');
    check('@dismissed on a multi-line <app-modal> is allowed', r.code === 0, `code=${r.code} ${r.lines.join('|')}`);
    r = tagCase('b-alert', '<b-alert show @dismissed="go" />');
    check('@dismissed on <b-alert> is still banned', r.code === 1 && r.lines.includes('dismissed-event=1'), r.lines.join('|'));
    r = tagCase('BAlert', '<BAlert show v-on:dismissed="go" />');
    check('v-on:dismissed on <BAlert> is still banned', r.code === 1 && r.lines.includes('dismissed-event=1'), r.lines.join('|'));
    r = tagCase('b-modal', '<b-modal id="m"\n  title="x"\n  @dismissed="go">body</b-modal>');
    check('@dismissed on a multi-line <b-modal> is banned at the attribute line', r.code === 1 && r.lines.some((l) => l.trim() === 'dismissed-event T.vue:4'), r.lines.join('|'));
    r = tagCase('b-alert-prefix', '<b-alert-extra @dismissed="go" />');
    check('the tag match is not a prefix match', r.code === 0, `code=${r.code} ${r.lines.join('|')}`);

    // default root: absent next/src is a notice and exit 0, present next/src enforces
    r = exec([], tmp);
    check('missing next/src prints the notice and exits 0', r.code === 0 && r.lines.some((l) => /no Vue 3 tree yet/.test(l)), r.lines.join('|'));
    fs.mkdirSync(path.join(tmp, 'next', 'src'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'next', 'src', 'Bad.vue'), '<script>export default { beforeDestroy() {} }</script>');
    r = exec([], tmp);
    check('default root enforces once next/src exists', r.code === 1, `code=${r.code}`);

    // usage errors and a missing explicit root exit 2
    r = exec(['--root', path.join(tmp, 'nope')], tmp);
    check('explicit missing root exits 2', r.code === 2, `code=${r.code}`);
    r = exec(['--bogus'], tmp);
    check('unknown argument exits 2', r.code === 2, `code=${r.code}`);
    r = exec(['--root'], tmp);
    check('--root without a value exits 2', r.code === 2, `code=${r.code}`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  if (failures.length > 0) {
    failures.forEach((f) => console.log(`selftest FAIL: ${f}`));
    console.log(`selftest: ${passed} passed, ${failures.length} failed`);
    return 1;
  }
  console.log(`selftest: ${passed} passed, 0 failed`);
  return 0;
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------

if (process.argv.includes('--selftest')) {
  try {
    process.exitCode = selftest();
  } catch (error) {
    console.log(`selftest error: ${error.message}`);
    process.exitCode = 1;
  }
} else {
  try {
    process.exitCode = run(process.argv.slice(2), (line) => console.log(line), process.cwd());
  } catch (error) {
    console.log(`error: ${error.message}`);
    process.exitCode = 2;
  }
}
