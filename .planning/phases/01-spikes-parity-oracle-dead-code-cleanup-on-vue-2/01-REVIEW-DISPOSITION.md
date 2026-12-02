---
phase: 01-spikes-parity-oracle-dead-code-cleanup-on-vue-2
source: 01-REVIEW.md
reviewed_scope: [vue/scripts/check-vue2-freeze.cjs, .husky/pre-push, vue/package.json]
counts:
  critical: 0
  warning: 2
  info: 4
dispositions:
  - id: WR-01
    severity: warning
    file: vue/scripts/check-vue2-freeze.cjs
    summary: "git log lacks --full-history; a merge can prune an untrailered in-scope commit, weakening the gate's 'fail on any in-scope commit' guarantee"
    disposition: open
    rationale: "Valid hardening for the freeze gate. Deferred: the fix is a post-vue2-frozen vue/ commit (adds drift + needs a Vue2-Freeze: parity-fix trailer) on an already-shipped baseline. Fold into the next vue/ change or an early Phase-02 hardening commit. Reviewer could not reproduce live (sandbox denied the merge test); confirm against the repo's merge strategy."
  - id: WR-02
    severity: warning
    file: .husky/pre-push
    summary: "--strict pre-push treats an unresolvable vue2-frozen tag as fatal and only checks locally, blocking ALL pushes on a tag-less clone (shallow / --no-tags / unfetched)"
    disposition: open
    rationale: "Usability edge; the tag is pushed to origin and present on normal clones. Remedy (git fetch --tags fallback, or a remote tag check) deferred with WR-01."
  - id: IN-01
    severity: info
    summary: "non-strict test:unit silently disables the gate on a tag-less clone (false green)"
    disposition: open
    rationale: "Advisory; acceptable before the tag exists (by design). Revisit with WR-02."
  - id: IN-02
    severity: info
    summary: "trailer accepted anywhere in the body, not only the last paragraph (quoted-prose false positive)"
    disposition: open
    rationale: "Low risk; a Vue2-Freeze: line anywhere is still an explicit author statement."
  - id: IN-03
    severity: info
    summary: "case-sensitive Vue2-Freeze: key diverges from git's case-insensitive trailer convention; could block a legit commit"
    disposition: open
    rationale: "Minor; the convention is documented in FREEZE.md with the exact casing. Could relax to case-insensitive with WR-01."
  - id: IN-04
    severity: info
    summary: "pre-push ignores stdin and validates local HEAD rather than the refs being pushed"
    disposition: open
    rationale: "Advisory; local HEAD is a reasonable proxy for the common single-branch push. Revisit with WR-02."
status: issues_found
blocking: false
note: "Advisory code-review gate (never blocks phase completion). All findings are completeness refinements to the new freeze guard; none is a crash, security hole, or injection. 0 critical. Recorded for a follow-up hardening pass; not applied now to avoid churning the already-deployed vue2-frozen baseline."
---

# Phase 01 code-review disposition

Scope: the net-new source authored in plans 01-11/01-12 (the Vue 2 freeze guard and its wiring). Full report: `01-REVIEW.md`.

**0 critical / 2 warning / 4 info — advisory, non-blocking.** No command-injection surface (`execFileSync('git', [...])` with constant args), correct `-z`+`\x1f` parsing, correct exit-code contract, selftest cleans up and restores cwd (16/16). All six findings are gate-completeness refinements and are left `open` for a follow-up hardening pass (see per-finding rationale above) rather than applied now, because each fix would be a post-`vue2-frozen` `vue/` commit on the just-shipped baseline.
