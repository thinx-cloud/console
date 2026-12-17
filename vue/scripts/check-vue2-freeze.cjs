#!/usr/bin/env node
'use strict';

/*
 * Vue 2 security-only freeze guard (CLEAN-03): every commit that touches the frozen
 * Vue 2 tree after the `vue2-frozen` tag must carry a `Vue2-Freeze:` trailer naming
 * why the freeze was broken. The Vue 3 rewrite tree (vue/next) is out of scope.
 *
 * It reads, from the repo root (resolved itself, so it is cwd-independent):
 *   git log -z --format=%H%x1f%B vue2-frozen..HEAD -- vue ':!vue/next'
 * and fails (exit 1) on any in-scope commit whose body lacks a line matching
 *   Vue2-Freeze: security|rollback|parity-fix <reason>
 *
 * Usage:
 *   node scripts/check-vue2-freeze.cjs            check vue2-frozen..HEAD (non-strict)
 *   node scripts/check-vue2-freeze.cjs --strict   same, but an unresolvable tag is fatal
 *   node scripts/check-vue2-freeze.cjs --selftest  prove the gate goes red then green
 *
 * Tag handling: if `vue2-frozen` is unresolvable (not created yet) the guard warns and
 * exits 0 — so the test:unit chain passes before the tag exists — UNLESS --strict is set
 * (the pre-push hook), where a missing tag is exit 1.
 *
 * Exit codes: 0 clean / out of scope / tag-not-yet-present (non-strict); 1 a missing
 * trailer (or an unresolvable tag under --strict); 2 usage or git error.
 * Output: one `<sha> <subject>` line per violating commit and a one-line verdict.
 * Never commit bodies beyond the first line, never diffs.
 */

const cp = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const USAGE = 'usage: check-vue2-freeze [--strict] | --selftest';
const TAG = 'vue2-frozen';
const TRAILER_RE = /^Vue2-Freeze:[ \t]*(security|rollback|parity-fix)\b[ \t]+(\S.*?)[ \t]*$/m;

// ---------------------------------------------------------------------------
// git helpers (every call is cwd-pinned so the selftest can target a tmp repo)
// ---------------------------------------------------------------------------

function git(cwd, args) {
  return cp.execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function repoRoot() {
  try {
    return git(process.cwd(), ['rev-parse', '--show-toplevel']).trim();
  } catch (error) {
    return null;
  }
}

function tagResolves(cwd) {
  try {
    git(cwd, ['rev-parse', '--verify', '--quiet', `${TAG}^{commit}`]);
    return true;
  } catch (error) {
    return false;
  }
}

// Resolve the current branch's upstream tracking ref (e.g. origin/main), or null
// when there is none (detached HEAD, no tracking branch, a CI checkout). It lets
// the guard gate only what THIS push would add, never already-published history.
function upstreamRef(cwd) {
  try {
    return git(cwd, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{upstream}']).trim() || null;
  } catch (error) {
    return null;
  }
}

// Parse `git log -z --format=%H%x1f%B <range> [--not <excludeRef>] -- vue ':!vue/next'`
// into [{ sha, subject, body }]. -z terminates each commit record with NUL; the
// 0x1f unit separator splits the sha from the (possibly multi-line) body.
//
// excludeRef (the upstream, when there is one) drops commits already reachable from
// it: a Vue 2 commit that is already upstream was gated when it was first pushed, and
// must not re-block every later push of a branch that merely contains it — e.g. a
// Dependabot bump landed on origin/main via a GitHub merge (which never runs this
// local hook) would otherwise fail every subsequent `git push origin main` forever.
function inScopeCommits(cwd, range, excludeRef) {
  const args = ['log', '-z', '--format=%H%x1f%B', range];
  if (excludeRef) args.push('--not', excludeRef);
  args.push('--', 'vue', ':!vue/next');
  const out = git(cwd, args);
  const commits = [];
  for (const record of out.split('\u0000')) {
    if (!record) continue;
    const sep = record.indexOf('\u001f');
    if (sep === -1) continue;
    const sha = record.slice(0, sep).trim();
    const body = record.slice(sep + 1);
    if (!sha) continue;
    commits.push({ sha, subject: body.split('\n')[0].trim(), body });
  }
  return commits;
}

function hasFreezeTrailer(body) {
  return TRAILER_RE.test(body);
}

// ---------------------------------------------------------------------------
// core
// ---------------------------------------------------------------------------

function run(argv, emit, cwdOverride) {
  const strict = argv.includes('--strict');
  const cwd = cwdOverride || repoRoot();
  if (!cwd) {
    // No git repo at all — e.g. the CI image runs the test:unit chain on a
    // copy of the tree with .git stripped. The freeze is not checkable here,
    // so treat it like an unresolvable tag: warn + exit 0 non-strict, fatal
    // only under --strict (which only ever runs from a real repo, pre-push).
    if (strict) {
      emit('FAIL: not inside a git repository and --strict is set');
      return 1;
    }
    emit('warning: not inside a git repository — freeze not checkable here (exit 0, non-strict)');
    return 0;
  }

  if (!tagResolves(cwd)) {
    if (strict) {
      emit(`FAIL: tag ${TAG} is unresolvable and --strict is set`);
      return 1;
    }
    emit(`warning: tag ${TAG} not present yet — freeze not yet in force (exit 0, non-strict)`);
    return 0;
  }

  const upstream = upstreamRef(cwd);
  let commits;
  try {
    commits = inScopeCommits(cwd, `${TAG}..HEAD`, upstream);
  } catch (error) {
    emit(`error: git log failed: ${String(error.message || error).split('\n')[0]}`);
    return 2;
  }

  const violations = commits.filter((c) => !hasFreezeTrailer(c.body));
  if (violations.length > 0) {
    violations.forEach((c) => emit(`${c.sha.slice(0, 10)} ${c.subject}`));
    emit(`FAIL: ${violations.length} in-scope commit(s) since ${TAG} lack a Vue2-Freeze: security|rollback|parity-fix <reason> trailer`);
    return 1;
  }
  const scope = upstream ? ` (new since ${upstream}; already-pushed commits excluded)` : '';
  emit(`OK: ${commits.length} in-scope commit(s) since ${TAG}${scope}, all trailered`);
  return 0;
}

// ---------------------------------------------------------------------------
// selftest — a disposable git repo proves the red (no trailer) and green
// (trailer) cases, plus out-of-scope and tag-handling behaviour.
// ---------------------------------------------------------------------------

function selftest() {
  let passed = 0;
  const failures = [];
  const check = (name, condition, detail) => {
    if (condition) passed += 1;
    else failures.push(detail ? `${name} (${detail})` : name);
  };
  const exec = (argv, cwd) => {
    const lines = [];
    const code = run(argv, (l) => lines.push(String(l)), cwd);
    return { code, lines };
  };

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vue2-freeze-selftest-'));
  try {
    const G = (...args) => git(tmp, args);
    G('init', '-q');
    G('config', 'user.email', 'selftest@example.com');
    G('config', 'user.name', 'selftest');
    G('config', 'commit.gpgsign', 'false');
    const writeCommit = (relPath, content, message) => {
      const full = path.join(tmp, relPath);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, content);
      G('add', '-A');
      G('commit', '-q', '-m', message);
    };

    // Baseline commit, then the freeze tag on it.
    writeCommit('vue/src/app.js', 'var a=1;\n', 'feat(base): seed vue tree');
    G('tag', '-a', TAG, '-m', 'freeze baseline');

    // Before any post-tag commit: clean.
    let r = exec([], tmp);
    check('clean at tag passes', r.code === 0, `code=${r.code} ${r.lines.join('|')}`);

    // RED: an in-scope commit without a trailer must fail.
    writeCommit('vue/src/app.js', 'var a=2;\n', 'fix(app): tweak without a freeze trailer');
    r = exec([], tmp);
    check('RED: untrailered in-scope commit exits 1', r.code === 1, `code=${r.code} ${r.lines.join('|')}`);
    check('RED: names the offending sha/subject', r.lines.some((l) => /tweak without a freeze trailer/.test(l)), r.lines.join('|'));

    // GREEN: amend the same commit to carry a valid trailer.
    G('commit', '-q', '--amend', '-m', 'fix(app): tweak with freeze trailer\n\nVue2-Freeze: security patch an XSS sink');
    r = exec([], tmp);
    check('GREEN: trailered in-scope commit exits 0', r.code === 0, `code=${r.code} ${r.lines.join('|')}`);

    // Each trailer type is accepted; a missing/invalid reason or type is not.
    check('accepts security trailer', hasFreezeTrailer('x\n\nVue2-Freeze: security did a thing'));
    check('accepts rollback trailer', hasFreezeTrailer('x\n\nVue2-Freeze: rollback revert a thing'));
    check('accepts parity-fix trailer', hasFreezeTrailer('x\n\nVue2-Freeze: parity-fix match legacy'));
    check('rejects unknown type', !hasFreezeTrailer('x\n\nVue2-Freeze: feature add a thing'));
    check('rejects missing reason', !hasFreezeTrailer('x\n\nVue2-Freeze: security'));

    // OUT OF SCOPE: a vue/next-only commit never fails even without a trailer.
    writeCommit('vue/next/src/main.ts', 'export const x = 1;\n', 'feat(next): vue3 work, no trailer');
    r = exec([], tmp);
    check('out-of-scope vue/next commit does not fail', r.code === 0, `code=${r.code} ${r.lines.join('|')}`);

    // UPSTREAM EXCLUSION: a commit already on @{upstream} is history that was gated
    // when it was first pushed; it must not re-block later pushes. Only commits new
    // to this push (not reachable from the upstream) are checked. A separate repo with
    // a tracking branch isolates this from the cases above.
    const up = fs.mkdtempSync(path.join(tmp, 'upstream-'));
    const GU = (...args) => git(up, args);
    GU('init', '-q');
    GU('config', 'user.email', 'selftest@example.com');
    GU('config', 'user.name', 'selftest');
    GU('config', 'commit.gpgsign', 'false');
    const writeCommitUp = (relPath, content, message) => {
      const full = path.join(up, relPath);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, content);
      GU('add', '-A');
      GU('commit', '-q', '-m', message);
    };
    writeCommitUp('vue/src/app.js', 'var a=1;\n', 'feat(base): seed vue tree');
    GU('tag', '-a', TAG, '-m', 'freeze baseline');
    // A published, untrailered in-scope commit, parked on a tracked branch.
    writeCommitUp('vue/src/app.js', 'var a=2;\n', 'build(deps): published bump, no trailer');
    GU('branch', 'published');
    GU('branch', '--set-upstream-to=published');
    // A new, untrailered in-scope commit on top: this is what the push would add.
    writeCommitUp('vue/src/app.js', 'var a=3;\n', 'fix(app): new untrailered change');
    r = exec([], up);
    check('upstream: new untrailered commit is flagged', r.code === 1 && r.lines.some((l) => /new untrailered change/.test(l)), `code=${r.code} ${r.lines.join('|')}`);
    check('upstream: already-published commit is not re-flagged', !r.lines.some((l) => /published bump, no trailer/.test(l)), r.lines.join('|'));
    // GREEN once the new commit carries a trailer.
    GU('commit', '-q', '--amend', '-m', 'fix(app): new change with trailer\n\nVue2-Freeze: security patch a sink');
    r = exec([], up);
    check('upstream: trailered new commit exits 0', r.code === 0, `code=${r.code} ${r.lines.join('|')}`);

    // TAG HANDLING: a repo with no tag warns + exits 0 non-strict, fails under --strict.
    const bare = fs.mkdtempSync(path.join(tmp, 'notag-'));
    const GB = (...args) => git(bare, args);
    GB('init', '-q');
    GB('config', 'user.email', 'selftest@example.com');
    GB('config', 'user.name', 'selftest');
    GB('config', 'commit.gpgsign', 'false');
    fs.mkdirSync(path.join(bare, 'vue', 'src'), { recursive: true });
    fs.writeFileSync(path.join(bare, 'vue', 'src', 'x.js'), '1\n');
    GB('add', '-A');
    GB('commit', '-q', '-m', 'feat: seed');
    r = exec([], bare);
    check('no tag, non-strict warns + exits 0', r.code === 0, `code=${r.code} ${r.lines.join('|')}`);
    check('no tag warning is emitted', r.lines.some((l) => /not present yet/.test(l)), r.lines.join('|'));
    r = exec(['--strict'], bare);
    check('no tag, --strict exits 1', r.code === 1, `code=${r.code} ${r.lines.join('|')}`);

    // NO GIT REPO (the CI image copies the tree without .git): with no cwd
    // override repoRoot() returns null. Non-strict must warn + exit 0 so the
    // test:unit chain passes in the container; --strict is fatal.
    // Must live OUTSIDE tmp (which is a git repo) or repoRoot() walks up into it.
    const nogit = fs.mkdtempSync(path.join(os.tmpdir(), 'vue2-freeze-nogit-'));
    const savedCwd = process.cwd();
    try {
      process.chdir(nogit);
      r = exec([]); // no cwdOverride -> exercises repoRoot() === null
      check('no git repo, non-strict warns + exits 0', r.code === 0, `code=${r.code} ${r.lines.join('|')}`);
      check('no git repo warning is emitted', r.lines.some((l) => /not inside a git repository/.test(l)), r.lines.join('|'));
      r = exec(['--strict']);
      check('no git repo, --strict exits 1', r.code === 1, `code=${r.code} ${r.lines.join('|')}`);
    } finally {
      process.chdir(savedCwd);
      fs.rmSync(nogit, { recursive: true, force: true });
    }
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
    console.log(`selftest error: ${String(error.message || error).split('\n')[0]}`);
    process.exitCode = 1;
  }
} else {
  const argv = process.argv.slice(2);
  const unknown = argv.find((a) => a !== '--strict');
  if (unknown) {
    console.log(`usage error: unknown argument ${unknown}`);
    console.log(USAGE);
    process.exitCode = 2;
  } else {
    process.exitCode = run(argv, (line) => console.log(line));
  }
}
