---
phase: 01-spikes-parity-oracle-dead-code-cleanup-on-vue-2
plan: 11
subsystem: console-vue2-freeze
tags: [clean-03, freeze, git-trailer, husky, pre-push, vue2]
requires: [01-10, 01-13]
provides:
  - "vue/scripts/check-vue2-freeze.cjs — zero-dep tag-based freeze guard (--strict, --selftest)"
  - "vue/FREEZE.md — security-only policy, the three Vue2-Freeze trailers, same-day vue/next rule, review checklist, drift command"
  - ".husky/pre-push — runs the guard with --strict (repo-root .husky/, not vue/.husky)"
  - "test:unit chain appends the guard (non-strict)"
  - "annotated git tag vue2-frozen on the last Phase-1 commit (b3f38ee), pushed to origin"
  - "commit trailer convention: Vue2-Freeze: security|rollback|parity-fix <reason>"
affects: [phase-2, phase-3, phase-4, phase-5, phase-6, phase-7, phase-8]
tech-stack:
  added: []
  patterns:
    - "Guard resolves repo root via `git rev-parse --show-toplevel`, so it runs identically from repo root (pre-push) and from vue/ (test:unit chain)"
    - "git log -z --format=%H%x1f%B vue2-frozen..HEAD -- vue ':!vue/next' — NUL record separator + 0x1f field separator parses multi-line bodies safely"
    - "Unresolvable tag warns + exits 0 (non-strict) so test:unit passes before the tag exists; --strict makes it fatal (pre-push)"
    - "Modern husky v9 one-line hook (mirrors .husky/commit-msg); hooksPath is .husky/_"
key-files:
  created:
    - vue/scripts/check-vue2-freeze.cjs
    - vue/FREEZE.md
    - .husky/pre-push
  modified:
    - vue/package.json
key-decisions:
  - "The tag goes on b3f38ee (01-11 Task 1), which is the last Phase-1 code commit in the console repo — 01-12 adds no vue/ commits (it is the deploy; the submodule-pointer bump lives in the parent repo). This satisfies 01-12's precondition that vue2-frozen is on HEAD with an empty vue2-frozen..HEAD drift."
  - "pre-push uses --strict, so a push with no vue2-frozen tag present is blocked. Acceptable: the first push after this plan is the tag push itself (tag then exists locally, range empty, passes), and the D13 12 local-only commits are ancestors of the tag so they are never in-scope."
  - "selftest builds a disposable git repo (mkdtempSync) and proves RED (untrailered in-scope commit -> exit 1) then GREEN (same commit amended with a trailer -> exit 0), plus out-of-scope (vue/next-only) and tag-handling (no-tag warn/exit0 vs --strict exit1). 13/13."
prohibitions-honored:
  - "vue2-frozen is annotated (git cat-file -t = tag) and was pushed without --force; it will never be moved."
  - "Hook is at services/console/.husky/pre-push (repo root), not vue/.husky; vue/.husky was not created."
  - "Guard ships provably able to fail (selftest RED case), not a no-op gate."
requirements-completed: [CLEAN-03]
status: complete
estimate:
  tokens: 44000
actuals:
  tokens: 11000
  tasks: 2
  commits: 1
plan_head_before: 88b954a
plan_head_after: b3f38ee01e69c21729cacb88c695b43196de17c8
duration: "~20 min (one guard build + selftest fix, one commit, operator-authorized tag create + push)"
completed: 2026-12-02
---

# Phase 1 Plan 11: Vue 2 security-only freeze guard + vue2-frozen tag Summary

The mechanical security-only freeze is in force. `check-vue2-freeze.cjs` (zero-dep, cwd-independent) fails any `vue/` commit after the `vue2-frozen` tag that lacks a `Vue2-Freeze: security|rollback|parity-fix <reason>` trailer, with `vue/next` out of scope. It is wired into `.husky/pre-push` (`--strict`) and the `test:unit` chain (non-strict), documented in `FREEZE.md`, and self-proves it can go red (selftest 13/13). The annotated `vue2-frozen` tag was created on `b3f38ee` (the last Phase-1 commit), verified with an empty `vue2-frozen..HEAD` drift, and pushed to origin with operator authorization.

## Tasks

| # | Task | Result | Commit |
|---|------|--------|--------|
| 1 (tracer/tdd) | Guard + FREEZE.md + .husky/pre-push + test:unit chain | selftest 13/13 (RED→GREEN proven); wiring check FREEZE_WIRED; chain appended; guard exits 0 (non-strict, no tag) | `b3f38ee` |
| 2 (checkpoint:human-action, blocking) | Authorize + push the vue2-frozen tag | operator typed "done"; annotated tag on b3f38ee, drift empty, `--strict` OK, pushed (`git ls-remote` shows refs/tags/vue2-frozen) | — (tag, not a commit) |

## What changed

- **`vue/scripts/check-vue2-freeze.cjs`** — reads `git log -z --format=%H%x1f%B vue2-frozen..HEAD -- vue ':!vue/next'`, requires the `Vue2-Freeze:` trailer on every in-scope commit, prints `<sha> <subject>` per violation and a one-line verdict. `--strict` makes an unresolvable tag fatal; `--selftest` proves RED then GREEN in a tmp repo.
- **`vue/FREEZE.md`** — the security-only policy, the three trailer types with examples, the "land the same fix in vue/next the same day" rule, the per-change review checklist, and the `git diff --stat vue2-frozen..HEAD -- vue ':!vue/next'` drift command.
- **`.husky/pre-push`** — one-line `node vue/scripts/check-vue2-freeze.cjs --strict` (repo-root husky, executable).
- **`vue/package.json`** — `test:unit` chain now ends with `&& node scripts/check-vue2-freeze.cjs` (non-strict).

## Verification

- `node vue/scripts/check-vue2-freeze.cjs --selftest` → 13 passed, 0 failed.
- `test -x .husky/pre-push && grep -q check-vue2-freeze .husky/pre-push && test -f vue/FREEZE.md` → FREEZE_WIRED.
- `git cat-file -t vue2-frozen` → `tag`; `git rev-list -n1 vue2-frozen` → `b3f38ee`; `git diff --stat vue2-frozen..HEAD -- vue ':!vue/next'` → empty.
- `git ls-remote --tags origin refs/tags/vue2-frozen` → present on origin.
- `node vue/scripts/check-vue2-freeze.cjs --strict` → `OK: 0 in-scope commit(s) since vue2-frozen`.

## Notes for later phases

Every `vue/` change from here carries a `Vue2-Freeze:` trailer or the pre-push hook blocks it; `test:unit` also checks it in CI. Measure freeze drift with `git diff --stat vue2-frozen..HEAD -- vue ':!vue/next'`. Do not move or force-push `vue2-frozen`.

## Self-Check: PASSED
