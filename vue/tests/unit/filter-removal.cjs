// CLEAN-02 guard: Vue 2 template filters are gone (Vue 3 has no `{{ x | filter }}`), replaced by
// methods with the same bodies, so every date renders the same text as before the port.
//
// Checks (a) no .vue file under src/ uses a filter (neither the pipe syntax in a template nor a
// `filters:` option) and (b) each replacement method gives '—' for an empty value and the exact
// string the old filter produced for a fixed ISO date.
//
// Plain node, offline, no browser: npm run test:unit

const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');
const compiler = require('vue-template-compiler');

const SRC = path.join(__dirname, '..', '..', 'src');

let failures = 0;
function check(name, fn) {
  try { fn(); console.log('ok   ' + name); } catch (err) { failures++; console.log('FAIL ' + name + ' (' + String(err && err.message).split('\n')[0] + ')'); }
}

function vueFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...vueFiles(full));
    else if (entry.name.endsWith('.vue')) out.push(full);
  }
  return out;
}

// ------------------------------------------------------------- no filters anywhere

check('no template under src/ uses a filter (compiled render has no _f call)', () => {
  const offenders = [];
  for (const file of vueFiles(SRC)) {
    const sfc = compiler.parseComponent(fs.readFileSync(file, 'utf8'));
    if (!sfc.template || !sfc.template.content) continue;
    const compiled = compiler.compile(sfc.template.content);
    // Filters compile to `_f("name")(value)` in the render function.
    const hits = (compiled.render.match(/_f\("[^"]+"\)/g) || []);
    if (hits.length) offenders.push(path.relative(SRC, file) + ' ' + hits.join(','));
  }
  assert.deepEqual(offenders, [], 'filter usage left: ' + offenders.join('; '));
});

check('no .vue script under src/ declares a filters option', () => {
  const offenders = vueFiles(SRC).filter((file) => {
    const sfc = compiler.parseComponent(fs.readFileSync(file, 'utf8'));
    return sfc.script && /^\s*filters\s*:\s*\{/m.test(sfc.script.content);
  }).map((f) => path.relative(SRC, f));
  assert.deepEqual(offenders, [], 'filters: option left in ' + offenders.join(', '));
});

// ------------------------------------------------------------- method bodies

// Pull `name(val) { ... }` out of the component's `methods: {` block (balanced braces) and
// evaluate it with a stubbed moment.
const momentStub = (val) => ({ fromNow: () => 'FROMNOW(' + val + ')' });
function methodFrom(rel, name) {
  const sfc = compiler.parseComponent(fs.readFileSync(path.join(SRC, rel), 'utf8'));
  const script = sfc.script.content;
  const m = script.match(/^  methods\s*:\s*\{/m);
  assert(m, rel + ' has no methods block');
  const block = script.slice(m.index);
  const start = block.search(new RegExp('^    ' + name + '\\(val\\)\\s*\\{', 'm'));
  assert(start >= 0, rel + ' has no method ' + name + '(val) in methods');
  const open = block.indexOf('{', start);
  let depth = 0, i = open;
  for (; i < block.length; i++) {
    if (block[i] === '{') depth++;
    else if (block[i] === '}' && --depth === 0) break;
  }
  const body = block.slice(open + 1, i);
  return new Function('moment', 'return function (val) {' + body + '};')(momentStub);
}

const ISO = '2026-03-15T10:20:30.000Z';
const EMPTY = ['', null, undefined, 0];

check('fromNow (Devices, DeviceDetail): empty gives the dash, a date goes through moment().fromNow()', () => {
  for (const rel of ['pages/Devices/Devices.vue', 'pages/Devices/DeviceDetail.vue']) {
    const fn = methodFrom(rel, 'fromNow');
    for (const e of EMPTY) assert.equal(fn(e), '—', rel + ' empty ' + String(e));
    assert.equal(fn(ISO), 'FROMNOW(' + ISO + ')', rel);
  }
});

check('formatDate (History): empty gives the dash, a date gives toLocaleString()', () => {
  const fn = methodFrom('pages/History/History.vue', 'formatDate');
  for (const e of EMPTY) assert.equal(fn(e), '—', 'empty ' + String(e));
  assert.equal(fn(ISO), new Date(ISO).toLocaleString());
});

check('shortDate (Visits): empty gives the dash, a date gives the short toLocaleString()', () => {
  const fn = methodFrom('pages/Visits/Visits.vue', 'shortDate');
  for (const e of EMPTY) assert.equal(fn(e), '—', 'empty ' + String(e));
  assert.equal(fn(ISO), new Date(ISO).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }));
});

check('call sites use the method form', () => {
  const expect = [
    ['pages/Devices/Devices.vue', /\{\{\s*fromNow\(device\.lastupdate\)\s*\}\}/g, 2],
    ['pages/Devices/DeviceDetail.vue', /\{\{\s*fromNow\((device\.lastupdate|build\.date)\)\s*\}\}/g, 2],
    ['pages/History/History.vue', /\{\{\s*formatDate\(item\.date\)\s*\}\}/g, 2],
    ['pages/Visits/Visits.vue', /\{\{\s*shortDate\(item\.date\)\s*\}\}/g, 2],
  ];
  for (const [rel, re, n] of expect) {
    const text = fs.readFileSync(path.join(SRC, rel), 'utf8');
    assert.equal((text.match(re) || []).length, n, rel + ' call sites');
  }
});

if (failures) {
  console.log(failures + ' check(s) failed');
  process.exit(1);
}
console.log('filter-removal: all ok');
