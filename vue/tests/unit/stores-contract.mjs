// Structure gate for the Pinia stores (STATE-01; 04-RESEARCH V11). Plain Node, no imports of app
// code: it reads the sources as text (comment-stripped, like boot-contract.mjs), so it needs no
// browser and no build. Failures name the rule and the file, never source text.
//
//   node tests/unit/stores-contract.mjs            scan vue/next/src
//   node tests/unit/stores-contract.mjs --selftest seeded-red fixtures + a clean fixture
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join, relative } from 'node:path';

const REQUIRED_IDS = [
  'layout', 'auth', 'repositories', 'apikeys', 'rsakeys', 'enviros', 'channels',
  'profile', 'transformers', 'devices', 'buildlog', 'auditlog', 'stats', 'admin',
];

// Comments are not code: blank them (keeping newlines) so prose that names the old library, such as
// the byte-locked comment in stores/auth-storage.js, cannot trip an import-specifier match.
const blank = (m) => m.replace(/[^\n]/g, ' ');
const stripComments = (text) =>
  text
    .replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .replace(/(^|\s)\/\/.*$/gm, (m, lead) => lead + ' '.repeat(m.length - lead.length));

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(js|mjs|vue)$/.test(name)) out.push(full);
  }
  return out;
}

// Returns the list of failed assertions as "rule: detail" strings (empty means pass).
function check(srcDir) {
  const failures = [];
  const fail = (rule, detail) => failures.push(rule + ': ' + detail);
  const rel = (f) => relative(srcDir, f);

  const all = walk(srcDir);
  const storesDir = join(srcDir, 'stores');
  let storeFiles = [];
  try {
    storeFiles = readdirSync(storesDir).filter((n) => n.endsWith('.js')).map((n) => join(storesDir, n));
  } catch (_e) {
    fail('stores-dir', 'src/stores is missing');
  }
  const stripped = new Map(storeFiles.map((f) => [f, stripComments(readFileSync(f, 'utf8'))]));

  // 1. All required store ids are defined, each by exactly one file.
  for (const id of REQUIRED_IDS) {
    const re = new RegExp('defineStore\\(\\s*([\'"])' + id + '\\1');
    const owners = storeFiles.filter((f) => re.test(stripped.get(f)));
    if (owners.length !== 1) fail('store-id', `'${id}' is defined by ${owners.length} files (expected 1)`);
  }

  // 2. No vuex import specifier anywhere under src (specifiers only, never a bare word match).
  const vuexSpec = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)(['"])vuex(?:\/[^'"]*)?\1/;
  for (const f of all) {
    if (vuexSpec.test(stripComments(readFileSync(f, 'utf8')))) fail('no-vuex', `${rel(f)} imports vuex`);
  }

  for (const f of storeFiles) {
    const text = stripped.get(f);
    if (!/\bdefineStore\s*\(/.test(text)) continue; // plain helpers (auth-storage.js, logPaging.js)
    // 3. Factory state, never an object literal.
    if (!/\bstate\s*:\s*\(\s*\)\s*=>/.test(text) || /\bstate\s*:\s*\{/.test(text)) {
      fail('factory-state', `${rel(f)} must use a state: () => factory`);
    }
    // 4. No mutations key.
    if (/\bmutations\s*:/.test(text)) fail('no-mutations', `${rel(f)} declares a mutations: key`);
  }

  // 5. No store is called at module top level (the Api plugin is only installed in main.js).
  for (const f of storeFiles) {
    stripped.get(f).split('\n').forEach((line, i) => {
      if (/\buse[A-Z]\w*Store\s*\(/.test(line) && !/^\s+\S/.test(line)) {
        fail('top-level-store-call', `${rel(f)}:${i + 1}`);
      }
    });
  }

  // 6. main.js boot order (light): the $api plugin is added before the pinia is installed.
  try {
    const main = stripComments(readFileSync(join(srcDir, 'main.js'), 'utf8'));
    const plugin = main.indexOf('pinia.use(');
    if (plugin === -1 || plugin > main.indexOf('app.use(pinia)')) {
      fail('boot-order', 'main.js must call pinia.use( before app.use(pinia)');
    }
  } catch (_e) {
    fail('boot-order', 'main.js is missing');
  }

  return failures;
}

function selftest() {
  const root = mkdtempSync(join(tmpdir(), 'stores-contract-'));
  const build = (name, mutate) => {
    const src = join(root, name);
    mkdirSync(join(src, 'stores'), { recursive: true });
    const files = {};
    REQUIRED_IDS.forEach((id) => {
      files['stores/' + id + '.js'] =
        `import { defineStore } from 'pinia';\n// the old library was vuex\nexport const use${id}Store = defineStore('${id}', {\n  state: () => ({ a: 1 }),\n  actions: {\n    go() { return 1; },\n  },\n});\n`;
    });
    files['stores/auth-storage.js'] = '// stays out of vuex: byte-locked comment naming the old state library\nexport const x = 1;\n';
    files['main.js'] = "pinia.use(() => {});\napp.use(pinia);\n";
    mutate(files);
    for (const [p, body] of Object.entries(files)) writeFileSync(join(src, p), body);
    return src;
  };
  const cases = [
    ['missing-id', 'store-id', (f) => { delete f['stores/stats.js']; }],
    ['vuex-import', 'no-vuex', (f) => { f['stores/auth-storage.js'] += "import Vuex from 'vuex';\n"; }],
    ['object-state', 'factory-state', (f) => { f['stores/stats.js'] = f['stores/stats.js'].replace('state: () => ({ a: 1 })', 'state: { a: 1 }'); }],
    ['mutations-key', 'no-mutations', (f) => { f['stores/stats.js'] = f['stores/stats.js'].replace('actions:', 'mutations: {},\n  actions:'); }],
    ['top-level-call', 'top-level-store-call', (f) => { f['stores/stats.js'] += 'const s = useAuthStore();\n'; }],
    ['boot-order', 'boot-order', (f) => { f['main.js'] = 'app.use(pinia);\npinia.use(() => {});\n'; }],
  ];
  let bad = 0;
  try {
    for (const [name, rule, mutate] of cases) {
      const failures = check(build(name, mutate));
      if (failures.some((m) => m.startsWith(rule + ':'))) console.log('selftest RED caught: ' + name + ' -> ' + rule);
      else { console.log('FAIL selftest: RED fixture not caught: ' + name); bad += 1; }
    }
    const clean = check(build('clean', () => {}));
    if (clean.length === 0) console.log('selftest clean fixture passes');
    else { console.log('FAIL selftest: clean fixture rejected: ' + clean.join('; ')); bad += 1; }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
  return bad === 0 ? 0 : 1;
}

if (process.argv.includes('--selftest')) {
  process.exit(selftest());
}

const SRC = fileURLToPath(new URL('../../src', import.meta.url));
const failures = check(SRC);
if (failures.length) {
  failures.forEach((m) => console.log('FAIL ' + m));
  process.exit(1);
}
console.log('OK: stores contract (' + REQUIRED_IDS.length + ' ids, no vuex import, factory state, no mutations, no top-level store call)');
