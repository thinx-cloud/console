'use strict';
// Unit tests for build-env.cjs (TOOL-03), plain Node assert, no framework.
//
// Exercises deriveBuildEnv directly with an injected git function and clock.
// (The former Part 2 parity oracle executed the frozen vue/vue.config.js and compared its
// hash/year/environment with deriveBuildEnv. It was removed at Vue 2 retirement, 08-04:
// there is no Vue 2 build left to be at parity with.)
//
// Exit 0 on a full pass, non-zero on the first mismatch.

const assert = require('assert');
const { deriveBuildEnv } = require('../../build-env.cjs');

let passed = 0;
let total = 0;
function check(label, fn) {
  total += 1;
  try {
    fn();
  } catch (e) {
    process.stderr.write('not ok - ' + label + '\n' + e.message + '\n');
    process.exit(1);
  }
  passed += 1;
  process.stdout.write('ok - ' + label + '\n');
}

const noGit = () => { throw new Error('not a git repository'); };
const gitNever = () => { throw new Error('git must not be called'); };
const gitHash = () => 'cafe123abcdef';
const clock = (iso) => () => new Date(iso);

// --- Part 1: deriveBuildEnv ---------------------------------------------------------

check('env hash wins and is cut to 7 characters', () => {
  const r = deriveBuildEnv({ VUE_APP_BUILD_HASH: '0123456789abcdef', CIRCLE_SHA1: 'ffffffffff' }, { gitShortHash: gitHash });
  assert.strictEqual(r.VUE_APP_BUILD_HASH, '0123456');
});

check('CIRCLE_SHA1 is used when VUE_APP_BUILD_HASH is empty', () => {
  const r = deriveBuildEnv({ VUE_APP_BUILD_HASH: '', CIRCLE_SHA1: 'fedcba9876543210' }, { gitShortHash: gitHash });
  assert.strictEqual(r.VUE_APP_BUILD_HASH, 'fedcba9');
});

check('injected git hash is the third choice', () => {
  const r = deriveBuildEnv({}, { gitShortHash: gitHash });
  assert.strictEqual(r.VUE_APP_BUILD_HASH, 'cafe123');
});

check('no git falls back to dev', () => {
  const r = deriveBuildEnv({}, { gitShortHash: noGit });
  assert.strictEqual(r.VUE_APP_BUILD_HASH, 'dev');
});

check('git is never called when an env hash exists', () => {
  assert.strictEqual(deriveBuildEnv({ VUE_APP_BUILD_HASH: 'a1b2c3d' }, { gitShortHash: gitNever }).VUE_APP_BUILD_HASH, 'a1b2c3d');
  assert.strictEqual(deriveBuildEnv({ CIRCLE_SHA1: 'a1b2c3d4e5' }, { gitShortHash: gitNever }).VUE_APP_BUILD_HASH, 'a1b2c3d');
});

check('only the exact string production maps to production', () => {
  assert.strictEqual(deriveBuildEnv({ ENVIRONMENT: 'production' }, { gitShortHash: noGit }).VUE_APP_ENVIRONMENT, 'production');
});

check('Production, PRODUCTION, " production", prod, staging, empty and undefined map to development', () => {
  ['Production', 'PRODUCTION', ' production', 'prod', 'staging', '', undefined].forEach((v) => {
    const r = deriveBuildEnv({ ENVIRONMENT: v }, { gitShortHash: noGit });
    assert.strictEqual(r.VUE_APP_ENVIRONMENT, 'development', 'ENVIRONMENT=' + JSON.stringify(v));
  });
});

check('a preset VUE_APP_ENVIRONMENT is kept', () => {
  const r = deriveBuildEnv({ VUE_APP_ENVIRONMENT: 'staging', ENVIRONMENT: 'production' }, { gitShortHash: noGit });
  assert.strictEqual(r.VUE_APP_ENVIRONMENT, 'staging');
});

check('the year is the UTC year of the injected clock (boundary)', () => {
  // 2030-12-31T23:30:00-05:00 is 2031-01-01T04:30:00Z.
  const r = deriveBuildEnv({}, { gitShortHash: noGit, now: clock('2030-12-31T23:30:00-05:00') });
  assert.strictEqual(r.VUE_APP_BUILD_YEAR, '2031');
  const r2 = deriveBuildEnv({}, { gitShortHash: noGit, now: clock('2030-12-31T23:30:00Z') });
  assert.strictEqual(r2.VUE_APP_BUILD_YEAR, '2030');
});

check('a preset VUE_APP_BUILD_YEAR is kept', () => {
  const r = deriveBuildEnv({ VUE_APP_BUILD_YEAR: '2031' }, { gitShortHash: noGit, now: clock('2026-01-01T00:00:00Z') });
  assert.strictEqual(r.VUE_APP_BUILD_YEAR, '2031');
});

check('the input env object is not mutated', () => {
  const env = { VUE_APP_BUILD_HASH: '0123456789', ENVIRONMENT: 'production' };
  const snapshot = JSON.stringify(env);
  deriveBuildEnv(env, { gitShortHash: noGit });
  assert.strictEqual(JSON.stringify(env), snapshot);
});

check('only the three derived keys are returned', () => {
  const r = deriveBuildEnv({ SECRET_TOKEN: 'x', ROLLBAR_ACCESS_TOKEN: 'y' }, { gitShortHash: noGit });
  assert.deepStrictEqual(Object.keys(r).sort(), ['VUE_APP_BUILD_HASH', 'VUE_APP_BUILD_YEAR', 'VUE_APP_ENVIRONMENT']);
});

process.stdout.write(passed + '/' + total + ' build-env cases passed\n');
