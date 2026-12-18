#!/usr/bin/env node
'use strict';

/*
 * Source contract gate for the Vue 3 tree (TOOL-06 webpack-isms, TOOL-04 single env reader).
 *
 * Scans src/**\/*.{vue,js,mjs,scss,css} and fails on anything that only worked under
 * vue-cli/webpack, or that would read the build environment outside src/env.js:
 *
 *   env-reader-outside-env-js   import.meta.env anywhere except src/env.js
 *   bare-import-meta-env        import.meta.env NOT followed by a property (inlines every
 *                               VUE_APP_* value, including the Rollbar token), even in env.js
 *   process-env                 process.env (no build-time env access in app code)
 *   require-call                require( ... )
 *   require-context             require.context
 *   module-exports              module.exports
 *   webpack-global              __webpack_*, webpackChunkName, webpackInclude (raw line:
 *                               magic comments live inside comments)
 *   sass-tilde-import           ~-prefixed Sass/CSS import (@import '~x', url(~x))
 *   extensionless-vue-import    ./, ../ or @/ specifier with no file at the path but a
 *                               <path>.vue next to it (Vite resolve.extensions excludes .vue)
 *   page-primitive-import       (D3-11) outside src/ui/: an import of useModal / useToast / BModal /
 *                               BToast (and their controller / orchestrator siblings) from
 *                               bootstrap-vue-next, or a <b-modal> / <b-toast> tag. Pages go through
 *                               the src/ui wrappers (confirm, confirmLeave, notify, copied, showModal,
 *                               hideModal, AppModal); the composables throw outside setup() and the
 *                               tags lose the lazy / dismissed defaults the wrapper absorbs.
 *
 * Usage:
 *   node tests/contract/check-source-contract.cjs              scan ../../src
 *   node tests/contract/check-source-contract.cjs --root <dir> scan another tree
 *   node tests/contract/check-source-contract.cjs --selftest   seeded red, then green
 *
 * Exit codes: 0 clean, 1 violations found, 2 usage error or root is not a directory.
 * Output: `<rule> <file>:<line>` only, never source text. Node built-ins only.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

const USAGE = 'usage: check-source-contract [--root <dir>] | --selftest';
const DEFAULT_ROOT = path.resolve(__dirname, '..', '..', 'src');
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git']);
const SOURCE_RE = /\.(vue|js|mjs|scss|css)$/i;

const RULES = [
  'env-reader-outside-env-js',
  'bare-import-meta-env',
  'process-env',
  'require-call',
  'require-context',
  'module-exports',
  'webpack-global',
  'sass-tilde-import',
  'extensionless-vue-import',
  'page-primitive-import',
];

// D3-11: the per-call bootstrap-vue-next primitives that only src/ui may touch.
const BANNED_PRIMITIVES = new Set([
  'useModal', 'useToast', 'useModalController', 'useToastController',
  'BModal', 'BToast', 'BModalOrchestrator', 'BToastOrchestrator', 'BOrchestrator',
]);
const BVN_IMPORT_RE = /import\s*(?:type\s+)?\{([^}]*)\}\s*from\s*(['"])(bootstrap-vue-next(?:\/[^'"]*)?)\2|import\s+[\w$]+\s+from\s*(['"])(bootstrap-vue-next\/[^'"]*)\4/g;
const PRIMITIVE_TAG_RE = /<(?:b-modal|BModal|b-toast|BToast)(?=[\s/>])/;

// Applied line by line to comment-stripped text.
const LINE_RULES = [
  { id: 'process-env', re: /\bprocess\s*\.\s*env\b/ },
  { id: 'require-call', re: /\brequire\s*\(/ },
  { id: 'require-context', re: /\brequire\s*\.\s*context\b/ },
  { id: 'module-exports', re: /\bmodule\s*\.\s*exports\b/ },
  { id: 'sass-tilde-import', re: /@(?:import|use|forward)\b[^;\n]*['"]~|\burl\(\s*['"]?~/ },
  { id: 'bare-import-meta-env', re: /import\s*\.\s*meta\s*\.\s*env\b(?!\s*\.\s*[A-Za-z_$])/ },
];

// Applied to the RAW line (magic comments are comments).
const RAW_RULES = [
  { id: 'webpack-global', re: /__webpack_|webpackChunkName|webpackInclude/ },
];

const IMPORT_META_ENV_RE = /import\s*\.\s*meta\s*\.\s*env\b/;
const SPECIFIER_RE = /(?:\bfrom|\bimport)\s*\(?\s*(['"`])((?:\.{1,2}\/|@\/)[^'"`\n]+)\1/g;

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
    return SOURCE_RE.test(entry.name) ? [full] : [];
  });
}

function isFile(p) {
  try {
    return fs.statSync(p).isFile();
  } catch (e) {
    return false;
  }
}

// `@/` is the alias for the scanned root (vite.config.js maps it to ./src).
function resolveSpecifier(specifier, fileDir, root) {
  return specifier.startsWith('@/')
    ? path.join(root, specifier.slice(2))
    : path.resolve(fileDir, specifier);
}

function scanText(text, rel, abs, root) {
  const hits = [];
  const add = (id, index) => hits.push({ id, file: rel, line: index + 1 });
  const relPosix = rel.split(path.sep).join('/');
  const isEnvJs = relPosix === 'env.js';
  const isUi = relPosix.startsWith('ui/');
  const rawLines = text.split('\n');
  const lines = stripComments(text).split('\n');

  if (!isUi) {
    const code = stripComments(text);
    let imp;
    BVN_IMPORT_RE.lastIndex = 0;
    while ((imp = BVN_IMPORT_RE.exec(code)) !== null) {
      const names = imp[1] !== undefined
        ? imp[1].split(',').map((n) => n.trim().split(/\s+as\s+/)[0].trim()).filter(Boolean)
        : [path.basename(imp[5])];
      // a subpath import (bootstrap-vue-next/components/BModal) names the primitive in the path
      const subpath = (imp[3] || imp[5] || '').split('/').pop();
      if (names.concat(subpath).some((n) => BANNED_PRIMITIVES.has(n))) {
        add('page-primitive-import', code.slice(0, imp.index).split('\n').length - 1);
      }
    }
  }

  lines.forEach((line, index) => {
    if (!isUi && PRIMITIVE_TAG_RE.test(line)) add('page-primitive-import', index);
    if (!isEnvJs && IMPORT_META_ENV_RE.test(line)) add('env-reader-outside-env-js', index);
    LINE_RULES.forEach(({ id, re }) => {
      if (re.test(line)) add(id, index);
    });
    SPECIFIER_RE.lastIndex = 0;
    let m;
    while ((m = SPECIFIER_RE.exec(line)) !== null) {
      const target = resolveSpecifier(m[2], path.dirname(abs), root);
      if (!isFile(target) && isFile(`${target}.vue`)) add('extensionless-vue-import', index);
    }
  });
  rawLines.forEach((line, index) => {
    RAW_RULES.forEach(({ id, re }) => {
      if (re.test(line)) add(id, index);
    });
  });
  return hits;
}

function scanRoot(root) {
  return walk(root).flatMap((file) =>
    scanText(fs.readFileSync(file, 'utf8'), path.relative(root, file), file, root));
}

function parseArgs(argv) {
  const opts = { root: null, selftest: false };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === '--selftest') {
      opts.selftest = true;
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
  const root = opts.root !== null ? path.resolve(cwd, opts.root) : DEFAULT_ROOT;
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    emit('error: root is not a directory');
    return 2;
  }
  const hits = scanRoot(root);
  RULES.forEach((id) => emit(`${id}=${hits.filter((h) => h.id === id).length}`));
  hits.forEach((h) => emit(`  ${h.id} ${h.file}:${h.line}`));
  if (hits.length > 0) {
    emit(`FAIL: ${hits.length} source-contract violation(s) in ${path.relative(cwd, root) || '.'}`);
    return 1;
  }
  emit('OK: 0 source-contract violations');
  return 0;
}

// ---------------------------------------------------------------------------
// selftest
// ---------------------------------------------------------------------------

// One seeded violation per rule: { rule, file, bad, good }. `good` is the same file with
// the violation removed, so each rule is proven to toggle red -> green on its own.
const CASES = [
  {
    rule: 'env-reader-outside-env-js',
    file: 'util.js',
    bad: 'export const mode = import.meta.env.PROD;\n',
    good: "import { MODE_MARKER } from './env.js';\nexport const mode = MODE_MARKER;\n",
  },
  {
    rule: 'bare-import-meta-env',
    file: 'env.js',
    bad: 'export const all = import.meta.env;\n',
    good: "export const buildHash = String(import.meta.env.VUE_APP_BUILD_HASH || '');\n",
  },
  {
    rule: 'process-env',
    file: 'util.js',
    bad: 'export const h = process.env.VUE_APP_BUILD_HASH;\n',
    good: 'export const h = 1;\n',
  },
  {
    rule: 'require-call',
    file: 'util.js',
    bad: "const x = require('./y');\nexport default x;\n",
    good: "import x from './y.js';\nexport default x;\n",
  },
  {
    rule: 'require-context',
    file: 'util.js',
    bad: "export const all = require.context('./pages', true, /\\.vue$/);\n",
    good: "export const all = [];\n",
  },
  {
    rule: 'module-exports',
    file: 'util.js',
    bad: 'module.exports = { a: 1 };\n',
    good: 'export default { a: 1 };\n',
  },
  {
    rule: 'webpack-global',
    file: 'util.js',
    bad: "export const lazy = () => import(/* webpackChunkName: \"x\" */ './x.js');\n",
    good: "export const lazy = () => import('./x.js');\n",
  },
  {
    rule: 'sass-tilde-import',
    file: 'style.scss',
    bad: "@import '~bootstrap/scss/bootstrap';\n",
    good: "@import 'bootstrap/scss/bootstrap';\n",
  },
  {
    rule: 'extensionless-vue-import',
    file: 'util.js',
    bad: "import Page from './Page';\nexport default Page;\n",
    good: "import Page from './Page.vue';\nexport default Page;\n",
    extra: { 'Page.vue': '<template><div /></template>\n' },
  },
  {
    rule: 'page-primitive-import',
    file: 'pages/Devices.vue',
    bad: "<script>\nimport { useModal } from 'bootstrap-vue-next';\nexport default {};\n</script>\n",
    good: "<script>\nimport { showModal } from '../ui/modal.js';\nexport default { methods: { showModal } };\n</script>\n",
  },
];

const CLEAN_FILES = {
  'env.js': [
    '// import.meta.env in a comment, and process.env, require( and module.exports too',
    "export const MODE_MARKER = import.meta.env.PROD ? 'a' : 'b';",
    "export const buildHash = String(import.meta.env.VUE_APP_BUILD_HASH || '');",
    '',
  ].join('\n'),
  'App.vue': '<template><p>{{ x }}</p></template>\n<script>\nimport Sib from \'./Sib.vue\';\nimport { MODE_MARKER } from \'@/env.js\';\nexport default { components: { Sib }, data: () => ({ x: MODE_MARKER }) };\n</script>\n',
  'Sib.vue': '<template><i /></template>\n',
  'main.js': "import App from './App.vue';\nimport lazy from './lazy.js';\nexport { App, lazy };\n",
  'lazy.js': "export const go = () => import('./Sib.vue');\nexport default go;\n",
  'style.scss': "@import 'bootstrap/scss/bootstrap';\n",
};

function writeTree(dir, files) {
  Object.keys(files).forEach((name) => {
    const full = path.join(dir, name);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, files[name]);
  });
}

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

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'source-contract-selftest-'));
  try {
    // Clean tree is green, comments naming forbidden constructs do not count.
    const clean = path.join(tmp, 'clean');
    writeTree(clean, CLEAN_FILES);
    let r = exec(['--root', clean], tmp);
    check('clean fixture exits 0', r.code === 0, `code=${r.code} ${r.lines.join('|')}`);

    // Every rule goes red on its seeded violation (and only that rule), then green again.
    CASES.forEach((c) => {
      const dir = path.join(tmp, `case-${c.rule}`);
      const files = Object.assign({}, c.extra || {});
      files[c.file] = c.bad;
      writeTree(dir, files);
      r = exec(['--root', dir], tmp);
      check(`${c.rule} goes red`, r.code === 1, `code=${r.code}`);
      check(`${c.rule} is named with file:line`, r.lines.some((l) => l.trim() === `${c.rule} ${c.file}:1`) ||
        r.lines.some((l) => l.trim().startsWith(`${c.rule} ${c.file}:`)), r.lines.join('|'));
      check(`${c.rule} count is exactly 1`, r.lines.includes(`${c.rule}=1`), r.lines.filter((l) => l.startsWith(`${c.rule}=`)).join('|'));
      check(`${c.rule} does not print source text`, !r.lines.some((l) => /webpackChunkName: "|import\.meta\.env\.PROD;|process\.env\./.test(l)), r.lines.join('|'));
      fs.writeFileSync(path.join(dir, c.file), c.good);
      r = exec(['--root', dir], tmp);
      check(`${c.rule} goes green when the violation is removed`, r.code === 0, `code=${r.code} ${r.lines.join('|')}`);
    });

    // D3-11 page-primitive-import: every spelling of the bypass is red, the wrappers and ui/ are green.
    const primitive = (name, files, expectedHits) => {
      const dir = path.join(tmp, `primitive-${name}`);
      writeTree(dir, files);
      const out = exec(['--root', dir], tmp);
      const count = out.lines.find((l) => l.startsWith('page-primitive-import=')) || '';
      check(`page-primitive-import ${name}`, count === `page-primitive-import=${expectedHits}` && out.code === (expectedHits ? 1 : 0),
        `code=${out.code} ${out.lines.join('|')}`);
    };
    primitive('multi-line import', { 'pages/A.vue': "<script>\nimport {\n  BButton,\n  useToast as ut,\n} from 'bootstrap-vue-next';\n</script>\n" }, 1);
    primitive('subpath component import', { 'pages/A.js': "import BModal from 'bootstrap-vue-next/components/BModal';\n" }, 1);
    primitive('named subpath import', { 'pages/A.js': "import { BToast } from 'bootstrap-vue-next/components';\n" }, 1);
    primitive('declarative tag', { 'pages/A.vue': '<template><b-modal id="x">y</b-modal></template>\n' }, 1);
    primitive('PascalCase tag', { 'pages/A.vue': '<template><BToast>y</BToast></template>\n' }, 1);
    primitive('shell component outside pages', { 'App.vue': "<script>\nimport { useModal } from 'bootstrap-vue-next';\n</script>\n" }, 1);
    primitive('allowed library components', { 'pages/A.vue': "<script>\nimport { BButton, BDropdown, BFormInput } from 'bootstrap-vue-next';\n</script>\n<template><b-button>ok</b-button><app-modal id=\"m\" /></template>\n" }, 0);
    primitive('wrappers from src/ui', { 'pages/A.js': "import { confirm, confirmLeave } from '../ui/confirm.js';\nimport { notify, copied } from '../ui/notify.js';\nimport { showModal, hideModal } from '../ui/modal.js';\n" }, 0);
    primitive('src/ui itself is exempt', {
      'ui/install.js': "import { useModal, useToast } from 'bootstrap-vue-next';\n",
      'ui/AppModal.vue': '<template><BModal /></template>\n',
    }, 0);
    primitive('commented-out import', { 'pages/A.js': "// import { useModal } from 'bootstrap-vue-next';\n" }, 0);

    // import.meta.env named property in a non-env file is red; the same text in env.js is green.
    const envOnly = path.join(tmp, 'env-only');
    writeTree(envOnly, { 'env.js': CLEAN_FILES['env.js'] });
    r = exec(['--root', envOnly], tmp);
    check('src/env.js alone is green', r.code === 0, r.lines.join('|'));

    // Usage errors.
    r = exec(['--bogus'], tmp);
    check('unknown argument exits 2', r.code === 2, `code=${r.code}`);
    r = exec(['--root'], tmp);
    check('--root without a value exits 2', r.code === 2, `code=${r.code}`);
    r = exec(['--root', path.join(tmp, 'nope')], tmp);
    check('missing root exits 2', r.code === 2, `code=${r.code}`);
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
