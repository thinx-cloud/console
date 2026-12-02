---
phase: 01-spikes-parity-oracle-dead-code-cleanup-on-vue-2
reviewed: 2026-12-02T00:00:00Z
depth: standard
files_reviewed: 3
files_reviewed_list:
  - vue/scripts/check-vue2-freeze.cjs
  - .husky/pre-push
  - vue/package.json
findings:
  critical: 0
  warning: 2
  info: 4
  total: 6
  necessity: 0
status: issues_found
---

# Phase 01: Code Review Report

**Reviewed:** 2026-12-02
**Depth:** standard
**Files Reviewed:** 3
**Status:** issues_found

## Summary

Reviewed the net-new Vue 2 security-freeze guard (`vue/scripts/check-vue2-freeze.cjs`),
its `--strict` pre-push hook, and the `test:unit` wiring in `vue/package.json`.

The mechanics are sound where it matters most: `execFileSync('git', [...])` is used with an
argument array and no shell, every argument is a compile-time constant (`TAG`, the
`vue2-frozen..HEAD` range, the pathspecs), so there is **no command-injection surface**. The
`-z` + `\x1f` record/field parsing is correct (NUL-terminated records, trailing empty record
skipped, first `\x1f` splits sha from body), CRLF bodies still match the trailer regex (the `\r`
is absorbed by `.*?`), and the "reason is only whitespace" and "unknown type" cases are correctly
rejected. The selftest restores `process.cwd()` and removes both tmp trees in `finally`. I verified
the submodule topology: `git rev-parse --show-toplevel` from both the console root and `vue/`
resolves to the console submodule root, so the relative `vue` pathspec resolves correctly (this was
my biggest worry — a parent-repo root would have made the pathspec match nothing and silently
disable the gate; it does not). The guard ran clean, `--selftest` reports 16/16 pass, the hook is
`0755`, and git 2.45 supports the `:!vue/next` exclude magic.

No Critical issues. The two Warnings are both about the guard's *completeness/robustness* as a
gate: (WR-01) default `git log` history simplification can let an untrailered commit that entered
via a merge escape the check, and (WR-02) the `--strict` pre-push can hard-block **all** pushes for
any clone that lacks the `vue2-frozen` tag locally. The Info items are lower-likelihood correctness
and UX edges. I was unable to run a live merge-topology experiment: the sandbox auto-mode classifier
denied the throwaway-repo `git checkout`/`merge` script, so WR-01 rests on git's documented
history-simplification semantics rather than an in-session reproduction.

No necessity (category 4) findings: the `!cwd` / no-git branch defends a documented real scenario
(the CI image that runs `test:unit` on a `.git`-stripped tree), and the `--strict`+no-repo sub-case
is reachable via manual CLI invocation, so neither is an impossible-state guard.

## Warnings

### WR-01: Default `git log` history simplification can let an untrailered merged commit slip the gate

**File:** `vue/scripts/check-vue2-freeze.cjs:67`
**Issue:** `inScopeCommits` runs `git log -z --format=%H%x1f%B <range> -- vue ':!vue/next'`
**without `--full-history`**. In git's default history-simplification mode, `git log -- <path>`
does *not* guarantee that every commit which touched the path is listed: for merge commits it
follows only a TREESAME parent and prunes side branches, so a commit that modified the frozen
`vue/` tree on a feature branch and arrived through a merge can be pruned from the output and
therefore never checked for a `Vue2-Freeze:` trailer. The guard's stated contract is "fail on *any*
in-scope commit whose body lacks a trailer" — default simplification weakens that to "any commit the
simplified walk happens to show." Given the project's documented flow (`main` changes through a PR;
GitHub merge-commit merges are common), this is a realistic way for a non-compliant vue change to
pass the gate. (I could not reproduce this live — the sandbox denied the throwaway-repo merge
script — so this is argued from git's documented `--full-history` behavior, not an in-session demo;
worth confirming against this repo's actual merge strategy before dismissing.)
**Fix:** Add `--full-history` (and, for a compliance gate, drop simplification entirely) so every
commit touching the path is examined:
```js
const out = git(cwd, [
  'log', '--full-history', '-z', '--format=%H%x1f%B', range, '--', 'vue', ':!vue/next',
]);
```
Then re-run the selftest adding a merge-based RED case (feature-branch vue edit, no trailer, merged
non-ff) to lock the behavior in.

### WR-02: `--strict` pre-push blocks *all* pushes when the `vue2-frozen` tag is absent locally

**File:** `vue/scripts/check-vue2-freeze.cjs:105-112`, `.husky/pre-push:1`
**Issue:** The pre-push hook invokes the guard with `--strict`, under which an unresolvable
`vue2-frozen` tag is fatal (exit 1). `tagResolves()` only checks the *local* repository, so any
clone that does not have the tag — a `git clone --no-tags`, a shallow/CI-style clone that skips
tags, a fresh clone made before the tag was pushed to origin, or a contributor who simply has not
fetched tags — will have **every `git push` rejected** with
`FAIL: tag vue2-frozen is unresolvable and --strict is set`, including pushes that touch nothing
under `vue/`. That is a legitimate-push blocker unrelated to the freeze the gate is meant to
protect, and during rollout (hook deployed before the tag exists on origin) it blocks everyone.
**Fix:** Before treating a missing tag as fatal, distinguish "tag does not exist anywhere" from
"freeze not in force." Options: (a) attempt `git rev-parse --verify --quiet refs/tags/vue2-frozen`
*and* a remote check (`git ls-remote --tags origin vue2-frozen`) so a locally-missing-but-remote
tag produces a clear "run `git fetch --tags`" message instead of a blanket block; or (b) keep
strict fatal only when the tag resolves and a violation exists, and treat a genuinely-absent tag as
non-fatal with a loud warning even under `--strict`. At minimum, make the failure message tell the
developer to `git fetch --tags` rather than leaving them unable to push with no remedy.

## Info

### IN-01: `test:unit` silently disables the gate on a tag-less clone (false assurance)

**File:** `vue/package.json:17`, `vue/scripts/check-vue2-freeze.cjs:110`
**Issue:** The `test:unit` chain appends the guard **non-strict**. On a clone where `vue2-frozen` is
not present (shallow/no-tags CI checkout, or pre-tag), the non-strict path warns and returns 0, so
`test:unit` passes with the freeze check effectively turned off. A green CI run then implies "freeze
honored" when the freeze was never evaluated. (The flip side: on a shallow clone where the tag
resolves but its commit is outside the fetched history, `inScopeCommits` can throw and return exit
2, failing an otherwise-unrelated `test:unit` run.)
**Fix:** Have CI fetch tags and full history for the console submodule before `test:unit`, or emit
the "freeze not checked" warning in a way CI surfaces (annotation/log marker) so a disabled gate is
visible rather than indistinguishable from a passing one.

### IN-02: Trailer is accepted anywhere in the body, not just the last paragraph

**File:** `vue/scripts/check-vue2-freeze.cjs:36,81-83`
**Issue:** `TRAILER_RE` is applied with `/m` against the whole `%B` body, so a `Vue2-Freeze:`
line at column 0 *anywhere* in the message satisfies the gate — unlike real git trailers, which must
sit in the final paragraph. A commit message that quotes the trailer in prose (e.g. an example or a
pasted log beginning a line with `Vue2-Freeze: security ...`) would falsely pass. Low likelihood
(the author still had to type the trailer text), but it is exactly the "quoted/indented line"
false-positive case to be aware of.
**Fix:** If strictness matters, parse trailers from the last paragraph only (split the body on the
last blank line and match within that block), or shell out to `git interpret-trailers --parse` and
check the `Vue2-Freeze` token there.

### IN-03: Trailer key match is case-sensitive, diverging from git trailer convention

**File:** `vue/scripts/check-vue2-freeze.cjs:36`
**Issue:** `^Vue2-Freeze:` matches only that exact casing. Git's own trailer handling treats the
token case-insensitively, so a well-intentioned `vue2-freeze:` / `VUE2-FREEZE:` would be rejected,
blocking a legitimate push for a cosmetic reason and sending the author hunting for a non-obvious
cause.
**Fix:** Make the key case-insensitive while keeping the type tokens as-is, e.g.
`/^Vue2-Freeze:[ \t]*(security|rollback|parity-fix)\b[ \t]+(\S.*?)[ \t]*$/im`, and document the
canonical casing in the failure message.

### IN-04: pre-push ignores stdin (the refs actually being pushed) and always checks local HEAD

**File:** `.husky/pre-push:1`, `vue/scripts/check-vue2-freeze.cjs:116`
**Issue:** A pre-push hook receives `<local ref> <local sha> <remote ref> <remote sha>` on stdin.
The guard reads none of it and unconditionally evaluates `vue2-frozen..HEAD`. So it validates the
current HEAD regardless of what is being pushed: a branch-deletion push (`git push origin :branch`)
or a push of a ref that does not include HEAD is judged against HEAD's history, which can block a
legitimate push (or, conversely, pass a push of commits that are not on HEAD without inspecting
them).
**Fix:** If per-push scoping is desired, read the ref lines from stdin and run the check against the
range(s) actually being pushed (the `<local sha>` values), skipping deletions (`<local sha>` all
zeros). If whole-branch validation is the deliberate choice, add a one-line comment saying so, since
it is non-obvious.

---

_Reviewed: 2026-12-02_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
