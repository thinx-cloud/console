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
//
// It derives the expected values with build-env.cjs from the same process.env the
// build ran with, so run it in the same RUN/environment as the build.
//
// Usage: node tests/contract/dist-contract.cjs [--dist <dir>]
// Exit: 0 clean, 1 failure, 2 usage. Output names the failed assertion, never source text.

const fs = require('fs');
const path = require('path');
const { deriveBuildEnv } = require('../../build-env.cjs');

const NEXT_ROOT = path.resolve(__dirname, '..', '..');

function parseArgs(argv) {
  let dist = path.join(NEXT_ROOT, 'dist');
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

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args) {
    process.stderr.write('usage: node tests/contract/dist-contract.cjs [--dist <dir>]\n');
    return 2;
  }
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
