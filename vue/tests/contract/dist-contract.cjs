'use strict';
// Dist contract gate for the Vue 3 build (TOOL-03, TOOL-04, T-02-01, T-02-02).
//
// Scans dist/ after `vite build` and asserts:
//   1. the production-mode marker is present and the dev marker absent
//      (import.meta.env.PROD folded to true even under ENV NODE_ENV=development)
//   2. no build-time environment-object access and no surviving import.meta.env
//   3. the derived VUE_APP_BUILD_HASH / YEAR / ENVIRONMENT appear as literals
//   4. the hash is 7 hex characters unless it is 'dev'
//   5. index.html has exactly one external module <script>, an empty body and no nomodule
//   6. index.html pulls scripts, modulepreloads and stylesheets ONLY from same-origin URLs
//      (SEC-01 / D-03b: everything is bundled, so the entry document needs no new CSP origin)
//
// It derives the expected values with build-env.cjs from the same process.env the
// build ran with, so run it in the same RUN/environment as the build.
//
// Usage: node tests/contract/dist-contract.cjs [--dist <dir>]
//        node tests/contract/dist-contract.cjs --selftest   (assertion 6 against synthetic HTML, no dist needed)
// Exit: 0 clean, 1 failure, 2 usage. Output names the failed assertion, never source text.

const fs = require('fs');
const path = require('path');
const { deriveBuildEnv } = require('../../build-env.cjs');

const NEXT_ROOT = path.resolve(__dirname, '..', '..');

function parseArgs(argv) {
  let dist = path.join(NEXT_ROOT, 'dist');
  if (argv.length === 1 && argv[0] === '--selftest') return { selftest: true };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--dist' && argv[i + 1]) {
      dist = path.resolve(argv[i + 1]);
      i += 1;
    } else {
      return null;
    }
  }
  return { dist };
}

function walk(dir, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

// The oxc minifier emits backtick string literals, so accept all three quotes.
const hasLiteral = (text, value) => ['"', "'", '`'].some((q) => text.includes(q + value + q));

// A URL is same-origin here when it is root-relative ("/assets/x.js") or relative ("assets/x.js"):
// it carries no scheme and is not protocol-relative ("//host/x.js", or the "\\host" browsers treat
// the same way). Anything else (https://, http://, data:, blob:, javascript:) is cross-origin or not
// a fetchable same-origin asset. Whitespace and control characters are stripped first, as a URL
// parser does, so "ht\ntps://" cannot slip through.
function isSameOriginUrl(raw) {
  const url = String(raw).replace(/[\u0000-\u0020]/g, '');
  if (url === '') return false;
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return false;
  if (/^[\\/]{2}/.test(url)) return false;
  return true;
}

// The attribute value of one HTML start tag, or null. Quoted or bare.
function attrOf(tag, name) {
  const m = tag.match(new RegExp('\\b' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s"\'>]+))', 'i'));
  return m ? (m[1] !== undefined ? m[1] : m[2] !== undefined ? m[2] : m[3]) : null;
}

// Failures for the entry document: every <script src>, <link rel=modulepreload|stylesheet href> and
// a <base href> (which would re-point every relative URL) must stay same-origin. Only the host of an
// offending URL is reported, never its path or query. Scoped to index.html on purpose: minified
// vendor JS is full of origin-looking strings and is not scanned.
function entryOriginFailures(html) {
  const out = [];
  const report = (kind, url) => {
    const host = (String(url).match(/^\s*(?:[a-z][a-z0-9+.-]*:)?[\\/]{0,2}([^\\/?#\s]*)/i) || [])[1] || 'unknown';
    out.push('index.html ' + kind + ' references a non-same-origin URL (host ' + host + ')');
  };
  (html.match(/<script\b[^>]*>/gi) || []).forEach((tag) => {
    const src = attrOf(tag, 'src');
    if (src !== null && !isSameOriginUrl(src)) report('<script src>', src);
  });
  (html.match(/<link\b[^>]*>/gi) || []).forEach((tag) => {
    const rels = String(attrOf(tag, 'rel') || '').toLowerCase().split(/\s+/);
    const kind = ['modulepreload', 'stylesheet'].find((r) => rels.includes(r));
    if (!kind) return;
    const href = attrOf(tag, 'href');
    if (href === null || !isSameOriginUrl(href)) report('<link rel=' + kind + '>', href === null ? '' : href);
  });
  (html.match(/<base\b[^>]*>/gi) || []).forEach((tag) => {
    const href = attrOf(tag, 'href');
    if (href !== null && !isSameOriginUrl(href)) report('<base href>', href);
  });
  return out;
}

// Assertion 6 proven against synthetic entry documents: a third-party script, modulepreload,
// stylesheet or <base> must fail; same-origin and out-of-scope (icon) references must not.
function selftest() {
  const doc = (head) => '<!DOCTYPE html><html><head>' + head + '</head><body><div id="app"></div></body></html>';
  const own = '<script type="module" crossorigin src="/assets/a.js"></script>'
    + '<link rel="modulepreload" crossorigin href="/assets/b.js">'
    + '<link rel="stylesheet" crossorigin href="/assets/c.css">';
  const cases = [
    ['same-origin root-relative entry', own, 0],
    ['relative script src', own.replace('"/assets/a.js"', '"assets/a.js"'), 0],
    ['third-party icon link is out of scope', own + '<link rel="icon" href="https://example.test/f.ico">', 0],
    ['third-party script src', own.replace('"/assets/a.js"', '"https://cdnjs.cloudflare.com/x.js"'), 1],
    ['protocol-relative modulepreload', own.replace('"/assets/b.js"', '"//cdn.example.test/b.js"'), 1],
    ['third-party stylesheet', own.replace('"/assets/c.css"', '"https://fonts.googleapis.com/css?family=X"'), 1],
    ['scheme split by a newline', own.replace('"/assets/c.css"', '"ht\ntps://evil.example.test/c.css"'), 1],
    ['single-quoted and bare attributes', "<script type=module src=https://evil.example.test/x.js></script><link rel='stylesheet' href='https://evil.example.test/y.css'>", 2],
    ['absolute <base href>', own + '<base href="https://evil.example.test/">', 1],
    ['stylesheet without href', own + '<link rel="stylesheet">', 1],
  ];
  let bad = 0;
  cases.forEach(([name, head, expected]) => {
    const got = entryOriginFailures(doc(head)).length;
    if (got !== expected) {
      bad += 1;
      process.stderr.write('FAIL selftest "' + name + '": expected ' + expected + ' failure(s), got ' + got + '\n');
    }
  });
  if (bad > 0) return 1;
  process.stdout.write('dist-contract selftest OK: ' + cases.length + ' entry-origin cases\n');
  return 0;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args) {
    process.stderr.write('usage: node tests/contract/dist-contract.cjs [--dist <dir> | --selftest]\n');
    return 2;
  }
  if (args.selftest) return selftest();
  if (!fs.existsSync(args.dist) || !fs.statSync(args.dist).isDirectory()) {
    process.stderr.write('FAIL dist directory missing: run the build first\n');
    return 1;
  }

  const files = walk(args.dist, []);
  const jsFiles = files.filter((f) => /\.m?js$/.test(f));
  const all = jsFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  const failures = [];
  const fail = (what) => failures.push(what);

  if (jsFiles.length === 0) fail('no .js files in dist');

  // 1. production-mode marker
  if (!all.includes('thx-mode:prod')) fail('production-mode marker thx-mode:prod missing (PROD is not true in the dist)');
  if (all.includes('thx-mode:dev')) fail('development-mode marker thx-mode:dev present (build ran in development mode)');

  // 2. no environment-object access, no surviving import.meta.env
  if (/\bprocess\.env\b/.test(all)) fail('process.env survives in the dist');
  if (/import\.meta\.env/.test(all)) fail('import.meta.env survives in the dist');

  // 3 + 4. derived values rendered into the bundle
  const expected = deriveBuildEnv(process.env);
  ['VUE_APP_BUILD_HASH', 'VUE_APP_BUILD_YEAR', 'VUE_APP_ENVIRONMENT'].forEach((key) => {
    if (!hasLiteral(all, expected[key])) fail(key + ' value not found as a literal in the dist');
  });
  if (!/^[0-9a-f]{7}$/.test(expected.VUE_APP_BUILD_HASH) && expected.VUE_APP_BUILD_HASH !== 'dev') {
    fail('build hash is neither 7 hex characters nor dev');
  }

  // 5. index.html script discipline
  const htmlPath = path.join(args.dist, 'index.html');
  if (!fs.existsSync(htmlPath)) {
    fail('dist/index.html missing');
  } else {
    const html = fs.readFileSync(htmlPath, 'utf8');
    const scripts = html.match(/<script\b[^>]*>[\s\S]*?<\/script>/gi) || [];
    if (scripts.length !== 1) fail('index.html has ' + scripts.length + ' <script> elements, expected exactly 1');
    scripts.forEach((s) => {
      const open = s.match(/^<script\b[^>]*>/i)[0];
      const body = s.slice(open.length, s.length - '</script>'.length);
      if (!/\btype\s*=\s*["']module["']/i.test(open)) fail('index.html script is not type=module');
      if (!/\bsrc\s*=\s*["'][^"']+["']/i.test(open)) fail('index.html script has no external src');
      if (body.trim() !== '') fail('index.html script has an inline body');
      if (/\bnomodule\b/i.test(open)) fail('index.html script carries nomodule');
    });
    if (/\bnomodule\b/i.test(html)) fail('index.html contains nomodule');

    // 6. entry document references only same-origin scripts, modulepreloads and stylesheets
    entryOriginFailures(html).forEach(fail);
  }

  if (failures.length > 0) {
    failures.forEach((f) => process.stderr.write('FAIL ' + f + '\n'));
    return 1;
  }
  process.stdout.write('dist-contract OK: ' + jsFiles.length + ' js files, hash=' + expected.VUE_APP_BUILD_HASH
    + ' env=' + expected.VUE_APP_ENVIRONMENT + ' year=' + expected.VUE_APP_BUILD_YEAR + '\n');
  return 0;
}

process.exit(main());
