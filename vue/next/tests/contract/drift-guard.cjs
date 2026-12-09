#!/usr/bin/env node
'use strict';

/*
 * AUTH-01 drift-guard (D3-03, T-03-01): the framework-agnostic core copied into vue/next/src
 * must stay byte-identical to the frozen Vue 2 tree under vue/src.
 *
 * There is NO normalizer. 03-RESEARCH F2 proved the copied core has no env-object reads, so
 * the guard is strict bytes plus a fail-closed tripwire that keeps that premise from rotting.
 * If a guarded file ever needs an env value, inject it (as Api does with its `hostname`
 * constructor argument); do not teach this guard to normalise.
 *
 * Checks (each contributes to the exit code):
 *   1 byte-identical     every manifest pair is equal under Buffer.compare; the report names
 *                        the destination and the first differing byte offset, never contents
 *   2 completeness       every file in vue/src/utils and vue/src/core is a manifest source or a
 *                        recorded exemption, so a NEW Vue 2 util forces a decision
 *   3 env tripwire       no guarded destination matches process.env / import.meta.env
 *   4 destination exists a deleted copy is a failure, not a pass
 *
 * Runs in `yarn test:unit` only. The Docker build-vue3 stage copies just next/ and has no
 * vue/src, so it must NOT run under test:contract.
 *
 * Usage:
 *   node tests/contract/drift-guard.cjs            guard the real trees
 *   node tests/contract/drift-guard.cjs --selftest seeded red, then green, in a temp dir
 *
 * Exit codes: 0 clean, 1 drift or failed self-test, 2 usage error. Node built-ins only.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

const USAGE = 'usage: drift-guard [--selftest]';

// source (relative to vue/src) -> destination (relative to vue/next/src)
const MANIFEST = [
  ['core/api.js', 'core/api.js'],
  ['config.js', 'config.js'],
  ['utils/avatar.js', 'utils/avatar.js'],
  ['utils/buildLog.js', 'utils/buildLog.js'],
  ['utils/cookies.js', 'utils/cookies.js'],
  ['utils/deviceGeo.js', 'utils/deviceGeo.js'],
  ['utils/deviceSettings.js', 'utils/deviceSettings.js'],
  ['utils/envJson.js', 'utils/envJson.js'],
  ['utils/keyNames.js', 'utils/keyNames.js'],
  ['utils/platforms.js', 'utils/platforms.js'],
  ['utils/transformerUsage.js', 'utils/transformerUsage.js'],
  ['store/auth-storage.js', 'stores/auth-storage.js'],
  ['store/logPaging.js', 'stores/logPaging.js'],
];

// Vue 2 files deliberately NOT copied, each with the reason. Keyed relative to vue/src.
const EXEMPTIONS = {
  'utils/confirmDialog.js': 'Vue-2-bound (vm.$bvModal / vm.$createElement); replaced by src/ui/*',
  'utils/confirmLeave.js': 'Vue-2-bound (vm.$bvModal / vm.$createElement); replaced by src/ui/*',
  'core/screenHelper.js': 'orphan, no importer (SPIKE-05 section e)',
};

// Directories whose full file list must be classified (manifest source or exemption).
const COMPLETENESS_DIRS = ['utils', 'core'];

const ENV_TRIPWIRE = /\bprocess\s*\.\s*env\b|import\s*\.\s*meta\s*\.\s*env\b/;

function firstDiffOffset(a, b) {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i += 1) {
    if (a[i] !== b[i]) return i;
  }
  return n; // one is a prefix of the other: they diverge at the shorter length
}

// Returns an array of { check, message } failures. Never includes file contents.
function guard(vue2Src, nextSrc) {
  const failures = [];
  const fail = (check, message) => failures.push({ check, message });

  if (!fs.existsSync(vue2Src) || !fs.statSync(vue2Src).isDirectory()) {
    fail('source-tree', `frozen Vue 2 tree not found: ${vue2Src}`);
    return { failures, checked: 0 };
  }

  let identical = 0;
  MANIFEST.forEach(([src, dest]) => {
    const srcPath = path.join(vue2Src, src);
    const destPath = path.join(nextSrc, dest);

    if (!fs.existsSync(srcPath)) {
      fail('source-exists', `${src}: frozen source missing`);
      return;
    }
    if (!fs.existsSync(destPath)) {
      fail('destination-exists', `${dest}: copy missing`);
      return;
    }
    const a = fs.readFileSync(srcPath);
    const b = fs.readFileSync(destPath);

    if (ENV_TRIPWIRE.test(b.toString('utf8'))) {
      fail('env-tripwire', `${dest}: contains an env-object read (inject it, never normalise)`);
    }
    if (Buffer.compare(a, b) !== 0) {
      fail('byte-identical', `${dest}: differs from ${src} at byte ${firstDiffOffset(a, b)}`);
      return;
    }
    identical += 1;
  });

  const classified = new Set(MANIFEST.map(([src]) => src).concat(Object.keys(EXEMPTIONS)));
  COMPLETENESS_DIRS.forEach((dir) => {
    const dirPath = path.join(vue2Src, dir);
    if (!fs.existsSync(dirPath)) {
      fail('completeness', `${dir}/: directory missing from the frozen tree`);
      return;
    }
    fs.readdirSync(dirPath, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .forEach((entry) => {
        const rel = `${dir}/${entry.name}`;
        if (!classified.has(rel)) {
          fail('completeness', `${rel}: unclassified Vue 2 file (add to MANIFEST or EXEMPTIONS with a reason)`);
        }
      });
  });

  return { failures, checked: identical };
}

function report(result) {
  if (result.failures.length === 0) {
    process.stdout.write(`drift-guard OK: ${result.checked}/${MANIFEST.length} byte-identical\n`);
    return 0;
  }
  result.failures.forEach((f) => process.stderr.write(`FAIL ${f.check}: ${f.message}\n`));
  process.stderr.write(`drift-guard FAIL: ${result.failures.length} failure(s), ${result.checked}/${MANIFEST.length} byte-identical\n`);
  return 1;
}

function writeFile(root, rel, content) {
  const full = path.join(root, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
}

// Seeded red/green: build a clean mirror in a temp dir, prove green, then seed each failure
// mode on its own and prove the guard goes red for the right check.
function selftest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'drift-guard-'));
  const v2 = path.join(tmp, 'vue-src');
  const nx = path.join(tmp, 'next-src');
  let ok = true;

  const expect = (label, cond) => {
    process.stdout.write(`${cond ? 'ok' : 'not ok'} - ${label}\n`);
    if (!cond) ok = false;
  };
  const has = (res, check) => res.failures.some((f) => f.check === check);

  try {
    MANIFEST.forEach(([src, dest]) => {
      const body = `// fixture for ${src}\nexport const marker = ${JSON.stringify(src)};\n`;
      writeFile(v2, src, body);
      writeFile(nx, dest, body);
    });
    Object.keys(EXEMPTIONS).forEach((rel) => writeFile(v2, rel, '// exempt fixture\n'));

    expect('clean mirror is green', guard(v2, nx).failures.length === 0);

    // one-byte divergence
    const target = path.join(nx, 'core/api.js');
    const original = fs.readFileSync(target);
    const tampered = Buffer.from(original);
    tampered[tampered.length - 2] ^= 0x01;
    fs.writeFileSync(target, tampered);
    const diverged = guard(v2, nx);
    expect('one-byte divergence is red (byte-identical)', has(diverged, 'byte-identical'));
    expect('divergence report names the file and offset, not contents',
      diverged.failures.some((f) => /core\/api\.js: differs from core\/api\.js at byte \d+$/.test(f.message)));
    fs.writeFileSync(target, original);
    expect('restored mirror is green again', guard(v2, nx).failures.length === 0);

    // deleted copy
    fs.unlinkSync(path.join(nx, 'utils/cookies.js'));
    expect('deleted copy is red (destination-exists)', has(guard(v2, nx), 'destination-exists'));
    writeFile(nx, 'utils/cookies.js', fs.readFileSync(path.join(v2, 'utils/cookies.js')));

    // new unclassified Vue 2 util
    writeFile(v2, 'utils/brandNew.js', '// new util\n');
    expect('new unclassified util is red (completeness)', has(guard(v2, nx), 'completeness'));
    fs.unlinkSync(path.join(v2, 'utils/brandNew.js'));

    // env tripwire: identical on both sides, so only the tripwire can catch it
    const envBody = 'export const leak = process.env.SECRET;\n';
    writeFile(v2, 'config.js', envBody);
    writeFile(nx, 'config.js', envBody);
    const tripped = guard(v2, nx);
    expect('env-object read in a guarded copy is red (env-tripwire)', has(tripped, 'env-tripwire'));
    expect('tripwire fires even though the bytes are identical', !has(tripped, 'byte-identical'));
    const metaBody = 'export const leak = import.meta.env;\n';
    writeFile(v2, 'config.js', metaBody);
    writeFile(nx, 'config.js', metaBody);
    expect('import.meta.env in a guarded copy is red (env-tripwire)', has(guard(v2, nx), 'env-tripwire'));

    // missing frozen tree
    expect('missing frozen tree is red (source-tree)', has(guard(path.join(tmp, 'nope'), nx), 'source-tree'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  process.stdout.write(ok ? 'drift-guard selftest OK\n' : 'drift-guard selftest FAIL\n');
  return ok ? 0 : 1;
}

function main(argv) {
  const args = argv.slice(2);
  if (args.length === 1 && args[0] === '--selftest') return selftest();
  if (args.length !== 0) {
    process.stderr.write(`${USAGE}\n`);
    return 2;
  }
  const nextSrc = path.resolve(__dirname, '..', '..', 'src');
  const vue2Src = path.resolve(__dirname, '..', '..', '..', 'src');
  return report(guard(vue2Src, nextSrc));
}

process.exitCode = main(process.argv);
