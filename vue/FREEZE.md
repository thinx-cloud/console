# Vue 2 Freeze — security-only (CLEAN-03)

The Vue 2 console (`vue/`, excluding the Vue 3 rewrite tree `vue/next`) is **frozen** for the
duration of the v2.0 migration. Vue 3 is built beside it in `vue/next`; the frozen tree ships to
production until the strangler cutover. While the freeze is in force, `vue/` takes **security,
rollback, and parity fixes only** — no features, no refactors, no dependency bumps for convenience.

The freeze boundary is the annotated git tag **`vue2-frozen`**. Every later phase measures drift
against it; the tag is never moved or force-pushed once created.

## The rule

Any commit that touches the frozen tree after `vue2-frozen` **must** carry a trailer in its commit
body naming why the freeze was broken:

```
Vue2-Freeze: <type> <reason>
```

`<type>` is exactly one of:

| Type | When to use it |
|------|----------------|
| `security` | A security fix (CVE, XSS/CSRF sink, auth/session defect, dependency CVE). |
| `rollback` | Reverting a change to restore known-good production behaviour. |
| `parity-fix` | A correctness fix needed to keep Vue 2 at parity with what Vue 3 will ship / with the backend. |

`<reason>` is a short, non-empty human description. Examples:

```
Vue2-Freeze: security patch stored-XSS in the log viewer
Vue2-Freeze: rollback revert the pagination change that regressed History
Vue2-Freeze: parity-fix align apikey scopes with the backend contract
```

A change confined to `vue/next` (the Vue 3 tree) is **out of scope** — it never needs a trailer and
never trips the guard.

## Land the same fix in `vue/next` the same day

A security or parity fix to the frozen Vue 2 tree is only half done: port the **same fix** into
`vue/next` the **same day**, so the Vue 3 build never ships a defect we already fixed in Vue 2. A
`Vue2-Freeze:` commit without a same-day `vue/next` counterpart is an open gap, not a closed one.

## Enforcement

Mechanical, single-maintainer, no GitHub/CODEOWNERS setup:

- **`vue/scripts/check-vue2-freeze.cjs`** reads
  `git log -z --format=%H%x1f%B vue2-frozen..HEAD -- vue ':!vue/next'` and fails on any in-scope
  commit lacking a valid `Vue2-Freeze:` trailer. Before the tag exists it warns and passes
  (non-strict); under `--strict` an unresolvable tag is fatal.
- **`.husky/pre-push`** runs the guard with `--strict` — a push carrying an untrailered in-scope
  commit is blocked locally.
- The **`test:unit`** chain runs the guard non-strict, so the freeze is also checked in CI.
- `node vue/scripts/check-vue2-freeze.cjs --selftest` proves the gate can go red (it is not a
  no-op gate).

## Review checklist (every `vue/` change)

1. Is this change really security / rollback / parity? If it is a feature or convenience refactor,
   **it belongs in `vue/next`, not here.**
2. Does the commit body carry a correct `Vue2-Freeze: <type> <reason>` trailer?
3. Has the same fix been ported to `vue/next` the same day (for security / parity)?
4. Does `node vue/scripts/check-vue2-freeze.cjs --strict` pass locally before pushing?
5. The `vue2-frozen` tag is untouched — never re-tagged, moved, or force-pushed.

## Measuring drift (later phases)

To see everything that changed in the frozen tree since the freeze:

```sh
git diff --stat vue2-frozen..HEAD -- vue ':!vue/next'
```

An empty diff means the frozen tree is untouched. Every entry should trace to a `Vue2-Freeze:`
commit of type security, rollback, or parity-fix.
